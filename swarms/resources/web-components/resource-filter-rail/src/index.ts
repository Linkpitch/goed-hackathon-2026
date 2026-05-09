/**
 * <resource-filter-rail>
 *
 * Identity-axis filter rail for the Resources Navigator. Sits to the
 * left of <resource-result-list> on desktop, collapses to a drawer on
 * mobile. Owns:
 *
 *   - Free-text search (q)
 *   - Industry (industry_focus, multi)
 *   - Region (regions_served, multi)
 *   - Who is this for? (target_demographics, multi)
 *   - Cost (is_free toggle: any | free only)
 *   - Type (primary_service, grouped, multi)
 *
 * Posture is OWNED BY THE PAGE — the rail receives the active posture's
 * filter via the `postureFilter` property and combines it with its own
 * selections to compute the merged `ListResourcesInput` it emits.
 *
 * Counts: the rail performs a single fetch with `postureFilter` only
 * (no identity overlay) up to limit=200, and computes per-option counts
 * client-side from the result set. Selecting an identity filter does
 * NOT re-pull counts — the counts shown are "how many resources in this
 * posture have value X", which stays stable while the user picks. This
 * is the standard Amazon-style facet behaviour at this data scale.
 *
 * Events:
 *   - `identity-change`, `{ identity: Partial<ListResourcesInput> }`,
 *     bubbles + composed. Fired on every selection change.
 */

import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api, {
  type Resource,
  type ListResourcesInput,
  type ResourceIndustryFocus,
  type ResourceTargetDemographic,
  type ResourceRegionServed,
  type ResourceServiceType,
} from 'hackathon--api--api';

// ─── Vocabulary + display labels ────────────────────────────────────

interface Option<T extends string> {
  value: T;
  label: string;
}

// Curated subset and display ordering. We don't show every closed-enum
// value — we show the ones founders actually use, ordered by usefulness.
// Long tails ("any" sentinels, ultra-narrow demos) are omitted from the
// rail UI but still flow through if posture or other filters select them.

const INDUSTRIES: Option<ResourceIndustryFocus>[] = [
  { value: 'software-it',              label: 'Software / IT' },
  { value: 'aerospace-defense',        label: 'Aerospace & Defense' },
  { value: 'healthcare-life-sciences', label: 'Healthcare & Life Sciences' },
  { value: 'bio',                      label: 'Biotech' },
  { value: 'medtech',                  label: 'Medtech' },
  { value: 'manufacturing',            label: 'Manufacturing' },
  { value: 'cpg',                      label: 'Consumer / CPG' },
  { value: 'retail-ecommerce',         label: 'Retail & Ecommerce' },
  { value: 'agriculture',              label: 'Agriculture' },
  { value: 'outdoor-rec',              label: 'Outdoor Recreation' },
  { value: 'tourism',                  label: 'Tourism' },
  { value: 'hospitality-food',         label: 'Hospitality & Food' },
  { value: 'energy',                   label: 'Energy' },
  { value: 'fintech',                  label: 'Fintech' },
  { value: 'financial-services',       label: 'Financial Services' },
  { value: 'cybersecurity',            label: 'Cybersecurity' },
  { value: 'construction',             label: 'Construction' },
  { value: 'service-trades',           label: 'Service Trades' },
  { value: 'education',                label: 'Education' },
  { value: 'arts-entertainment',       label: 'Arts & Entertainment' },
  { value: 'film',                     label: 'Film' },
  { value: 'consumer',                 label: 'Consumer' },
  { value: 'other',                    label: 'Other' },
];

const REGIONS: Option<ResourceRegionServed>[] = [
  { value: 'wasatch-front', label: 'Wasatch Front' },
  { value: 'northern-utah', label: 'Northern Utah' },
  { value: 'southern-utah', label: 'Southern Utah' },
  { value: 'central-utah',  label: 'Central Utah' },
  { value: 'eastern-utah',  label: 'Eastern Utah' },
  { value: 'uinta-basin',   label: 'Uinta Basin' },
  { value: 'bear-lake',     label: 'Bear Lake' },
  { value: 'san-juan',      label: 'San Juan' },
  { value: 'statewide',     label: 'Statewide' },
  { value: 'national',      label: 'National (federal)' },
];

