import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api from 'hackathon--api--api';

/**
 * <programs-row>
 *
 * Horizontal-scrolling row of program-alumni summary cards. Each card:
 *   - Program name (resource.title)
 *   - "{N} companies in the directory attended this program"
 *   - Small horizontal logo strip (up to 5 alumni logos)
 *   - Tap → /directory/programs/{resource.slug}
 *
 * Render gate: when fewer than 3 viable programs (each with >= 1
 *   alumnus) are found, the row renders nothing.
 *
 * v1 implementation — runtime discovery
 * ─────────────────────────────────────
 * No dedicated `list-programs-by-alumni-count` aggregate routine
 * exists yet, so on first mount this component:
 *
 *   1. Fetches up to 30 candidate resources via
 *      `list-resources({service_type: ['accelerator', 'incubator',
 *      'funding-equity'], limit: 30})`.
 *   2. For each candidate, in parallel, calls
 *      `list-startups({program_id: r.id, limit: 1})` and reads
 *      `total` for the alumni count.
 *   3. Filters to candidates with `total >= 1`, sorts DESC, takes the
 *      top `limit`, and re-fetches up to 5 alumni per surviving
 *      program for their logos.
 *
 * The full result is cached in a module-scoped variable, so the
 * second mount on the same page (or via SPA navigation) is free.
 *
 * TODO: When list-programs-by-alumni-count routine ships, replace
 * with a single call. The cache key (filter + limit) and the render
 * shape stay the same.
 */

interface ProgramCard {
  resourceId: string;
  resourceSlug: string;
  resourceTitle: string;
  alumniCount: number;
  alumniLogos: Array<{ name: string; logoUrl: string | null }>;
}

const DISCOVERY_LIMIT = 30;
const ALUMNI_LOGO_LIMIT = 5;

// Module-scoped cache. Key: `${limit}` (the only knob that affects
// the visible output). Survives component remounts but not page reloads.
const _cache = new Map<string, ProgramCard[]>();

export class ProgramsRow extends LitElement {
  static properties = {
    limit:    { type: Number },
    _programs: { state: true },
    _loading:  { type: Boolean, state: true },
    _hasFetched: { type: Boolean, state: true },
  };

  declare limit: number;
  declare _programs: ProgramCard[];
  declare _loading: boolean;
  declare _hasFetched: boolean;

  private _fetchSeq = 0;

  constructor() {
    super();
    this.limit = 8;
    this._programs = [];
    this._loading = false;
    this._hasFetched = false;
  }

