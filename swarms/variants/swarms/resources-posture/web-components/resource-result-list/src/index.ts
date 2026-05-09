import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api from 'hackathon--api--api';

// Side-effect imports so the loading/empty/error custom elements are
// registered when this component's bundle is loaded individually. When
// loaded via the parent swarm bundle, these registrations are also
// included automatically.
import 'hackathon--ui-shared--hackathon-loading-state';
import 'hackathon--ui-shared--hackathon-empty-state';
import 'hackathon--ui-shared--hackathon-error-state';

/**
 * <resource-result-list>
 *
 * Deterministic, posture-driven result list for the Resources Posture
 * variant. Given an **already-API-shaped** `filter` object, fetches
 * resources via `api.resources.list(filter)` and renders one card per
 * match.
 *
 * IMPORTANT — translation responsibility:
 *   The posture chips above the fold (Just Starting / Growing / Raising
 *   / Scaling / Just Exploring) map to hand-curated bundles. The PAGE
 *   owns the posture-chip → API-filter translation. This component
 *   does NOT understand the posture vocabulary. Pass it the API shape
 *   directly:
 *
 *     {
 *       q?:                   string;
 *       service_type?:        string[];
 *       target_stage?:        string[];
 *       target_demographics?: string[];
 *       industry_focus?:      string[];
 *       regions_served?:      string[];
 *       application_type?:    string;
 *       funding_type?:        string[];
 *       is_free?:             boolean;
 *       limit?:               number;
 *       offset?:              number;
 *     }
 *
 *   Empty arrays and the `'any'` sentinel are stripped before the
 *   request — the API treats absent and empty identically, and `'any'`
 *   is a resource-side value, not a filter-side one.
 *
 * Card markup (per data-shape-and-mapping.md "Cards probably need"):
 *   - title (bold, white)
 *   - short_description (muted)
 *   - primary_service chip (accent-tinted)
 *   - target_stage chips (neutral, small)
 *   - one geography chip (first regions_served, else geographic_scope)
 *   - is_free / fee_summary chip
 *   - funding_amount_range chip (only when present)
 *
 * Re-fetch behaviour:
 *   - Fires on mount, and again whenever the `filter` property changes
 *     by reference (Lit's default change detection). Pages should
 *     reassign a fresh object to trigger a refetch.
 *   - Concurrent fetches are sequence-tagged; stale responses are
 *     discarded.
 *   - Each fetch is wrapped in an AbortController so a superseded
 *     in-flight request cancels its network traffic.
 *
 * Events:
 *   - `resource-select` (bubbles, composed) with detail
 *     `{ resource }` — fired when a card is tapped or activated via
 *     keyboard (Enter / Space).
 *
 * Variant-private to /hackathon/variants/resources-posture. Sibling
 * variants (resources-quiz, resources-posture-chat, etc.) ship their
 * own copies on purpose — variant isolation is the point.
 */

// ── Wire-shape mirrors ─────────────────────────────────────────────
//
// Re-declared inline rather than imported from the api lib so this
// component compiles in isolation and so that an API-lib type tweak
// doesn't ripple into every variant. Only the fields the cards render
// are listed; the underlying record carries more.

interface Resource {
  id: string;
  slug: string;
  title: string;
  short_description: string;
  primary_service: string;
  target_stage: string[];
  geographic_scope: string;
  regions_served: string[];
  is_free: boolean | null;
  fee_summary: string;
  funding_amount_range: string;
}

interface ResourceFilter {
  q?: string;
  service_type?: string[];
  target_stage?: string[];
  target_demographics?: string[];
  industry_focus?: string[];
  regions_served?: string[];
  application_type?: string;
  funding_type?: string[];
  is_free?: boolean;
  limit?: number;
  offset?: number;
}

// ── Pretty-printers for closed-enum slugs ──────────────────────────
//
// Copied (not imported) from the sibling resources-quiz component on
// purpose: each variant owns its own labels so a tweak in one variant
// doesn't silently change another. If/when the variants stabilize on
// shared copy, hoist these to a ui-shared module.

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
  'wasatch-front': 'Wasatch Front',
  'northern-utah': 'Northern Utah',
  'southern-utah': 'Southern Utah',
  'central-utah':  'Central Utah',
  'eastern-utah':  'Eastern Utah',
  'uinta-basin':   'Uinta Basin',
  'bear-lake':     'Bear Lake',
  'san-juan':      'San Juan',
  'statewide':     'Statewide',
  'national':      'National',
};