const DEMOGRAPHICS: Option<ResourceTargetDemographic>[] = [
  { value: 'women',            label: 'Women' },
  { value: 'veteran',          label: 'Veterans' },
  { value: 'rural',            label: 'Rural' },
  { value: 'minority',         label: 'Minority-owned' },
  { value: 'latino',           label: 'Latino / Hispanic' },
  { value: 'black',            label: 'Black' },
  { value: 'native',           label: 'Native American' },
  { value: 'aapi',             label: 'AAPI' },
  { value: 'pacific-islander', label: 'Pacific Islander' },
  { value: 'lgbtq',            label: 'LGBTQ+' },
  { value: 'new-american',     label: 'New American / Refugee' },
  { value: 'student',          label: 'Student' },
  { value: 'youth',            label: 'Youth' },
];

interface TypeGroup {
  label: string;
  options: Option<ResourceServiceType>[];
}

const TYPE_GROUPS: TypeGroup[] = [
  {
    label: 'Funding',
    options: [
      { value: 'funding-grant',  label: 'Grants' },
      { value: 'funding-loan',   label: 'Loans' },
      { value: 'funding-equity', label: 'Equity' },
      { value: 'funding-prize',  label: 'Pitch prizes' },
      { value: 'tax-incentive',  label: 'Tax incentives' },
    ],
  },
  {
    label: 'Programs',
    options: [
      { value: 'accelerator',  label: 'Accelerator' },
      { value: 'incubator',    label: 'Incubator' },
      { value: 'mentorship',   label: 'Mentorship' },
      { value: 'training',     label: 'Training' },
      { value: 'education',    label: 'Education' },
    ],
  },
  {
    label: 'Spaces',
    options: [
      { value: 'coworking',   label: 'Coworking' },
      { value: 'makerspace',  label: 'Makerspace' },
      { value: 'real-estate', label: 'Real estate' },
    ],
  },
  {
    label: 'Community & Support',
    options: [
      { value: 'chamber',           label: 'Chamber of Commerce' },
      { value: 'trade-association', label: 'Trade association' },
      { value: 'ecosystem-org',     label: 'Ecosystem org' },
      { value: 'networking',        label: 'Networking' },
      { value: 'event',             label: 'Events' },
    ],
  },
  {
    label: 'Government & Services',
    options: [
      { value: 'gov-agency',      label: 'Government agency' },
      { value: 'econ-dev',        label: 'Economic development' },
      { value: 'export-trade',    label: 'Export & trade' },
      { value: 'legal',           label: 'Legal' },
      { value: 'talent',          label: 'Talent / hiring' },
      { value: 'marketing-sales', label: 'Marketing & sales' },
      { value: 'data-research',   label: 'Data & research' },
    ],
  },
];

// ─── Component ──────────────────────────────────────────────────────

type CountMap = Record<string, number>;

interface FacetCounts {
  industry:    CountMap;
  region:      CountMap;
  demographic: CountMap;
  service:     CountMap;
  free:        number;     // count where is_free === true
  paid:        number;     // count where is_free === false (not null)
  total:       number;
}

const EMPTY_COUNTS: FacetCounts = {
  industry: {},
  region: {},
  demographic: {},
  service: {},
  free: 0,
  paid: 0,
  total: 0,
};

export class ResourceFilterRail extends LitElement {
  static properties = {
    postureFilter: { type: Object, attribute: 'posture-filter' },
    _q:            { state: true },
    _industry:     { state: true },
    _region:       { state: true },
    _demographic:  { state: true },
    _service:      { state: true },
    _freeOnly:     { state: true },
    _counts:       { state: true },
    _showAllIndustries:   { state: true },
    _showAllDemographics: { state: true },
    _typeOpen:     { state: true },
  };

  declare postureFilter: ListResourcesInput;
  declare _q: string;
  declare _industry: Set<string>;
  declare _region: Set<string>;
  declare _demographic: Set<string>;
  declare _service: Set<string>;
  declare _freeOnly: boolean;
  declare _counts: FacetCounts;
  declare _showAllIndustries: boolean;
  declare _showAllDemographics: boolean;
  declare _typeOpen: boolean;