  static styles = css`
    :host {
      --programs-row-text: var(--text, #ffffff);
      --programs-row-text-muted: var(--text-muted, #a8b2d1);
      --programs-row-brand: var(--brand-green, #11df81);
      --programs-row-border: var(--border, #374355);
      --programs-row-bg-elevated: var(--bg-elevated, #2f3d5a);

      --programs-row-title-size: 1.4rem;
      --programs-row-title-weight: 700;
      --programs-row-title-tracking: 0.08em;
      --programs-row-title-color: var(--text, #ffffff);
      --programs-row-title-margin-bottom: 16px;

      --programs-row-card-width: 320px;
      --programs-row-card-bg: var(--bg-elevated, #2f3d5a);
      --programs-row-card-border-color: var(--border, #374355);
      --programs-row-card-border: 1px solid var(--programs-row-card-border-color);
      --programs-row-card-radius: 12px;
      --programs-row-card-padding: 20px;
      --programs-row-card-gap: 14px;
      --programs-row-card-hover-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);

      --programs-row-program-name-size: 1.1rem;
      --programs-row-program-name-weight: 700;

      --programs-row-meta-color: var(--text-muted, #a8b2d1);
      --programs-row-meta-size: 0.9rem;

      --programs-row-logo-size: 32px;
      --programs-row-logo-radius: 6px;
      --programs-row-logo-border: 1px solid var(--border, #374355);
      --programs-row-logo-bg: var(--bg, #0d192d);
      --programs-row-logo-gap: 6px;

      --programs-row-monogram-color: #ffffff;
      --programs-row-monogram-bg: var(--bg, #0d192d);

      --programs-row-row-gap: 16px;

      --programs-row-arrow-size: 40px;
      --programs-row-arrow-bg: var(--bg-elevated, #2f3d5a);
      --programs-row-arrow-border: 1px solid var(--border, #374355);
      --programs-row-arrow-color: var(--text, #ffffff);
      --programs-row-arrow-hover-color: var(--brand-green, #11df81);
      --programs-row-arrow-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);

      display: block;
      color: var(--programs-row-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
    }

    .title {
      margin: 0 0 var(--programs-row-title-margin-bottom);
      font-size: var(--programs-row-title-size);
      font-weight: var(--programs-row-title-weight);
      letter-spacing: var(--programs-row-title-tracking);
      text-transform: uppercase;
      color: var(--programs-row-title-color);
    }

    .row-wrap {
      position: relative;
    }

    .row {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: var(--programs-row-card-width);
      gap: var(--programs-row-row-gap);
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      -webkit-overflow-scrolling: touch;
      padding: 4px 4px 8px;
      scrollbar-width: thin;
    }

    .row::-webkit-scrollbar {
      height: 8px;
    }
    .row::-webkit-scrollbar-thumb {
      background: var(--programs-row-border);
      border-radius: 4px;
    }

    .card {
      scroll-snap-align: start;
      box-sizing: border-box;
      background: var(--programs-row-card-bg);
      border: var(--programs-row-card-border);
      border-radius: var(--programs-row-card-radius);
      padding: var(--programs-row-card-padding);
      display: flex;
      flex-direction: column;
      gap: var(--programs-row-card-gap);
      cursor: pointer;
      text-decoration: none;
      color: inherit;
      transition: border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease;
    }

    @media (hover: hover) {
      .card:hover {
        transform: translateY(-2px);
        border-color: var(--programs-row-brand);
        box-shadow: var(--programs-row-card-hover-shadow);
      }
    }

    .card:focus-visible {
      outline: none;
      border-color: var(--programs-row-brand);
      box-shadow:
        var(--programs-row-card-hover-shadow),
        0 0 0 3px rgba(17, 223, 129, 0.4);
    }

    .program-name {
      margin: 0;
      font-size: var(--programs-row-program-name-size);
      font-weight: var(--programs-row-program-name-weight);
      line-height: 1.25;
      color: var(--programs-row-text);
    }

    .meta {
      margin: 0;
      font-size: var(--programs-row-meta-size);
      color: var(--programs-row-meta-color);
      line-height: 1.4;
    }

    .logos {
      display: flex;
      gap: var(--programs-row-logo-gap);
      flex-wrap: nowrap;
      align-items: center;
    }

    .logo {
      width: var(--programs-row-logo-size);
      height: var(--programs-row-logo-size);
      border-radius: var(--programs-row-logo-radius);
      border: var(--programs-row-logo-border);
      background-color: var(--programs-row-logo-bg);
      background-size: cover;
      background-position: center;
      background-repeat: no-repeat;
      flex: 0 0 auto;
      overflow: hidden;
    }

    .monogram {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--programs-row-monogram-color);
      background: var(--programs-row-monogram-bg);
      font-size: 0.85rem;
      font-weight: 700;
      text-transform: uppercase;
    }

    .arrow {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      width: var(--programs-row-arrow-size);
      height: var(--programs-row-arrow-size);
      border-radius: 9999px;
      background: var(--programs-row-arrow-bg);
      border: var(--programs-row-arrow-border);
      color: var(--programs-row-arrow-color);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: var(--programs-row-arrow-shadow);
      transition: color 160ms ease, transform 160ms ease;
      z-index: 2;
      padding: 0;
    }

    .arrow:hover {
      color: var(--programs-row-arrow-hover-color);
      transform: translateY(-50%) scale(1.05);
    }

    .arrow:focus-visible {
      outline: 2px solid var(--programs-row-brand);
      outline-offset: 2px;
    }

    .arrow--left  { left: -8px; }
    .arrow--right { right: -8px; }

    .arrow svg {
      width: 18px;
      height: 18px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    @media (max-width: 720px) {
      :host {
        --programs-row-card-width: 280px;
      }
      .arrow { display: none; }
    }

    @media (hover: none) {
      .arrow { display: none; }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    this._load();
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('limit')) {
      this._load();
    }
  }

  // ── Data load ────────────────────────────────────────────────────

  private async _load(): Promise<void> {
    const seq = ++this._fetchSeq;
    const cacheKey = String(this.limit);

    const cached = _cache.get(cacheKey);
    if (cached) {
      this._programs = cached;
      this._hasFetched = true;
      this._loading = false;
      return;
    }

    this._loading = true;
    try {
      const programs = await this._discover(this.limit);
      if (seq !== this._fetchSeq) return;
      _cache.set(cacheKey, programs);
      this._programs = programs;
    } catch (err) {
      if (seq !== this._fetchSeq) return;
      console.warn('[programs-row] discovery failed:', err);
      this._programs = [];
    } finally {
      if (seq === this._fetchSeq) {
        this._loading = false;
        this._hasFetched = true;
      }
    }
  }

  /**
   * Runtime discovery: pick the top-N programs by alumni count.
   *
   * TODO: When list-programs-by-alumni-count ships, replace the body
   * of this method with a single call.
   */
  private async _discover(limit: number): Promise<ProgramCard[]> {
    // 1. Pull up to DISCOVERY_LIMIT candidate resources.
    const listRes = await api.resources.list({
      service_type: ['accelerator', 'incubator', 'funding-equity'],
      limit: DISCOVERY_LIMIT,
    });
    const candidates: any[] = Array.isArray(listRes?.resources)
      ? listRes.resources
      : [];
    if (candidates.length === 0) return [];

    // 2. Probe alumni counts in parallel.
    const counts = await Promise.all(
      candidates.map(async (r) => {
        try {
          const res = await api.startups.list({
            program_id: r.id,
            limit: 1,
          });
          return { resource: r, count: res?.total ?? 0 };
        } catch (err) {
          console.warn(
            `[programs-row] alumni count failed for "${r.id}":`,
            err
          );
          return { resource: r, count: 0 };
        }
      })
    );

    // 3. Filter, sort, take top N.
    const viable = counts
      .filter((c) => c.count >= 1)
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);

    if (viable.length === 0) return [];

    // 4. Fetch up to 5 alumni per surviving program for their logos.
    const cards = await Promise.all(
      viable.map(async ({ resource, count }) => {
        let logos: Array<{ name: string; logoUrl: string | null }> = [];
        try {
          const alumniRes = await api.startups.list({
            program_id: resource.id,
            limit: ALUMNI_LOGO_LIMIT,
          });
          const list: any[] = Array.isArray(alumniRes?.startups)
            ? alumniRes.startups
            : [];
          logos = list.slice(0, ALUMNI_LOGO_LIMIT).map((s) => ({
            name: s.name || '',
            logoUrl: s.logo_url || null,
          }));
        } catch (err) {
          console.warn(
            `[programs-row] alumni logos failed for "${resource.id}":`,
            err
          );
        }
        return {
          resourceId: resource.id,
          resourceSlug: resource.slug || resource.id,
          resourceTitle: resource.title || '(untitled program)',
          alumniCount: count,
          alumniLogos: logos,
        };
      })
    );

    return cards;
  }

  // ── Render ───────────────────────────────────────────────────────

  private _scrollEl(): HTMLElement | null {
    return this.renderRoot.querySelector('.row') as HTMLElement | null;
  }

  private _scrollBy(direction: 1 | -1) {
    const el = this._scrollEl();
    if (!el) return;
    const cardWidth = el.firstElementChild instanceof HTMLElement
      ? el.firstElementChild.offsetWidth
      : 320;
    const gap = 16;
    el.scrollBy({ left: direction * (cardWidth + gap), behavior: 'smooth' });
  }

  private _renderLogo(item: { name: string; logoUrl: string | null }) {
    if (item.logoUrl) {
      const url = item.logoUrl.replace(/'/g, "\\'");
      return html`
        <span
          class="logo"
          role="img"
          aria-label=${item.name || 'Alumnus logo'}
          style="background-image: url('${url}')"
        ></span>
      `;
    }
    const ch = (item.name || '?').charAt(0).toUpperCase() || '?';
    const safeChar = /^[A-Z0-9]$/.test(ch) ? ch : '?';
    return html`
      <span
        class="logo monogram"
        role="img"
        aria-label=${item.name || 'Alumnus'}
      >${safeChar}</span>
    `;
  }

  private _renderCard(p: ProgramCard) {
    const href = `/directory/programs/${encodeURIComponent(p.resourceSlug)}`;
    const noun = p.alumniCount === 1 ? 'company' : 'companies';
    return html`
      <a
        class="card"
        href=${href}
        aria-label="${p.resourceTitle}: ${p.alumniCount} ${noun} in the directory attended this program"
      >
        <h3 class="program-name">${p.resourceTitle}</h3>
        <p class="meta">
          ${p.alumniCount} ${noun} in the directory attended this program
        </p>
        ${p.alumniLogos.length > 0
          ? html`
              <div class="logos" aria-hidden="true">
                ${p.alumniLogos.map((l) => this._renderLogo(l))}
              </div>
            `
          : nothing}
      </a>
    `;
  }

  render() {
    if (!this._hasFetched) return nothing;
    if (this._programs.length < 3) return nothing;

    return html`
      <h2 class="title">Programs that built these companies</h2>

      <div class="row-wrap">
        <button
          type="button"
          class="arrow arrow--left"
          aria-label="Scroll left"
          @click=${() => this._scrollBy(-1)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <polyline points="15 6 9 12 15 18"></polyline>
          </svg>
        </button>

        <div class="row" role="list">
          ${this._programs.map((p) => html`
            <div role="listitem">${this._renderCard(p)}</div>
          `)}
        </div>

        <button
          type="button"
          class="arrow arrow--right"
          aria-label="Scroll right"
          @click=${() => this._scrollBy(1)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <polyline points="9 6 15 12 9 18"></polyline>
          </svg>
        </button>
      </div>
    `;
  }
}

customElements.define('programs-row', ProgramsRow);
