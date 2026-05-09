/**
 * <resource-result-list>
 *
 * Card-grid result list for the Resources — Posture & Chat variant.
 * Given an API-shaped `filter` object, fetches /hackathon/api
 * list-resources and renders one card per match.
 *
 * The component is intentionally simple and pass-through: it does NOT
 * translate posture-chip state into filter shape. The host page owns
 * that mapping. This component just accepts the filter, fetches, and
 * renders.
 *
 *     // Page-side, after a posture chip is tapped:
 *     resultList.filter = {
 *       target_stage: ['idea', 'pre-seed'],   // "Just Starting" bundle
 *       target_demographics: ['veteran'],
 *       regions_served: ['wasatch-front'],
 *     };
 *
 * Variant isolation: this lives in /hackathon/variants/resources-posture-chat
 * only. The sibling resources-posture and resources-quiz variants have their
 * own copies. Don't try to share — copies diverge as variants explore
 * different visual treatments.
 *
 * Behavior
 * --------
 *
 * - Re-fetches when `filter` changes (250ms debounce).
 * - Aborts previous in-flight requests via AbortController.
 * - Late responses ignored via a fetch-sequence token.
 * - Initial fetch on connect.
 * - `'any'` sentinels and empty arrays are stripped from the filter
 *   before the API call (the data model uses `'any'` as a resource-side
 *   value, not a filter-side one — sending it confuses the routine).
 *
 * Events
 * ------
 *
 * - `resource-select` — `{ detail: { resource } }`, bubbles + composed.
 *   Fires when a card is tapped or activated via keyboard. The host
 *   page decides what to do (navigate to a detail route, open
 *   application_url in a new tab, etc.).
 */

import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api, {
  type Resource,
  type ListResourcesInput,
} from 'hackathon--api--api';

// Side-effect imports — register the ui-shared state custom elements
// so we can use their tags below. They live at sibling URIs and are
// declared in component.yaml under dependencies.components, so the
// build externalizes these specifiers and the import map resolves
// them at runtime.
import 'hackathon--ui-shared--hackathon-loading-state';
import 'hackathon--ui-shared--hackathon-empty-state';
import 'hackathon--ui-shared--hackathon-error-state';

// ─── Pretty-print tables ────────────────────────────────────────────────
//
// These mirror the closed enums in /hackathon/resource. Founders see human
// labels; the underlying data uses kebab-case slugs. Re-declared rather
// than imported from the sibling variant — variant isolation is the point.

const STAGE_LABEL: Record<string, string> = {
  'idea':     'Idea',
  'pre-seed': 'Pre-seed',
  'seed':     'Seed',
  'early':    'Early-stage',
  'growth':   'Growth',
  'late':     'Late-stage',
  'any':      'Any stage',
};

const SERVICE_LABEL: Record<string, string> = {
  'funding-grant':     'Grants',
  'funding-loan':      'Loans',
  'funding-equity':    'Equity',
  'funding-prize':     'Pitch prizes',
  'tax-incentive':     'Tax incentives',
  'mentorship':        'Mentorship',
  'accelerator':       'Accelerator',
  'incubator':         'Incubator',
  'coworking':         'Coworking',
  'makerspace':        'Makerspace',
  'training':          'Training',
  'education':         'Education',
  'talent':            'Talent',
  'legal':             'Legal',
  'marketing-sales':   'Marketing & sales',
  'export-trade':      'Export / trade',
  'chamber':           'Chamber',
  'trade-association': 'Trade association',
  'ecosystem-org':     'Ecosystem org',
  'gov-agency':        'Government agency',
  'econ-dev':          'Economic dev',
  'event':             'Event',
  'data-research':     'Data & research',
  'real-estate':       'Real estate',
  'networking':        'Networking',
};

const REGION_LABEL: Record<string, string> = {
  'wasatch-front':  'Wasatch Front',
  'northern-utah':  'Northern Utah',
  'southern-utah':  'Southern Utah',
  'central-utah':   'Central Utah',
  'eastern-utah':   'Eastern Utah',
  'uinta-basin':    'Uinta Basin',
  'bear-lake':      'Bear Lake',
  'san-juan':       'San Juan',
  'statewide':      'Utah-wide',
  'national':       'National',
};

const SCOPE_LABEL: Record<string, string> = {
  'national':     'National',
  'statewide':    'Utah-wide',
  'multi-county': 'Multi-county',
  'county':       'County',
  'city':         'City',
  'region':       'Regional',
};

