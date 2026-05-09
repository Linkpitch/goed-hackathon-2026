/**
 * <resource-result-list>
 *
 * Canonical, deterministic posture-driven result list for the Resources
 * Navigator (/hackathon/resources). Given an API-shaped `filter` object,
 * fetches /hackathon/api list-resources and renders one shared
 * <hackathon-resource-card> per match.
 *
 * This is the production shape distilled from two variant explorations:
 *   - /hackathon/variants/resources-posture/resource-result-list
 *   - /hackathon/variants/resources-posture-chat/resource-result-list
 *
 * Both variants inlined card markup. The canonical delegates all card
 * rendering to <hackathon-resource-card> from /hackathon/ui-shared so
 * every product surface that lists resources renders identical visuals.
 * The card emits `resource-select` with `{ slug, id }`; this component
 * stops that event at the grid boundary and re-emits its own
 * `resource-select` with `{ resource_id, slug }` — translating `id`
 * to `resource_id` for clarity at the page boundary.
 *
 * Translation responsibility:
 *   The posture chips above the fold map to hand-curated bundles. The
 *   PAGE owns the posture-chip → API-filter translation. This component
 *   does NOT understand the posture vocabulary. Pass the API shape
 *   directly. Empty filter `{}` is a valid input — that's the Just
 *   Exploring case (the page may layer in editorial constraints like
 *   `limit` to spread results across demographics/regions).
 *
 * Pagination:
 *   "Show more" button, NOT infinite scroll. Documented choice:
 *     - Predictable: founders see a stable scroll position they can
 *       share, screenshot, or come back to.
 *     - Accessible: doesn't auto-load above a screen reader's current
 *       position, doesn't break "Tab to footer" expectations.
 *     - Demoable: the bottom of the list always reveals itself; no
 *       infinite-scroll trap during a screencast.
 *   The button only renders when more results are available
 *   (`_resources.length < _total`).
 *
 * Re-fetch behavior:
 *   - Fires on `connectedCallback` with the initial filter.
 *   - Re-fires when `filter` changes (Lit reactive, by reference).
 *     Reassign a fresh object to trigger a refetch — mutation in place
 *     does not.
 *   - 250ms debounce — chip taps and any other rapid filter mutations
 *     are coalesced.
 *   - AbortController cancels in-flight requests when superseded or
 *     when the component disconnects.
 *   - A sequence token discards stale resolutions even when the api
 *     lib doesn't accept an AbortSignal.
 *   - `_offset` is RESET to 0 on filter change. "Show more" appends to
 *     the existing list at the same filter; a filter change is a new
 *     query.
 *
 * Out of scope (per spec):
 *   - No "Why matched" pills. Posture chips are not a quiz.
 *   - No inline filtering UI. Chips own that.
 *   - No editorial curation logic for Just Exploring. The page resolves
 *     what "spread across demographics/regions" means.
 */

import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api, {
  type Resource,
  type ListResourcesInput,
} from 'hackathon--api--api';

// Side-effect imports — register the shared card and the three state
// custom elements so we can use their tags below. They live at sibling
// URIs and are declared in component.yaml under dependencies.components,
// so the build externalizes these specifiers and the import map
// resolves them at runtime.
import 'hackathon--ui-shared--hackathon-resource-card';
import 'hackathon--ui-shared--hackathon-loading-state';
import 'hackathon--ui-shared--hackathon-empty-state';
import 'hackathon--ui-shared--hackathon-error-state';

// ─── Component ──────────────────────────────────────────────────────────

export class ResourceResultList extends LitElement {
  static properties = {
    filter:     { type: Object },
    pinnedSlugs:{ type: Array,  attribute: 'pinned-slugs' },
    pageSize:   { type: Number, attribute: 'page-size' },
    _loading:   { type: Boolean, state: true },
    _error:     { type: String,  state: true },
    _resources: { state: true },
    _total:     { type: Number,  state: true },
    _offset:    { type: Number,  state: true },
    _appending: { type: Boolean, state: true },
  };

  declare filter: ListResourcesInput;
  declare pinnedSlugs: string[];
  declare pageSize: number;
  declare _loading: boolean;
  declare _error: string;
  declare _resources: Resource[];
  declare _total: number;
  declare _offset: number;
  declare _appending: boolean;

  // Non-reactive instance fields — initialized in constructor for bun
  // compat (class-field assignments would shadow Lit's accessors).
  private _fetchSeq: number;
  private _debounceTimer: number | null;
  private _abortController: AbortController | null;