  private _qDebounce: number | null = null;
  private _countsSeq: number = 0;

  constructor() {
    super();
    this.postureFilter = {};
    this._q = '';
    this._industry = new Set();
    this._region = new Set();
    this._demographic = new Set();
    this._service = new Set();
    this._freeOnly = false;
    this._counts = EMPTY_COUNTS;
    this._showAllIndustries = false;
    this._showAllDemographics = false;
    this._typeOpen = false;
  }

  static styles = css`
    :host {
      --rail-bg:           transparent;
      --rail-text:         var(--text, #ffffff);
      --rail-text-muted:   var(--text-muted, #a8b2d1);
      --rail-brand:        var(--brand-green, #11df81);
      --rail-brand-light:  var(--brand-green-light, #a3f0ae);
      --rail-border:       var(--border, #374355);
      --rail-input-bg:     var(--input-bg, #242d3d);
      --rail-elevated:     var(--bg-elevated, #2f3d5a);

      display: block;
      color: var(--rail-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
      font-size: 0.92rem;
    }

    .rail {
      display: flex;
      flex-direction: column;
      gap: 28px;
    }

    /* ── Search ─────────────────────────────────────────────────────── */
    .search {
      position: relative;
    }
    .search input {
      width: 100%;
      box-sizing: border-box;
      padding: 12px 14px 12px 40px;
      background: var(--rail-input-bg);
      border: 1px solid var(--rail-border);
      border-radius: 9999px;
      color: var(--rail-text);
      font: inherit;
      font-size: 0.95rem;
      transition: border-color 160ms ease, box-shadow 160ms ease;
    }
    .search input::placeholder { color: var(--rail-text-muted); }
    .search input:focus {
      outline: none;
      border-color: var(--rail-brand);
      box-shadow: 0 0 0 3px rgba(17, 223, 129, 0.18);
    }
    .search-icon {
      position: absolute;
      left: 14px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--rail-text-muted);
      pointer-events: none;
      font-size: 1rem;
    }

    /* ── Section ────────────────────────────────────────────────────── */
    .section {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .section-heading {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      margin: 0;
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.16em;
      color: var(--rail-brand);
    }
    .section-clear {
      appearance: none; cursor: pointer;
      background: transparent; border: none; padding: 0;
      color: var(--rail-text-muted);
      font: inherit; font-size: 0.72rem;
      letter-spacing: 0.04em; text-transform: none;
      text-decoration: underline; text-underline-offset: 2px;
    }
    .section-clear:hover { color: var(--rail-brand-light); }

    /* ── Option list ────────────────────────────────────────────────── */
    .options {
      list-style: none;
      margin: 0; padding: 0;
      display: flex; flex-direction: column;
      gap: 4px;
    }
    .option {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 8px;
      border-radius: 8px;
      cursor: pointer;
      user-select: none;
      transition: background-color 120ms ease;
    }
    .option:hover { background: rgba(255, 255, 255, 0.04); }
    .option input[type="checkbox"] {
      accent-color: var(--rail-brand);
      width: 16px; height: 16px;
      flex-shrink: 0;
      cursor: pointer;
    }
    .option input[type="radio"] {
      accent-color: var(--rail-brand);
      width: 16px; height: 16px;
      flex-shrink: 0;
      cursor: pointer;
    }
    .option-label {
      flex: 1; min-width: 0;
      display: flex; align-items: baseline; justify-content: space-between;
      gap: 8px;
    }
    .option-text {
      color: var(--rail-text);
      font-size: 0.92rem;
      line-height: 1.3;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .option-count {
      color: var(--rail-text-muted);
      font-size: 0.78rem;
      font-variant-numeric: tabular-nums;
      flex-shrink: 0;
    }
    .option.is-zero { opacity: 0.4; pointer-events: none; }
    .option.is-zero input { pointer-events: none; }
    .option.is-checked .option-text { color: var(--rail-brand-light); font-weight: 600; }

    .show-more-btn {
      appearance: none; cursor: pointer;
      background: transparent;
      border: none;
      padding: 4px 8px;
      color: var(--rail-brand);
      font: inherit; font-size: 0.82rem;
      font-weight: 600;
      text-align: left;
      align-self: flex-start;
    }
    .show-more-btn:hover { color: var(--rail-brand-light); text-decoration: underline; }

    /* ── Type group (collapsible) ───────────────────────────────────── */
    .type-toggle {
      appearance: none; cursor: pointer;
      background: transparent; border: none;
      padding: 0;
      width: 100%;
      display: flex; align-items: center; justify-content: space-between;
      color: var(--rail-brand);
      font: inherit;
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.16em;
    }
    .type-toggle:hover { color: var(--rail-brand-light); }
    .type-toggle .chev {
      transition: transform 160ms ease;
      font-size: 0.65rem;
      color: var(--rail-text-muted);
    }
    .type-toggle[aria-expanded="true"] .chev { transform: rotate(90deg); }

    .type-group {
      margin-top: 12px;
    }
    .type-group-label {
      margin: 14px 0 4px 0;
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: var(--rail-text-muted);
      text-transform: uppercase;
    }
    .type-group:first-child .type-group-label { margin-top: 0; }

    /* ── Cost (radio pair) ──────────────────────────────────────────── */
    .cost-options {
      list-style: none; margin: 0; padding: 0;
      display: flex; flex-direction: column; gap: 4px;
    }

    /* ── Clear all ──────────────────────────────────────────────────── */
    .clear-all {
      appearance: none; cursor: pointer;
      background: transparent;
      border: 1px solid var(--rail-border);
      border-radius: 9999px;
      padding: 8px 16px;
      color: var(--rail-text-muted);
      font: inherit; font-size: 0.82rem; font-weight: 600;
      letter-spacing: 0.04em;
      align-self: flex-start;
      transition: color 160ms ease, border-color 160ms ease;
    }
    .clear-all:hover { color: var(--rail-text); border-color: var(--rail-text-muted); }
    .clear-all:disabled { opacity: 0.4; cursor: default; }
  `;

