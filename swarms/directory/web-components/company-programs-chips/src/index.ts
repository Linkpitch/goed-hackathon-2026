import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api from 'hackathon--api--api';

/**
 * <company-programs-chips>
 *
 * Chip strip showing programs / accelerators / VCs a startup attended,
 * sourced from a startup's `programs_attended[]` field.
 *
 * Slug resolution: each program item carries a `resource_id` and a
 * (denormalized) `title`. To navigate to the program page we need the
 * resource's `slug`, which we resolve via `api.resources.get({ id })`.
 * Resolutions are cached in a module-level Map, so multiple chips and
 * multiple component instances on the same page share results across
 * the SPA session.
 *
 * Click behavior: chips render as interactive immediately. If the user
 * clicks before resolution lands, the click is queued and `program-select`
 * fires once the slug arrives. If resolution fails, the queued click
 * still fires with `slug: null` so the host can decide what to do.
 *
 * The host owns navigation — this component only emits `program-select`.
 */

interface ProgramAttended {
  resource_id?: string | null;
  title?: string | null;
  source?: string | null;
  [key: string]: unknown;
}

type SlugResolution =
  | { state: 'pending'; promise: Promise<string | null> }
  | { state: 'resolved'; slug: string | null };

// Module-level cache shared across component instances.
const slugCache = new Map<string, SlugResolution>();

function resolveSlug(resourceId: string): Promise<string | null> {
  const existing = slugCache.get(resourceId);
  if (existing) {
    if (existing.state === 'resolved') return Promise.resolve(existing.slug);
    return existing.promise;
  }
  const promise = api.resources
    .get({ id: resourceId })
    .then((resource) => {
      const slug = typeof resource?.slug === 'string' && resource.slug ? resource.slug : null;
      slugCache.set(resourceId, { state: 'resolved', slug });
      return slug;
    })
    .catch(() => {
      // Failed resolves cache as null so we don't hammer the API on every render.
      slugCache.set(resourceId, { state: 'resolved', slug: null });
      return null;
    });
  slugCache.set(resourceId, { state: 'pending', promise });
  return promise;
}

function cachedSlug(resourceId: string): string | null | undefined {
  const entry = slugCache.get(resourceId);
  if (!entry || entry.state !== 'resolved') return undefined;
  return entry.slug;
}

export class CompanyProgramsChips extends LitElement {
  static properties = {
    programs:    { type: Array },
    _tick:       { type: Number, state: true },
  };

  declare programs: ProgramAttended[];
  declare _tick: number;

  // Pending clicks waiting on a slug resolution: resource_id → title.
  private _pendingClicks = new Map<string, string>();

  constructor() {
    super();
    this.programs = [];
    this._tick = 0;
  }

  static styles = css`
    :host {
      --company-programs-chips-gap:               8px;
      --company-programs-chips-chip-bg:           var(--bg-elevated, #2f3d5a);
      --company-programs-chips-chip-color:        var(--text, #ffffff);
      --company-programs-chips-chip-border:       1px solid var(--border, #374355);
      --company-programs-chips-chip-radius:       9999px;
      --company-programs-chips-chip-padding:      8px 16px;
      --company-programs-chips-chip-size:         0.875rem;
      --company-programs-chips-chip-weight:       600;

      --company-programs-chips-chip-hover-color:  var(--brand-green, #11df81);
      --company-programs-chips-chip-hover-border: 1px solid var(--brand-green-dark, #04813e);

      --company-programs-chips-section-label-color: var(--text-muted, #a8b2d1);
      --company-programs-chips-section-label-size:  0.7rem;
      --company-programs-chips-section-label-tracking: 0.15em;
      --company-programs-chips-section-gap:        12px;

      display: block;
      width: 100%;
    }

    section {
      display: flex;
      flex-direction: column;
      gap: var(--company-programs-chips-section-gap);
    }

    .label {
      color: var(--company-programs-chips-section-label-color);
      font-size: var(--company-programs-chips-section-label-size);
      letter-spacing: var(--company-programs-chips-section-label-tracking);
      text-transform: uppercase;
      font-weight: 700;
    }

    ul {
      display: flex;
      flex-wrap: wrap;
      gap: var(--company-programs-chips-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      background: var(--company-programs-chips-chip-bg);
      color: var(--company-programs-chips-chip-color);
      border: var(--company-programs-chips-chip-border);
      border-radius: var(--company-programs-chips-chip-radius);
      padding: var(--company-programs-chips-chip-padding);
      font-size: var(--company-programs-chips-chip-size);
      font-weight: var(--company-programs-chips-chip-weight);
      line-height: 1.2;
      cursor: pointer;
      text-decoration: none;
      transition: color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
    }

    .chip:focus-visible {
      outline: 2px solid var(--company-programs-chips-chip-hover-color);
      outline-offset: 2px;
    }

    @media (hover: hover) {
      .chip:hover {
        color: var(--company-programs-chips-chip-hover-color);
        border: var(--company-programs-chips-chip-hover-border);
        transform: translateY(-1px);
      }
    }
  `;