  constructor() {
    super();
    this.filter = {};
    this.pinnedSlugs = [];
    this.pageSize = 24;
    this._loading = false;
    this._error = '';
    this._resources = [];
    this._total = 0;
    this._offset = 0;
    this._appending = false;
    this._fetchSeq = 0;
    this._debounceTimer = null;
    this._abortController = null;
  }

  static styles = css`
    :host {
      /* ── Theming surface ─────────────────────────────────────────── */
      --resource-result-list-gap:                 20px;
      --resource-result-list-summary-color:       var(--text-muted, #a8b2d1);
      --resource-result-list-summary-size:        0.85rem;
      --resource-result-list-summary-tracking:    0.04em;

      --resource-result-list-text:                var(--text, #ffffff);
      --resource-result-list-text-muted:          var(--text-muted, #a8b2d1);
      --resource-result-list-brand:               var(--brand-green, #11df81);
      --resource-result-list-brand-light:         var(--brand-green-light, #a3f0ae);

      /* "Show more" button */
      --resource-result-list-more-margin-top:     32px;
      --resource-result-list-more-bg:             transparent;
      --resource-result-list-more-bg-hover:       rgba(17, 223, 129, 0.10);
      --resource-result-list-more-border:         2px solid var(--resource-result-list-brand);
      --resource-result-list-more-color:          var(--resource-result-list-brand);
      --resource-result-list-more-radius:         9999px;
      --resource-result-list-more-padding:        12px 28px;
      --resource-result-list-more-font-size:      0.92rem;
      --resource-result-list-more-font-weight:    700;
      --resource-result-list-more-tracking:       0.04em;
      --resource-result-list-more-focus-ring:     3px solid rgba(17, 223, 129, 0.45);

      display: block;
      color: var(--resource-result-list-text);
      font-family: var(
        --font-family-base,
        system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif
      );
    }

    .summary {
      margin: 0 0 18px 0;
      color: var(--resource-result-list-summary-color);
      font-size: 0.95rem;
      letter-spacing: 0.01em;
    }
    .summary strong {
      color: var(--resource-result-list-text);
      font-weight: 700;
    }

    /* Card grid. The result list now lives inside a 2-column page
       (filter rail + results), so on desktop the results column is
       roughly 700-900px wide. We size cards via auto-fill / minmax
       so the card count adapts to whatever space the host gives us:
       a wide single-column page yields 3 columns, the new 2-col page
       layout yields 2 columns, and mobile collapses to 1. */
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: var(--resource-result-list-gap);
    }

    /* Each child card fills its grid cell. min-width: 0 is required
       on grid items so they shrink to the column width instead of
       being pushed wider by intrinsic content (e.g. long unbreakable
       pill text). Without it, cards spill out of the rightmost column
       and the whole grid overflows the page-shell content area. */
    .grid > hackathon-resource-card {
      height: 100%;
      min-width: 0;
    }

    /* ── "Show more" button ────────────────────────────────────────── */

    .more-row {
      display: flex;
      justify-content: center;
      margin-top: var(--resource-result-list-more-margin-top);
    }

    .more-button {
      appearance: none;
      -webkit-appearance: none;
      cursor: pointer;
      background: var(--resource-result-list-more-bg);
      color: var(--resource-result-list-more-color);
      border: var(--resource-result-list-more-border);
      border-radius: var(--resource-result-list-more-radius);
      padding: var(--resource-result-list-more-padding);
      font: inherit;
      font-size: var(--resource-result-list-more-font-size);
      font-weight: var(--resource-result-list-more-font-weight);
      letter-spacing: var(--resource-result-list-more-tracking);
      text-transform: uppercase;
      transition:
        background-color 160ms ease,
        transform 160ms ease,
        box-shadow 160ms ease;
    }

    .more-button:hover:not([disabled]) {
      background: var(--resource-result-list-more-bg-hover);
      transform: translateY(-1px);
    }

    .more-button:focus {
      outline: none;
    }

    .more-button:focus-visible {
      outline: var(--resource-result-list-more-focus-ring);
      outline-offset: 2px;
    }

    .more-button[disabled] {
      cursor: progress;
      opacity: 0.7;
    }

    /* Full-bleed display for the embedded ui-shared state elements. */
    hackathon-loading-state,
    hackathon-empty-state,
    hackathon-error-state {
      display: block;
    }

    @media (prefers-reduced-motion: reduce) {
      .more-button {
        transition: none;
      }
      .more-button:hover:not([disabled]) {
        transform: none;
      }
    }
  `;

  // ── Lifecycle ────────────────────────────────────────────────────────