  // ─── Lifecycle ────────────────────────────────────────────────────

  // Counts are refreshed exclusively from `updated()`, which Lit invokes
  // with all initial properties in the changed map after the first render.
  // We deliberately do NOT call `_refreshCounts` from `connectedCallback`
  // — that fires before the page has set `postureFilter` from outside,
  // so a fetch kicked off there races with the posture-driven one. The
  // sequence guard inside _refreshCounts makes either pattern correct,
  // but skipping the connectedCallback fetch is one less request per load.

  updated(changed: Map<string, unknown>) {
    if (changed.has('postureFilter')) {
      // Posture changed — clear identity selections and refetch counts
      this._industry = new Set();
      this._region = new Set();
      this._demographic = new Set();
      this._service = new Set();
      this._freeOnly = false;
      this._q = '';
      void this._refreshCounts();
      this._emit();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._qDebounce !== null) clearTimeout(this._qDebounce);
  }

  // ─── Counts fetch ─────────────────────────────────────────────────

  private async _refreshCounts(): Promise<void> {
    // Sequence guard: discard stale resolutions when posture changes
    // mid-fetch (the api lib doesn't accept an AbortSignal). Without
    // this an early `connectedCallback` fetch with an empty filter
    // can resolve AFTER a later posture-filtered fetch and overwrite
    // the smaller, correct count set with the catalog-wide one.
    const seq = ++this._countsSeq;

    try {
      const filter = this._sanitize({
        ...this.postureFilter,
        limit: 200,
        offset: 0,
      });
      const res = await api.resources.list(filter);
      if (seq !== this._countsSeq) return;
      const list: Resource[] = Array.isArray(res?.resources) ? res.resources : [];
      this._counts = computeCounts(list);
    } catch (err) {
      if (seq !== this._countsSeq) return;
      console.warn('[resource-filter-rail] counts fetch failed:', err);
    }
  }

  // ─── Filter merge + emit ──────────────────────────────────────────