function prettyTitleCase(s: string): string {
  return s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function labelFor(table: Record<string, string>, value: string): string {
  return table[value] || prettyTitleCase(value);
}

// ─── Component ─────────────────────────────────────────────────────────

export class ResourceResultList extends LitElement {
  static properties = {
    filter:     { type: Object },
    pageSize:   { type: Number, attribute: 'page-size' },
    _loading:   { type: Boolean, state: true },
    _error:     { type: String,  state: true },
    _resources: { state: true },
    _total:     { type: Number,  state: true },
  };

  declare filter: ListResourcesInput;
  declare pageSize: number;
  declare _loading: boolean;
  declare _error: string;
  declare _resources: Resource[];
  declare _total: number;

  // Non-reactive instance fields — initialised in constructor for bun
  // compat (class-field assignments would shadow Lit's accessors).
  private _fetchSeq: number;
  private _debounceTimer: number | null;
  private _abortController: AbortController | null;

  constructor() {
    super();
    this.filter = {};
    this.pageSize = 60;
    this._loading = false;
    this._error = '';
    this._resources = [];
    this._total = 0;
    this._fetchSeq = 0;
    this._debounceTimer = null;
    this._abortController = null;
  }

  static styles = css`
    :host {
      /* ── Theming surface ─────────────────────────────────────────── */
      --resource-result-list-gap:                   20px;
      --resource-result-list-summary-color:         var(--text-muted, #a8b2d1);
      --resource-result-list-summary-size:          0.85rem;

      --resource-result-list-text:                  var(--text, #ffffff);
      --resource-result-list-text-muted:            var(--text-muted, #a8b2d1);
      --resource-result-list-brand:                 var(--brand-green, #11df81);
      --resource-result-list-brand-light:           var(--brand-green-light, #a3f0ae);
      --resource-result-list-accent-amber:          var(--accent-amber, #e5a11a);

      --resource-result-list-card-bg:               var(--bg-elevated, #2f3d5a);
      --resource-result-list-card-border-color:     var(--border, #374355);
      --resource-result-list-card-border:           1px solid var(--resource-result-list-card-border-color);
      --resource-result-list-card-radius:           14px;
      --resource-result-list-card-padding:          24px;
      --resource-result-list-card-gap:              14px;
      --resource-result-list-card-hover-shadow:     0 12px 32px -16px rgba(17, 223, 129, 0.35);

      --resource-result-list-title-size:            1.1rem;
      --resource-result-list-title-weight:          700;
      --resource-result-list-desc-size:             0.92rem;
      --resource-result-list-desc-line-height:      1.5;
      --resource-result-list-desc-clamp:            2;

      --resource-result-list-chip-bg:               var(--bg, #0d192d);
      --resource-result-list-chip-border-color:     var(--border, #374355);
      --resource-result-list-chip-border:           1px solid var(--resource-result-list-chip-border-color);
      --resource-result-list-chip-radius:           9999px;
      --resource-result-list-chip-padding:          4px 12px;
      --resource-result-list-chip-size:             0.78rem;
      --resource-result-list-chip-color:            var(--text, #ffffff);

      --resource-result-list-chip-primary-bg:       rgba(17, 223, 129, 0.14);
      --resource-result-list-chip-primary-border:   1px solid rgba(17, 223, 129, 0.45);
      --resource-result-list-chip-primary-color:    var(--brand-green, #11df81);

      --resource-result-list-chip-funding-bg:       rgba(229, 161, 26, 0.14);
      --resource-result-list-chip-funding-border:   1px solid rgba(229, 161, 26, 0.45);
      --resource-result-list-chip-funding-color:    var(--accent-amber, #e5a11a);

      display: block;
      color: var(--resource-result-list-text);
      font-family: var(
        --font-family-base,
        system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif
      );
    }

    .summary {
      margin: 0 0 16px 0;
      color: var(--resource-result-list-summary-color);
      font-size: var(--resource-result-list-summary-size);
      letter-spacing: 0.04em;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: var(--resource-result-list-gap);
    }

    .card {
      box-sizing: border-box;
      background: var(--resource-result-list-card-bg);
      border: var(--resource-result-list-card-border);
      border-radius: var(--resource-result-list-card-radius);
      padding: var(--resource-result-list-card-padding);
      display: flex;
      flex-direction: column;
      gap: var(--resource-result-list-card-gap);
      cursor: pointer;
      transition:
        border-color 160ms ease,
        transform 160ms ease,
        box-shadow 160ms ease;
      /* Reset default <button> styling — we style the article ourselves. */
      text-align: left;
      font: inherit;
      color: inherit;
      width: 100%;
    }

    .card:hover {
      transform: translateY(-2px);
      border-color: var(--resource-result-list-brand);
      box-shadow: var(--resource-result-list-card-hover-shadow);
    }

    .card:focus {
      outline: none;
    }

    .card:focus-visible {
      outline: 3px solid rgba(17, 223, 129, 0.55);
      outline-offset: 2px;
      border-color: var(--resource-result-list-brand);
    }

    .head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }

    .title {
      margin: 0;
      font-size: var(--resource-result-list-title-size);
      font-weight: var(--resource-result-list-title-weight);
      line-height: 1.25;
      color: var(--resource-result-list-text);
    }

    .desc {
      margin: 0;
      color: var(--resource-result-list-text-muted);
      font-size: var(--resource-result-list-desc-size);
      line-height: var(--resource-result-list-desc-line-height);
      display: -webkit-box;
      -webkit-line-clamp: var(--resource-result-list-desc-clamp);
      line-clamp: var(--resource-result-list-desc-clamp);
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .chip-row {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: auto;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      background: var(--resource-result-list-chip-bg);
      border: var(--resource-result-list-chip-border);
      border-radius: var(--resource-result-list-chip-radius);
      padding: var(--resource-result-list-chip-padding);
      font-size: var(--resource-result-list-chip-size);
      font-weight: 600;
      color: var(--resource-result-list-chip-color);
      line-height: 1.2;
      white-space: nowrap;
    }

    .chip--primary {
      background: var(--resource-result-list-chip-primary-bg);
      border: var(--resource-result-list-chip-primary-border);
      color: var(--resource-result-list-chip-primary-color);
    }

    .chip--funding {
      background: var(--resource-result-list-chip-funding-bg);
      border: var(--resource-result-list-chip-funding-border);
      color: var(--resource-result-list-chip-funding-color);
    }

    .chip--small {
      font-size: 0.72rem;
      padding: 3px 10px;
    }

    /* The state component slots are full-bleed within our host. */
    hackathon-loading-state,
    hackathon-empty-state,
    hackathon-error-state {
      display: block;
    }
  `;

  // ── Lifecycle ────────────────────────────────────────────────────────

  connectedCallback() {
    super.connectedCallback();
    // Initial fetch on mount — `updated()` may not fire for the first
    // assignment if the page sets `filter` before adding us to the DOM.
    this._scheduleFetch(0);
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
    if (changed.has('filter')) {
      // Debounce — chip taps and chat-driven updates can fire in
      // quick bursts; let them settle.
      this._scheduleFetch(250);
    }
  }

  // ── Fetch ────────────────────────────────────────────────────────────

  private _scheduleFetch(delayMs: number): void {
    if (this._debounceTimer !== null) {
      clearTimeout(this._debounceTimer);
    }
    if (delayMs <= 0) {
      this._debounceTimer = null;
      void this._fetch();
      return;
    }
    this._debounceTimer = window.setTimeout(() => {
      this._debounceTimer = null;
      void this._fetch();
    }, delayMs);
  }

  private async _fetch(): Promise<void> {
    // Abort any in-flight request — we're about to start a new one.
    if (this._abortController) {
      this._abortController.abort();
    }
    this._abortController = new AbortController();
    const seq = ++this._fetchSeq;

    this._loading = true;
    this._error = '';

    try {
      const input = this._sanitize(this.filter || {});
      if (input.limit == null) {
        input.limit = this.pageSize > 0 ? this.pageSize : 60;
      }

      // The api lib doesn't currently accept an AbortSignal — see the
      // _fetchSeq fallback below for handling stale responses. The
      // AbortController is still useful when the api lib gains signal
      // support; for now it's effectively a sequence guard.
      const res = await api.resources.list(input);

      // Discard if a newer fetch has already been issued.
      if (seq !== this._fetchSeq) return;

      this._resources = Array.isArray(res?.resources) ? res.resources : [];
      this._total =
        typeof res?.total === 'number' ? res.total : this._resources.length;
    } catch (err) {
      if (seq !== this._fetchSeq) return;
      const msg =
        (err && (err as Error).message) ||
        'Unable to load matching resources.';
      this._error = msg;
      this._resources = [];
      this._total = 0;
    } finally {
      if (seq === this._fetchSeq) {
        this._loading = false;
      }
    }
  }

  /**
   * Drop empty arrays and `'any'` sentinels — the routine treats absent
   * and empty identically, and `'any'` is a resource-side value (a
   * resource that's "open to any stage"), not a filter-side one. Sending
   * `target_stage: ['any']` would filter to only those resources that
   * literally list `'any'`, which is almost never what the page wants.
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
    if (typeof f.q === 'string' && f.q.trim() !== '') out.q = f.q;
    if (typeof f.limit === 'number') out.limit = f.limit;
    if (typeof f.offset === 'number') out.offset = f.offset;

    return out;
  }

  // ── Card-tap dispatch ────────────────────────────────────────────────

  private _emitSelect(resource: Resource): void {
    this.dispatchEvent(
      new CustomEvent('resource-select', {
        detail: { resource },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _onCardClick(resource: Resource): void {
    this._emitSelect(resource);
  }

  private _onCardKeydown(resource: Resource, evt: KeyboardEvent): void {
    if (evt.key === 'Enter' || evt.key === ' ') {
      evt.preventDefault();
      this._emitSelect(resource);
    }
  }

  // ── Card sub-render helpers ──────────────────────────────────────────

  private _renderPrimaryServiceChip(r: Resource) {
    if (!r.primary_service) return nothing;
    return html`<li
      class="chip chip--primary"
      title=${r.primary_service}
    >${labelFor(SERVICE_LABEL, r.primary_service)}</li>`;
  }

  private _renderStageChips(r: Resource) {
    const stages = Array.isArray(r.target_stage) ? r.target_stage : [];
    if (stages.length === 0) return nothing;
    // Drop 'any' for chip display — "any stage" is information-light
    // visually; stage chips are most useful when they discriminate.
    const meaningful = stages.filter((s) => s !== 'any');
    const display = meaningful.length > 0 ? meaningful.slice(0, 3) : ['any'];
    return display.map(
      (s) => html`<li class="chip chip--small">${labelFor(STAGE_LABEL, s)}</li>`,
    );
  }

  private _renderGeoChip(r: Resource) {
    // Prefer the most specific available regions_served entry; fall
    // back to geographic_scope. We don't render both — the card already
    // has plenty of chips.
    const regions = Array.isArray(r.regions_served) ? r.regions_served : [];
    if (regions.length > 0) {
      const label = labelFor(REGION_LABEL, regions[0]);
      const more = regions.length > 1 ? ` +${regions.length - 1}` : '';
      return html`<li class="chip">${label}${more}</li>`;
    }
    if (r.geographic_scope) {
      return html`<li class="chip">${labelFor(SCOPE_LABEL, r.geographic_scope)}</li>`;
    }
    return nothing;
  }

  private _renderCostChip(r: Resource) {
    if (r.is_free === true) {
      return html`<li class="chip chip--primary">Free</li>`;
    }
    if (r.fee_summary && r.fee_summary.trim() !== '') {
      // fee_summary can be long; keep the chip readable.
      const text =
        r.fee_summary.length > 28
          ? r.fee_summary.slice(0, 26).trimEnd() + '…'
          : r.fee_summary;
      return html`<li class="chip" title=${r.fee_summary}>${text}</li>`;
    }
    return nothing;
  }

  private _renderFundingChip(r: Resource) {
    if (!r.funding_amount_range || r.funding_amount_range.trim() === '') {
      return nothing;
    }
    return html`<li
      class="chip chip--funding"
      title=${r.funding_amount_range}
    >${r.funding_amount_range}</li>`;
  }

  private _renderCard(r: Resource) {
    return html`
      <article
        class="card"
        role="button"
        tabindex="0"
        aria-label=${`${r.title} — view details`}
        @click=${() => this._onCardClick(r)}
        @keydown=${(e: KeyboardEvent) => this._onCardKeydown(r, e)}
      >
        <header class="head">
          <h3 class="title">${r.title}</h3>
        </header>
        ${r.short_description
          ? html`<p class="desc">${r.short_description}</p>`
          : nothing}
        <ul class="chip-row" aria-label="Resource highlights">
          ${this._renderPrimaryServiceChip(r)}
          ${this._renderStageChips(r)}
          ${this._renderGeoChip(r)}
          ${this._renderCostChip(r)}
          ${this._renderFundingChip(r)}
        </ul>
      </article>
    `;
  }

  private _renderSummary() {
    const n = this._resources.length;
    const noun = n === 1 ? 'resource' : 'resources';
    const trailing = this._total > n ? ` of ${this._total}` : '';
    return html`<p class="summary">${n} ${noun}${trailing}</p>`;
  }

  // ── Top-level render ─────────────────────────────────────────────────

  render() {
    if (this._loading) {
      return html`
        <hackathon-loading-state
          variant="skeleton"
          lines="6"
        ></hackathon-loading-state>
      `;
    }

    if (this._error) {
      return html`
        <hackathon-error-state
          title="Couldn't load resources"
          message=${this._error}
          retryable
          @retry-click=${() => this._scheduleFetch(0)}
        ></hackathon-error-state>
      `;
    }

    if (!this._resources || this._resources.length === 0) {
      return html`
        <hackathon-empty-state
          title="NO MATCHES YET"
          description="No matches yet — try a different posture, ask in the chat below, or tap Just Exploring."
          icon="search"
        ></hackathon-empty-state>
      `;
    }

    return html`
      ${this._renderSummary()}
      <div class="grid">
        ${this._resources.map((r) => this._renderCard(r))}
      </div>
    `;
  }
}

customElements.define('resource-result-list', ResourceResultList);