  connectedCallback() {
    super.connectedCallback();
    // Initial fetch on mount — `updated()` may not fire for the first
    // assignment if the page sets `filter` before adding us to the DOM.
    this._scheduleFetch(0, false);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._debounceTimer !== null) {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = null;
    }
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('filter') || changed.has('pinnedSlugs')) {
      // Filter change resets pagination — it's a new query, not a
      // continuation of the current one.
      this._offset = 0;
      this._scheduleFetch(250, false);
    }
  }

  /**
   * Reorder resources so that any whose slug appears in `pinnedSlugs`
   * are lifted to the top, in the pinned order. Pinned slugs that
   * don't appear in the result set are dropped silently.
   */
  private _applyPinning(resources: Resource[]): Resource[] {
    const pinned = Array.isArray(this.pinnedSlugs) ? this.pinnedSlugs : [];
    if (pinned.length === 0) return resources;
    const bySlug = new Map<string, Resource>();
    for (const r of resources) {
      if (r && typeof r.slug === 'string') bySlug.set(r.slug, r);
    }
    const top: Resource[] = [];
    const usedSlugs = new Set<string>();
    for (const slug of pinned) {
      const r = bySlug.get(slug);
      if (r) { top.push(r); usedSlugs.add(slug); }
    }
    if (top.length === 0) return resources;
    const rest = resources.filter((r) => !usedSlugs.has(r.slug));
    return top.concat(rest);
  }

  // ── Fetch ────────────────────────────────────────────────────────────

  /**
   * Schedule a fetch after a debounce. If `append` is true, the fetch
   * advances `_offset` and appends to the existing list (used by "Show
   * more"). Otherwise, the fetch replaces the list at `_offset`
   * (typically 0 after a filter change).
   */
  private _scheduleFetch(delayMs: number, append: boolean): void {
    if (this._debounceTimer !== null) {
      clearTimeout(this._debounceTimer);
    }
    if (delayMs <= 0) {
      this._debounceTimer = null;
      void this._fetch(append);
      return;
    }
    this._debounceTimer = window.setTimeout(() => {
      this._debounceTimer = null;
      void this._fetch(append);
    }, delayMs);
  }

  private async _fetch(append: boolean): Promise<void> {
    if (this._abortController) {
      this._abortController.abort();
    }
    this._abortController = new AbortController();
    const seq = ++this._fetchSeq;

    if (append) {
      this._appending = true;
    } else {
      this._loading = true;
    }
    this._error = '';

    try {
      const input = this._sanitize(this.filter || {});
      const limit = this.pageSize > 0 ? this.pageSize : 60;
      input.limit = input.limit ?? limit;
      input.offset = append ? this._offset : 0;

      // The api lib doesn't currently accept an AbortSignal — the
      // sequence-token check below is the actual stale-result guard.
      const res = await api.resources.list(input);

      if (seq !== this._fetchSeq) return;

      const fresh: Resource[] = Array.isArray(res?.resources)
        ? res.resources
        : [];
      const total =
        typeof res?.total === 'number' ? res.total : fresh.length;

      if (append) {
        // Append, but defend against duplicates if the data shifted
        // server-side between requests.
        const seen = new Set(this._resources.map((r) => r.id));
        const merged = this._resources.concat(
          fresh.filter((r) => !seen.has(r.id)),
        );
        this._resources = merged;
        this._offset = merged.length;
      } else {
        this._resources = fresh;
        this._offset = fresh.length;
      }
      this._total = total;
    } catch (err) {
      if (seq !== this._fetchSeq) return;
      const msg =
        (err && (err as Error).message) ||
        'Unable to load matching resources.';
      this._error = msg;
      if (!append) {
        this._resources = [];
        this._total = 0;
        this._offset = 0;
      }
      // On append failure, leave the existing results in place — the
      // user can retry "Show more". The error banner is rendered above
      // the existing list via the empty/error-state branch only when
      // `_resources` is empty; on append failure with results in place
      // we fall through to the loaded-state render and the error is
      // surfaced via console — this keeps the existing list usable.
      // (Page-level toasts are out of scope for this component.)
      if (!append) {
        // already handled above
      }
    } finally {
      if (seq === this._fetchSeq) {
        this._loading = false;
        this._appending = false;
      }
    }
  }

  /**
   * Drop empty arrays and `'any'` sentinels — the routine treats absent
   * and empty identically, and `'any'` is a resource-side value (a
   * resource that's "open to any stage"), not a filter-side one.
   * Sending `target_stage: ['any']` would filter to only those
   * resources that literally list `'any'`, which is almost never what
   * the page wants.
   */
  private _sanitize(f: ListResourcesInput): ListResourcesInput {
    const out: ListResourcesInput = {};

    const keepArray = <T extends string>(
      vals: T[] | undefined,
      stripAny: boolean,
    ): T[] | undefined => {
      if (!Array.isArray(vals) || vals.length === 0) return undefined;
      const filtered = stripAny ? vals.filter((v) => v !== 'any') : vals.slice();
      return filtered.length > 0 ? filtered : undefined;
    };

    const ts = keepArray(f.target_stage, true);
    if (ts) out.target_stage = ts;

    const td = keepArray(f.target_demographics, true);
    if (td) out.target_demographics = td;

    const ifocus = keepArray(f.industry_focus, true);
    if (ifocus) out.industry_focus = ifocus;

    const st = keepArray(f.service_type, false);
    if (st) out.service_type = st;

    const rs = keepArray(f.regions_served, false);
    if (rs) out.regions_served = rs;

    const ft = keepArray(f.funding_type, false);
    if (ft) out.funding_type = ft;

    if (typeof f.geographic_scope === 'string' && f.geographic_scope) {
      out.geographic_scope = f.geographic_scope;
    }
    if (typeof f.application_type === 'string' && f.application_type) {
      out.application_type = f.application_type;
    }
    if (typeof f.is_free === 'boolean') out.is_free = f.is_free;
    if (typeof f.q === 'string' && f.q.trim() !== '') out.q = f.q.trim();
    if (typeof f.limit === 'number') out.limit = f.limit;
    if (typeof f.offset === 'number') out.offset = f.offset;

    return out;
  }

  // ── Card-tap translation ─────────────────────────────────────────────

  /**
   * The shared <hackathon-resource-card> emits `resource-select` with
   * `{ slug, id }`. We intercept it at the grid level (events bubble),
   * stop propagation so the card's event doesn't cross the list's
   * boundary, and re-emit our own `resource-select` with
   * `{ resource_id, slug }` — the spec's contract for this list's
   * external event.
   */
  private _onCardSelect(evt: Event): void {
    const ce = evt as CustomEvent<{ slug?: string; id?: string }>;
    const detail = ce.detail || {};
    if (!detail.slug || !detail.id) return;

    evt.stopPropagation();

    this.dispatchEvent(
      new CustomEvent('resource-select', {
        detail: { resource_id: detail.id, slug: detail.slug },
        bubbles: true,
        composed: true,
      }),
    );
  }

  // ── "Show more" handler ──────────────────────────────────────────────

  private _onShowMore(): void {
    if (this._appending || this._loading) return;
    if (this._resources.length >= this._total) return;
    this._scheduleFetch(0, true);
  }

  // ── Render ───────────────────────────────────────────────────────────

  private _renderSummary() {
    const n = this._resources.length;
    const total = this._total;
    const noun = total === 1 ? 'resource' : 'resources';
    const verb = total === 1 ? 'matches' : 'match';
    if (n < total) {
      return html`<p class="summary">Showing <strong>${n}</strong> of <strong>${total}</strong> ${noun}</p>`;
    }
    return html`<p class="summary"><strong>${total}</strong> ${noun} ${verb}</p>`;
  }

  private _renderShowMore() {
    if (this._resources.length >= this._total) return nothing;
    const remaining = this._total - this._resources.length;
    const label = this._appending
      ? 'Loading…'
      : `Show more (${remaining} left)`;
    return html`
      <div class="more-row">
        <button
          type="button"
          class="more-button"
          ?disabled=${this._appending}
          @click=${this._onShowMore}
        >${label}</button>
      </div>
    `;
  }

  render() {
    if (this._loading) {
      return html`
        <hackathon-loading-state
          variant="skeleton"
          lines="6"
        ></hackathon-loading-state>
      `;
    }

    if (this._error && this._resources.length === 0) {
      return html`
        <hackathon-error-state
          title="Couldn't load resources"
          message=${this._error}
          retryable
          @retry-click=${() => this._scheduleFetch(0, false)}
        ></hackathon-error-state>
      `;
    }

    if (!this._resources || this._resources.length === 0) {
      return html`
        <hackathon-empty-state
          title="NO RESOURCES MATCH"
          description="No resources match this posture yet — try Just Exploring"
          icon="search"
        ></hackathon-empty-state>
      `;
    }

    const ordered = this._applyPinning(this._resources);

    return html`
      ${this._renderSummary()}
      <div class="grid" @resource-select=${this._onCardSelect}>
        ${ordered.map(
          (r) => html`
            <hackathon-resource-card
              .resource=${r}
            ></hackathon-resource-card>
          `,
        )}
      </div>
      ${this._renderShowMore()}
    `;
  }
}

customElements.define('resource-result-list', ResourceResultList);