  private _mergedFilter(): ListResourcesInput {
    const merged: ListResourcesInput = { ...this.postureFilter };

    // Identity multi-selects: replace (not intersect) any posture-supplied
    // value on the same axis. Posture rarely sets these axes so this
    // works in practice; if posture and rail both set industry, the
    // user's pick wins.
    if (this._industry.size > 0) {
      merged.industry_focus = Array.from(this._industry) as ResourceIndustryFocus[];
    }
    if (this._region.size > 0) {
      merged.regions_served = Array.from(this._region) as ResourceRegionServed[];
    }
    if (this._demographic.size > 0) {
      merged.target_demographics = Array.from(this._demographic) as ResourceTargetDemographic[];
    }
    if (this._service.size > 0) {
      // Type rail filter → service_type. If posture also sets service_type
      // (e.g. Raising), intersect via union — server does array-overlap
      // so widening with the user's picks is the safest mental model.
      const postureSet = new Set(merged.service_type ?? []);
      this._service.forEach((v) => postureSet.add(v));
      merged.service_type = Array.from(postureSet) as ResourceServiceType[];
    }
    if (this._freeOnly) merged.is_free = true;
    const q = this._q.trim();
    if (q) merged.q = q;

    return this._sanitize(merged);
  }

  private _sanitize(f: ListResourcesInput): ListResourcesInput {
    const out: ListResourcesInput = {};
    const keep = <T extends string>(vals: T[] | undefined): T[] | undefined => {
      if (!Array.isArray(vals) || vals.length === 0) return undefined;
      const v = vals.filter((x) => x && x !== 'any');
      return v.length > 0 ? v : undefined;
    };
    if (keep(f.target_stage))         out.target_stage = keep(f.target_stage)!;
    if (keep(f.target_demographics))  out.target_demographics = keep(f.target_demographics)!;
    if (keep(f.industry_focus))       out.industry_focus = keep(f.industry_focus)!;
    if (keep(f.service_type))         out.service_type = keep(f.service_type)!;
    if (keep(f.regions_served))       out.regions_served = keep(f.regions_served)!;
    if (keep(f.funding_type))         out.funding_type = keep(f.funding_type)!;
    if (keep(f.goals_served as any))  out.goals_served = keep(f.goals_served as any) as any;
    if (typeof f.geographic_scope === 'string' && f.geographic_scope) out.geographic_scope = f.geographic_scope;
    if (typeof f.application_type  === 'string' && f.application_type)  out.application_type  = f.application_type;
    if (typeof f.is_free === 'boolean') out.is_free = f.is_free;
    if (typeof f.q === 'string' && f.q.trim() !== '') out.q = f.q.trim();
    if (typeof f.limit  === 'number') out.limit  = f.limit;
    if (typeof f.offset === 'number') out.offset = f.offset;
    return out;
  }

  private _emit(): void {
    this.dispatchEvent(new CustomEvent('identity-change', {
      detail: { filter: this._mergedFilter() },
      bubbles: true,
      composed: true,
    }));
  }

  // ─── Selection toggles ────────────────────────────────────────────

  private _toggle(set: Set<string>, value: string, prop: 'industry' | 'region' | 'demographic' | 'service'): void {
    const next = new Set(set);
    if (next.has(value)) next.delete(value); else next.add(value);
    if (prop === 'industry')    this._industry    = next;
    if (prop === 'region')      this._region      = next;
    if (prop === 'demographic') this._demographic = next;
    if (prop === 'service')     this._service     = next;
    this._emit();
  }

  private _setFreeOnly(v: boolean): void {
    if (this._freeOnly === v) return;
    this._freeOnly = v;
    this._emit();
  }

  private _onSearchInput(e: Event): void {
    const v = (e.target as HTMLInputElement).value;
    this._q = v;
    if (this._qDebounce !== null) clearTimeout(this._qDebounce);
    this._qDebounce = window.setTimeout(() => this._emit(), 250);
  }

  private _clearSection(prop: 'industry' | 'region' | 'demographic' | 'service'): void {
    if (prop === 'industry')    this._industry    = new Set();
    if (prop === 'region')      this._region      = new Set();
    if (prop === 'demographic') this._demographic = new Set();
    if (prop === 'service')     this._service     = new Set();
    this._emit();
  }