  // ----------------------------------------------------------
  // Lifecycle — kick off resolutions once we have programs
  // ----------------------------------------------------------

  updated(changedProps: Map<string, unknown>): void {
    if (!changedProps.has('programs')) return;
    if (!Array.isArray(this.programs)) return;

    for (const program of this.programs) {
      const id = typeof program?.resource_id === 'string' ? program.resource_id : '';
      if (!id) continue;
      const cached = cachedSlug(id);
      if (cached !== undefined) continue; // already resolved
      // Kick off the resolution. When it completes, force a re-render.
      resolveSlug(id).then(() => {
        this._tick++;
        this._flushPending(id);
      });
    }
  }

  private _flushPending(resourceId: string): void {
    const title = this._pendingClicks.get(resourceId);
    if (!title) return;
    this._pendingClicks.delete(resourceId);
    const slug = cachedSlug(resourceId) ?? null;
    this._emitSelect({ resource_id: resourceId, slug, title });
  }

  // ----------------------------------------------------------
  // Click / keyboard
  // ----------------------------------------------------------

  private _emitSelect(detail: { resource_id: string; slug: string | null; title: string }): void {
    this.dispatchEvent(new CustomEvent('program-select', {
      detail,
      bubbles: true,
      composed: true,
    }));
  }

  private _activate(program: ProgramAttended): void {
    const id = typeof program?.resource_id === 'string' ? program.resource_id : '';
    const title = typeof program?.title === 'string' ? program.title : '';
    if (!id) {
      // No resource id — emit a slug-less event with whatever title we have.
      this._emitSelect({ resource_id: '', slug: null, title });
      return;
    }
    const cached = cachedSlug(id);
    if (cached !== undefined) {
      this._emitSelect({ resource_id: id, slug: cached, title });
      return;
    }
    // Resolution still pending — queue the click. Last write wins for a
    // given resource_id (a user clicking the same chip twice will get
    // one event after resolution).
    this._pendingClicks.set(id, title);
  }

  private _onChipClick = (e: Event): void => {
    const idx = Number((e.currentTarget as HTMLElement).dataset.index);
    if (!Number.isFinite(idx)) return;
    const program = this.programs[idx];
    if (!program) return;
    e.preventDefault();
    this._activate(program);
  };

  private _onChipKeydown = (e: KeyboardEvent): void => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    const idx = Number((e.currentTarget as HTMLElement).dataset.index);
    if (!Number.isFinite(idx)) return;
    const program = this.programs[idx];
    if (!program) return;
    e.preventDefault();
    this._activate(program);
  };

  // ----------------------------------------------------------
  // Render
  // ----------------------------------------------------------

  render() {
    if (!Array.isArray(this.programs) || this.programs.length === 0) return nothing;

    const items = this.programs
      .map((program, index) => {
        const title = typeof program?.title === 'string' ? program.title.trim() : '';
        if (!title) return null;
        return { program, title, index };
      })
      .filter((entry): entry is { program: ProgramAttended; title: string; index: number } => entry !== null);

    if (items.length === 0) return nothing;

    return html`
      <section aria-label="Programs attended">
        <span class="label">Programs Attended</span>
        <ul role="list">
          ${items.map(({ program, title, index }) => html`
            <li>
              <a
                class="chip"
                role="link"
                tabindex="0"
                data-index=${index}
                aria-label=${`Program: ${title}`}
                @click=${this._onChipClick}
                @keydown=${this._onChipKeydown}
              >${title}</a>
            </li>
          `)}
        </ul>
      </section>
    `;
  }
}

customElements.define('company-programs-chips', CompanyProgramsChips);