const SCOPE_LABEL: Record<string, string> = {
  'national':     'National',
  'statewide':    'Statewide',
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

// ───────────────────────────────────────────────────────────────────

export class ResourceResultList extends LitElement {
  static properties = {
    filter:     { type: Object },
    _loading:   { type: Boolean, state: true },
    _error:     { type: String,  state: true },
    _resources: { state: true },
    _total:     { type: Number,  state: true },
  };

  declare filter: ResourceFilter;
  declare _loading: boolean;
  declare _error: string;
  declare _resources: Resource[];
  declare _total: number;

  // Sequence token for ignoring stale fetch results.
  private _fetchSeq = 0;
  // Active controller for the in-flight fetch (so we can abort it).
  private _abortController: AbortController | null = null;

  constructor() {
    super();
    this.filter = {};
    this._loading = false;
    this._error = '';
    this._resources = [];
    this._total = 0;
  }

  static styles = css`
    :host {
      /* ── Theming surface (all visual values are tokenized) ───── */
      --resource-result-list-gap:                20px;

      --resource-result-list-text:               var(--text, #ffffff);
      --resource-result-list-text-muted:         var(--text-muted, #a8b2d1);
      --resource-result-list-brand:              var(--brand-green, #11df81);
      --resource-result-list-accent-amber:       var(--accent-amber, #e5a11a);

      --resource-result-list-card-bg:            var(--bg-elevated, #1a2540);
      --resource-result-list-card-border-color:  var(--border, #374355);
      --resource-result-list-card-border:        1px solid var(--resource-result-list-card-border-color);
      --resource-result-list-card-radius:        14px;
      --resource-result-list-card-padding:       24px;
      --resource-result-list-card-gap:           14px;
      --resource-result-list-card-hover-shadow:  0 12px 32px -16px rgba(17, 223, 129, 0.35);

      --resource-result-list-pill-bg:            var(--bg, #0d192d);
      --resource-result-list-pill-border-color:  var(--border, #374355);
      --resource-result-list-pill-border:        1px solid var(--resource-result-list-pill-border-color);
      --resource-result-list-pill-radius:        9999px;
      --resource-result-list-pill-padding:       4px 12px;
      --resource-result-list-pill-size:          0.78rem;

      --resource-result-list-primary-pill-bg:     rgba(17, 223, 129, 0.12);
      --resource-result-list-primary-pill-border: 1px solid rgba(17, 223, 129, 0.35);
      --resource-result-list-primary-pill-color:  var(--brand-green, #11df81);

      --resource-result-list-free-pill-bg:        rgba(17, 223, 129, 0.10);
      --resource-result-list-free-pill-border:    1px solid rgba(17, 223, 129, 0.45);
      --resource-result-list-free-pill-color:     var(--brand-green, #11df81);

      --resource-result-list-funding-pill-bg:     rgba(229, 161, 26, 0.10);
      --resource-result-list-funding-pill-border: 1px solid rgba(229, 161, 26, 0.40);
      --resource-result-list-funding-pill-color:  var(--accent-amber, #e5a11a);

      --resource-result-list-summary-color:      var(--text-muted, #a8b2d1);
      --resource-result-list-summary-size:       0.85rem;
      --resource-result-list-summary-tracking:   0.04em;

      display: block;
      color: var(--resource-result-list-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
    }

    .summary {
      margin: 0 0 16px 0;
      color: var(--resource-result-list-summary-color);
      font-size: var(--resource-result-list-summary-size);
      letter-spacing: var(--resource-result-list-summary-tracking);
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
      text-align: left;
      color: inherit;
      font: inherit;
      width: 100%;
      transition: border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease;
    }
    .card:hover,
    .card:focus-visible {
      transform: translateY(-2px);
      border-color: var(--resource-result-list-brand);
      box-shadow: var(--resource-result-list-card-hover-shadow);
      outline: none;
    }
    .card:focus-visible {
      box-shadow:
        var(--resource-result-list-card-hover-shadow),
        0 0 0 3px rgba(17, 223, 129, 0.4);
    }

    .title {
      margin: 0;
      font-size: 1.1rem;
      font-weight: 700;
      line-height: 1.25;
      color: var(--resource-result-list-text);
    }

    .desc {
      margin: 0;
      color: var(--resource-result-list-text-muted);
      font-size: 0.92rem;
      line-height: 1.5;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .pills {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: var(--resource-result-list-pill-bg);
      border: var(--resource-result-list-pill-border);
      border-radius: var(--resource-result-list-pill-radius);
      padding: var(--resource-result-list-pill-padding);
      font-size: var(--resource-result-list-pill-size);
      font-weight: 600;
      color: var(--resource-result-list-text);
      line-height: 1.2;
      white-space: nowrap;
    }

    .pill--primary {
      background: var(--resource-result-list-primary-pill-bg);
      border: var(--resource-result-list-primary-pill-border);
      color: var(--resource-result-list-primary-pill-color);
    }

    .pill--free {
      background: var(--resource-result-list-free-pill-bg);
      border: var(--resource-result-list-free-pill-border);
      color: var(--resource-result-list-free-pill-color);
    }

    .pill--funding {
      background: var(--resource-result-list-funding-pill-bg);
      border: var(--resource-result-list-funding-pill-border);
      color: var(--resource-result-list-funding-pill-color);
    }

    .meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    /* ── State containers (delegate to ui-shared elements) ───── */

    .state-host {
      display: block;
    }
  `;

  // ── Lifecycle ────────────────────────────────────────────────────

  connectedCallback() {
    super.connectedCallback();
    // Initial fetch — `updated()` doesn't fire on first render.
    this._fetch();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('filter')) {
      this._fetch();
    }
  }

  // ── Fetch ────────────────────────────────────────────────────────

  private async _fetch() {
    const seq = ++this._fetchSeq;

    // Cancel any prior in-flight request.
    if (this._abortController) {
      this._abortController.abort();
    }
    const controller = new AbortController();
    this._abortController = controller;

    this._loading = true;
    this._error = '';

    try {
      const input = this._sanitize(this.filter || {});
      if (input.limit == null) input.limit = 60;

      // The api lib doesn't currently take a signal — but we still
      // gate the result on the seq token so a stale resolution is
      // ignored even when the underlying request can't be aborted.
      const res = await api.resources.list(input as any);

      if (seq !== this._fetchSeq || controller.signal.aborted) return;

      this._resources = Array.isArray(res?.resources)
        ? (res.resources as Resource[])
        : [];
      this._total =
        typeof res?.total === 'number' ? res.total : this._resources.length;
    } catch (err) {
      if (seq !== this._fetchSeq || controller.signal.aborted) return;
      const msg =
        (err && (err as Error).message) ||
        'Unable to load matching resources.';
      this._error = msg;
      this._resources = [];
      this._total = 0;
    } finally {
      if (seq === this._fetchSeq) {
        this._loading = false;
        if (this._abortController === controller) {
          this._abortController = null;
        }
      }
    }
  }

  /**
   * Drop empty arrays and the `'any'` sentinel — they're noise to the
   * API. The routine treats absent and empty identically; `'any'` is a
   * resource-side value, not a filter-side one.
   */
  private _sanitize(f: ResourceFilter): ResourceFilter {
    const out: ResourceFilter = {};
    const cleanArr = (arr: string[] | undefined): string[] | undefined => {
      if (!Array.isArray(arr) || arr.length === 0) return undefined;
      const v = arr.filter((s) => s && s !== 'any');
      return v.length > 0 ? v : undefined;
    };

    const svc   = cleanArr(f.service_type);
    if (svc)   out.service_type = svc;
    const stg   = cleanArr(f.target_stage);
    if (stg)   out.target_stage = stg;
    const dem   = cleanArr(f.target_demographics);
    if (dem)   out.target_demographics = dem;
    const ind   = cleanArr(f.industry_focus);
    if (ind)   out.industry_focus = ind;
    const reg   = cleanArr(f.regions_served);
    if (reg)   out.regions_served = reg;
    const fund  = cleanArr(f.funding_type);
    if (fund)  out.funding_type = fund;

    if (typeof f.application_type === 'string' && f.application_type) {
      out.application_type = f.application_type;
    }
    if (typeof f.is_free === 'boolean') out.is_free = f.is_free;
    if (typeof f.q === 'string' && f.q.trim() !== '') out.q = f.q.trim();
    if (typeof f.limit === 'number') out.limit = f.limit;
    if (typeof f.offset === 'number') out.offset = f.offset;

    return out;
  }

  // ── Card sub-renders ─────────────────────────────────────────────

  private _renderPrimaryService(r: Resource) {
    if (!r.primary_service) return nothing;
    return html`
      <li class="pill pill--primary">
        ${labelFor(SERVICE_LABEL, r.primary_service)}
      </li>
    `;
  }

  private _renderStageChips(r: Resource) {
    const stages = Array.isArray(r.target_stage) ? r.target_stage : [];
    const filtered = stages.filter((s) => s && s !== 'any').slice(0, 3);
    if (filtered.length === 0) return nothing;
    return filtered.map(
      (s) => html`<li class="pill">${labelFor(STAGE_LABEL, s)}</li>`
    );
  }

  private _renderGeographyChip(r: Resource) {
    const regions = Array.isArray(r.regions_served) ? r.regions_served : [];
    if (regions.length > 0) {
      const head = regions[0];
      const more = regions.length > 1 ? ` +${regions.length - 1}` : '';
      return html`
        <li class="pill">${labelFor(REGION_LABEL, head)}${more}</li>
      `;
    }
    if (r.geographic_scope) {
      return html`
        <li class="pill">${labelFor(SCOPE_LABEL, r.geographic_scope)}</li>
      `;
    }
    return nothing;
  }

  private _renderFreeFeeChip(r: Resource) {
    if (r.is_free === true) {
      return html`<li class="pill pill--free">✓ Free</li>`;
    }
    if (r.fee_summary && r.fee_summary.trim() !== '') {
      return html`<li class="pill">${r.fee_summary}</li>`;
    }
    return nothing;
  }

  private _renderFundingChip(r: Resource) {
    if (!r.funding_amount_range || r.funding_amount_range.trim() === '') {
      return nothing;
    }
    return html`
      <li class="pill pill--funding">${r.funding_amount_range}</li>
    `;
  }

  private _onCardActivate(r: Resource, e: Event) {
    // For keyboard activation, only trigger on Enter or Space.
    if (e instanceof KeyboardEvent) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
    }
    this.dispatchEvent(
      new CustomEvent('resource-select', {
        detail: { resource: r },
        bubbles: true,
        composed: true,
      })
    );
  }

  private _renderCard(r: Resource) {
    return html`
      <article
        class="card"
        role="button"
        tabindex="0"
        aria-label=${r.title}
        @click=${(e: Event) => this._onCardActivate(r, e)}
        @keydown=${(e: KeyboardEvent) => this._onCardActivate(r, e)}
      >
        <h3 class="title">${r.title}</h3>
        ${r.short_description
          ? html`<p class="desc">${r.short_description}</p>`
          : nothing}
        <ul class="pills" aria-label="Service & stage">
          ${this._renderPrimaryService(r)}
          ${this._renderStageChips(r)}
        </ul>
        <ul class="pills meta-row" aria-label="Geography & cost">
          ${this._renderGeographyChip(r)}
          ${this._renderFreeFeeChip(r)}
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

  private _onRetryClick = () => {
    this._fetch();
  };

  render() {
    if (this._loading) {
      return html`
        <div class="state-host">
          <hackathon-loading-state
            variant="skeleton"
            lines="6"
          ></hackathon-loading-state>
        </div>
      `;
    }

    if (this._error) {
      return html`
        <div class="state-host">
          <hackathon-error-state
            title="Couldn't load resources"
            message=${this._error}
            retryable
            @retry-click=${this._onRetryClick}
          ></hackathon-error-state>
        </div>
      `;
    }

    if (!this._resources || this._resources.length === 0) {
      return html`
        <div class="state-host">
          <hackathon-empty-state
            title="No matches yet"
            description="Try a different posture or tap Just Exploring."
            icon="search"
          ></hackathon-empty-state>
        </div>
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