  private _clearAll(): void {
    this._industry = new Set();
    this._region = new Set();
    this._demographic = new Set();
    this._service = new Set();
    this._freeOnly = false;
    this._q = '';
    const inp = this.renderRoot.querySelector('.search input') as HTMLInputElement | null;
    if (inp) inp.value = '';
    this._emit();
  }

  private _hasAnySelection(): boolean {
    return (
      this._industry.size > 0 ||
      this._region.size > 0 ||
      this._demographic.size > 0 ||
      this._service.size > 0 ||
      this._freeOnly ||
      this._q.trim() !== ''
    );
  }

  // ─── Sub-renders ──────────────────────────────────────────────────

  private _renderOptionList<T extends string>(
    options: Option<T>[],
    selected: Set<string>,
    counts: CountMap,
    prop: 'industry' | 'region' | 'demographic' | 'service',
    limit?: number,
  ) {
    // Sort by count desc, then by label. Zero-count options sink to bottom.
    const enriched = options.map((o) => ({
      ...o,
      count: counts[o.value] || 0,
    }));
    enriched.sort((a, b) => {
      if (a.count !== b.count) return b.count - a.count;
      return a.label.localeCompare(b.label);
    });

    const visible = limit ? enriched.slice(0, limit) : enriched;

    return html`
      <ul class="options">
        ${visible.map((o) => {
          const checked = selected.has(o.value);
          const zero = o.count === 0 && !checked;
          return html`
            <li class="option ${checked ? 'is-checked' : ''} ${zero ? 'is-zero' : ''}">
              <label class="option-label" style="display: contents;">
                <input
                  type="checkbox"
                  .checked=${checked}
                  ?disabled=${zero}
                  @change=${() => this._toggle(selected, o.value, prop)}
                />
                <span class="option-label">
                  <span class="option-text">${o.label}</span>
                  <span class="option-count">${o.count}</span>
                </span>
              </label>
            </li>
          `;
        })}
      </ul>
    `;
  }

  render() {
    const c = this._counts;

    const industryLimit = this._showAllIndustries ? undefined : 8;
    const demoLimit = this._showAllDemographics ? undefined : 6;

    return html`
      <div class="rail">
        <!-- ── Search ───────────────────────────── -->
        <div class="search">
          <span class="search-icon" aria-hidden="true">🔍</span>
          <input
            type="search"
            placeholder="Search resources…"
            aria-label="Search resources"
            .value=${this._q}
            @input=${(e: Event) => this._onSearchInput(e)}
          />
        </div>

        <!-- ── Industry ─────────────────────────── -->
        <section class="section" aria-labelledby="rail-industry">
          <h3 id="rail-industry" class="section-heading">
            <span>Industry</span>
            ${this._industry.size > 0
              ? html`<button class="section-clear" @click=${() => this._clearSection('industry')}>Clear</button>`
              : nothing}
          </h3>
          ${this._renderOptionList(INDUSTRIES, this._industry, c.industry, 'industry', industryLimit)}
          ${INDUSTRIES.length > 8 && !this._showAllIndustries
            ? html`<button class="show-more-btn" @click=${() => { this._showAllIndustries = true; }}>Show all ${INDUSTRIES.length} industries →</button>`
            : nothing}
        </section>

        <!-- ── Region ───────────────────────────── -->
        <section class="section" aria-labelledby="rail-region">
          <h3 id="rail-region" class="section-heading">
            <span>Region</span>
            ${this._region.size > 0
              ? html`<button class="section-clear" @click=${() => this._clearSection('region')}>Clear</button>`
              : nothing}
          </h3>
          ${this._renderOptionList(REGIONS, this._region, c.region, 'region')}
        </section>

        <!-- ── Demographics ─────────────────────── -->
        <section class="section" aria-labelledby="rail-demo">
          <h3 id="rail-demo" class="section-heading">
            <span>Who is this for?</span>
            ${this._demographic.size > 0
              ? html`<button class="section-clear" @click=${() => this._clearSection('demographic')}>Clear</button>`
              : nothing}
          </h3>
          ${this._renderOptionList(DEMOGRAPHICS, this._demographic, c.demographic, 'demographic', demoLimit)}
          ${DEMOGRAPHICS.length > 6 && !this._showAllDemographics
            ? html`<button class="show-more-btn" @click=${() => { this._showAllDemographics = true; }}>Show all ${DEMOGRAPHICS.length} →</button>`
            : nothing}
        </section>

        <!-- ── Cost ─────────────────────────────── -->
        <section class="section" aria-labelledby="rail-cost">
          <h3 id="rail-cost" class="section-heading"><span>Cost</span></h3>
          <ul class="cost-options">
            <li class="option ${!this._freeOnly ? 'is-checked' : ''}">
              <label class="option-label" style="display: contents;">
                <input
                  type="radio"
                  name="rail-cost"
                  .checked=${!this._freeOnly}
                  @change=${() => this._setFreeOnly(false)}
                />
                <span class="option-label">
                  <span class="option-text">Any cost</span>
                  <span class="option-count">${c.total}</span>
                </span>
              </label>
            </li>
            <li class="option ${this._freeOnly ? 'is-checked' : ''} ${c.free === 0 ? 'is-zero' : ''}">
              <label class="option-label" style="display: contents;">
                <input
                  type="radio"
                  name="rail-cost"
                  .checked=${this._freeOnly}
                  ?disabled=${c.free === 0}
                  @change=${() => this._setFreeOnly(true)}
                />
                <span class="option-label">
                  <span class="option-text">Free only</span>
                  <span class="option-count">${c.free}</span>
                </span>
              </label>
            </li>
          </ul>
        </section>

        <!-- ── Type (collapsible) ───────────────── -->
        <section class="section" aria-labelledby="rail-type">
          <button
            class="type-toggle"
            id="rail-type"
            aria-expanded=${this._typeOpen ? 'true' : 'false'}
            @click=${() => { this._typeOpen = !this._typeOpen; }}
          >
            <span>Resource type${this._service.size > 0 ? ` (${this._service.size})` : ''}</span>
            <span class="chev" aria-hidden="true">▶</span>
          </button>
          ${this._typeOpen
            ? html`
                <div class="type-group">
                  ${TYPE_GROUPS.map((g) => html`
                    <div>
                      <div class="type-group-label">${g.label}</div>
                      ${this._renderOptionList(g.options, this._service, c.service, 'service')}
                    </div>
                  `)}
                  ${this._service.size > 0
                    ? html`<button class="show-more-btn" @click=${() => this._clearSection('service')}>Clear types</button>`
                    : nothing}
                </div>
              `
            : nothing}
        </section>

        <button
          class="clear-all"
          ?disabled=${!this._hasAnySelection()}
          @click=${() => this._clearAll()}
        >Clear all filters</button>
      </div>
    `;
  }
}

// ─── Count computation ──────────────────────────────────────────────

function computeCounts(resources: Resource[]): FacetCounts {
  const industry: CountMap    = {};
  const region: CountMap      = {};
  const demographic: CountMap = {};
  const service: CountMap     = {};
  let free = 0;
  let paid = 0;

  for (const r of resources) {
    (r.industry_focus ?? []).forEach((v) => {
      if (!v || v === 'any') return;
      industry[v] = (industry[v] || 0) + 1;
    });
    (r.regions_served ?? []).forEach((v) => {
      if (!v) return;
      region[v] = (region[v] || 0) + 1;
    });
    (r.target_demographics ?? []).forEach((v) => {
      if (!v || v === 'any') return;
      demographic[v] = (demographic[v] || 0) + 1;
    });
    (r.service_type ?? []).forEach((v) => {
      if (!v) return;
      service[v] = (service[v] || 0) + 1;
    });
    if (r.is_free === true) free++;
    else if (r.is_free === false) paid++;
  }

  return {
    industry, region, demographic, service,
    free, paid,
    total: resources.length,
  };
}

customElements.define('resource-filter-rail', ResourceFilterRail);
