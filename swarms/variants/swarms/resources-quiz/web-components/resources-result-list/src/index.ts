import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api from 'hackathon--api--api';

/**
 * <resources-result-list>
 *
 * Personalized result list for the Resources Quiz variant. Given a
 * `filters` object (the same shape as `ListResourcesInput` from the
 * hackathon API lib), fetches resources and renders one card per
 * match. Each card shows:
 *
 *   - Title + application-type badge
 *   - Short description
 *   - Up to 3 key offerings as pills
 *   - A "Why matched" pill row explaining which filter dimensions hit
 *     (e.g. "Stage: pre-seed", "Industry: agriculture", "Need: mentorship")
 *
 * Loading, empty, and error states are first-class. The component
 * fetches on mount and again whenever `filters` changes by identity —
 * pages that mutate the same object reference should re-assign a fresh
 * object to trigger a refetch.
 *
 * Variant-private to /hackathon/variants/resources-quiz. No events.
 */

// ── Imported types from the api lib ────────────────────────────────────
//
// We don't import the TypeScript types directly — the api lib's runtime
// surface is stable but we want this component to compile in isolation.
// We re-declare just enough of the Resource shape to render cards.

interface Resource {
  id: string;
  slug: string;
  title: string;
  short_description: string;
  primary_service: string;
  service_type: string[];
  target_stage: string[];
  target_demographics: string[];
  industry_focus: string[];
  application_type: string;
  application_url: string;
  link: string;
  // Mirrors `ResourceKeyOffering` from the hackathon api lib —
  // re-declared inline here so this component compiles in isolation.
  key_offerings: Array<{
    text: string;
    when?: Record<string, string[]> | null;
  }>;
}

interface ResourceFilters {
  q?: string;
  service_type?: string[];
  target_stage?: string[];
  target_demographics?: string[];
  industry_focus?: string[];
  application_type?: string;
  funding_type?: string[];
  is_free?: boolean;
  limit?: number;
  offset?: number;
}

// ── Pretty-printers for closed-enum values ─────────────────────────────
//
// The data model uses kebab-case slugs. Founders see human strings.

const STAGE_LABEL: Record<string, string> = {
  'idea':     'Just an idea',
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

const INDUSTRY_LABEL: Record<string, string> = {
  'any':                       'Cross-industry',
  'aerospace-defense':         'Aerospace & defense',
  'agriculture':               'Agriculture',
  'arts-entertainment':        'Arts & entertainment',
  'bio':                       'Bio',
  'construction':              'Construction',
  'consumer':                  'Consumer',
  'cpg':                       'CPG',
  'cybersecurity':             'Cybersecurity',
  'education':                 'Education',
  'energy':                    'Energy',
  'film':                      'Film',
  'financial-services':        'Financial services',
  'fintech':                   'Fintech',
  'healthcare-life-sciences':  'Healthcare',
  'hospitality-food':          'Hospitality & food',
  'manufacturing':             'Manufacturing',
  'medtech':                   'Medtech',
  'other':                     'Other',
  'outdoor-rec':               'Outdoor recreation',
  'software-it':               'Software / IT',
  'tourism':                   'Tourism',
};

const DEMOGRAPHIC_LABEL: Record<string, string> = {
  'women':            'Women',
  'veteran':          'Veteran',
  'minority':         'Minority',
  'latino':           'Latino',
  'black':            'Black',
  'native':           'Native American',
  'aapi':             'AAPI',
  'pacific-islander': 'Pacific Islander',
  'korean':           'Korean',
  'chinese':          'Chinese',
  'lgbtq':            'LGBTQ+',
  'muslim':           'Muslim',
  'new-american':     'New American',
  'student':          'Student',
  'youth':            'Youth',
  'rural':            'Rural',
  'any':              'Open to all',
};

const APPLICATION_LABEL: Record<string, string> = {
  'application':         'Apply',
  'membership':          'Join',
  'inquiry':             'Inquire',
  'walk-in':             'Walk in',
  'event-registration':  'Register',
  'self-serve':          'Self-serve',
};

const GOAL_LABEL: Record<string, string> = {
  'validate-idea':              'Validate idea',
  'learn-business-basics':      'Learn business basics',
  'find-customers':             'Find customers',
  'find-space':                 'Find space',
  'get-grant':                  'Get a grant',
  'get-investment':             'Get investment',
  'get-loan':                   'Get a loan',
  'get-sbir-research-funding':  'SBIR / research funding',
  'hire-and-train':             'Hire & train',
  'legal-and-ip':               'Legal & IP',
  'scale-operations':           'Scale operations',
  'win-government-contracts':   'Government contracts',
  'export-international':       'Export internationally',
};

function prettyTitleCase(s: string): string {
  return s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function labelFor(table: Record<string, string>, value: string): string {
  return table[value] || prettyTitleCase(value);
}

// ── Match reasons ──────────────────────────────────────────────────────
//
// Given a Resource and the active filters, derive the "Why matched"
// chips. Each chip is a {dimension, value} pair where the resource
// actually intersects the filter — we don't blindly echo the filters
// back, because some matches are loose (a stage filter of 'pre-seed'
// matches a resource with target_stage = ['any']).
//
// Stage-style logic: a resource matches a target_stage filter if its
// target_stage[] contains the filter value, OR contains 'any', OR is
// empty (the data model says empty == "did not specify" — we treat
// that as a permissive match here).

interface MatchReason {
  dimension: string; // e.g. "Stage"
  value:     string; // e.g. "Pre-seed"
}

function deriveMatches(r: Resource, f: ResourceFilters): MatchReason[] {
  const out: MatchReason[] = [];

  // Stage — single value or empty array filter; pick the first non-'any'
  // value the resource shares with the filter, or fall back to the filter.
  if (Array.isArray(f.target_stage) && f.target_stage.length > 0) {
    const filterStages = f.target_stage.filter((s) => s !== 'any');
    if (filterStages.length > 0) {
      const rStages = Array.isArray(r.target_stage) ? r.target_stage : [];
      const hit = filterStages.find((s) => rStages.includes(s));
      if (hit) {
        out.push({ dimension: 'Stage', value: labelFor(STAGE_LABEL, hit) });
      } else if (rStages.includes('any') || rStages.length === 0) {
        out.push({
          dimension: 'Stage',
          value: `${labelFor(STAGE_LABEL, filterStages[0])} (open to all)`,
        });
      }
    }
  }

  // Service — multi-select; show the first 1-2 hits explicitly.
  if (Array.isArray(f.service_type) && f.service_type.length > 0) {
    const rServices = Array.isArray(r.service_type) ? r.service_type : [];
    const hits = f.service_type.filter((s) => rServices.includes(s));
    if (hits.length > 0) {
      const labels = hits.slice(0, 2).map((s) => labelFor(SERVICE_LABEL, s));
      const more = hits.length > 2 ? ` +${hits.length - 2}` : '';
      out.push({ dimension: 'Need', value: labels.join(', ') + more });
    }
  }

  // Industry — single value (sent as one-element array by the page).
  if (Array.isArray(f.industry_focus) && f.industry_focus.length > 0) {
    const filterIndustries = f.industry_focus.filter((i) => i !== 'any');
    if (filterIndustries.length > 0) {
      const rIndustries = Array.isArray(r.industry_focus) ? r.industry_focus : [];
      const hit = filterIndustries.find((i) => rIndustries.includes(i));
      if (hit) {
        out.push({ dimension: 'Industry', value: labelFor(INDUSTRY_LABEL, hit) });
      } else if (rIndustries.includes('any') || rIndustries.length === 0) {
        out.push({
          dimension: 'Industry',
          value: `${labelFor(INDUSTRY_LABEL, filterIndustries[0])} (cross-industry)`,
        });
      }
    }
  }

  // Demographics — multi-select; show first 1-2 hits explicitly.
  if (Array.isArray(f.target_demographics) && f.target_demographics.length > 0) {
    const filterDemos = f.target_demographics.filter((d) => d !== 'any');
    if (filterDemos.length > 0) {
      const rDemos = Array.isArray(r.target_demographics) ? r.target_demographics : [];
      const hits = filterDemos.filter((d) => rDemos.includes(d));
      if (hits.length > 0) {
        const labels = hits.slice(0, 2).map((d) => labelFor(DEMOGRAPHIC_LABEL, d));
        const more = hits.length > 2 ? ` +${hits.length - 2}` : '';
        out.push({ dimension: 'For', value: labels.join(', ') + more });
      } else if (rDemos.includes('any') || rDemos.length === 0) {
        out.push({
          dimension: 'For',
          value: `${labelFor(DEMOGRAPHIC_LABEL, filterDemos[0])} (open to all)`,
        });
      }
    }
  }

  return out;
}

// ───────────────────────────────────────────────────────────────────────

export class ResourcesResultList extends LitElement {
  static properties = {
    filters:    { type: Object },
    _loading:   { type: Boolean, state: true },
    _error:     { type: String,  state: true },
    _resources: { state: true },
    _total:     { type: Number,  state: true },
  };

  declare filters: ResourceFilters;
  declare _loading: boolean;
  declare _error: string;
  declare _resources: Resource[];
  declare _total: number;

  // Token used to ignore stale fetch results when filters change rapidly.
  private _fetchSeq = 0;

  constructor() {
    super();
    this.filters = {};
    this._loading = false;
    this._error = '';
    this._resources = [];
    this._total = 0;
  }

  static styles = css`
    :host {
      /* ── Theming surface ─────────────────────────────────────────── */
      --resources-result-list-gap:                20px;

      --resources-result-list-text:               var(--text, #ffffff);
      --resources-result-list-text-muted:         var(--text-muted, #a8b2d1);
      --resources-result-list-brand:              var(--brand-green, #11df81);
      --resources-result-list-brand-light:        var(--brand-green-light, #a3f0ae);
      --resources-result-list-brand-dark:         var(--brand-green-dark, #04813e);
      --resources-result-list-accent-amber:       var(--accent-amber, #e5a11a);

      --resources-result-list-card-bg:            var(--bg-elevated, #2f3d5a);
      --resources-result-list-card-border-color:  var(--border, #374355);
      --resources-result-list-card-border:        1px solid var(--resources-result-list-card-border-color);
      --resources-result-list-card-radius:        14px;
      --resources-result-list-card-padding:       24px;
      --resources-result-list-card-gap:           14px;

      --resources-result-list-pill-bg:            var(--bg, #0d192d);
      --resources-result-list-pill-border-color:  var(--border, #374355);
      --resources-result-list-pill-border:        1px solid var(--resources-result-list-pill-border-color);
      --resources-result-list-pill-radius:        9999px;
      --resources-result-list-pill-padding:       4px 12px;
      --resources-result-list-pill-size:          0.78rem;

      --resources-result-list-match-bg:           rgba(17, 223, 129, 0.12);
      --resources-result-list-match-border:       1px solid rgba(17, 223, 129, 0.35);
      --resources-result-list-match-color:        var(--brand-green, #11df81);

      --resources-result-list-summary-color:      var(--text-muted, #a8b2d1);
      --resources-result-list-summary-size:       0.85rem;

      display: block;
      color: var(--resources-result-list-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
    }

    .summary {
      margin: 0 0 16px 0;
      color: var(--resources-result-list-summary-color);
      font-size: var(--resources-result-list-summary-size);
      letter-spacing: 0.04em;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
      gap: var(--resources-result-list-gap);
    }

    .card {
      box-sizing: border-box;
      background: var(--resources-result-list-card-bg);
      border: var(--resources-result-list-card-border);
      border-radius: var(--resources-result-list-card-radius);
      padding: var(--resources-result-list-card-padding);
      display: flex;
      flex-direction: column;
      gap: var(--resources-result-list-card-gap);
      transition: border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease;
    }
    .card:hover {
      transform: translateY(-2px);
      border-color: var(--resources-result-list-brand);
      box-shadow: 0 12px 32px -16px rgba(17, 223, 129, 0.35);
    }

    .head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .title {
      margin: 0;
      font-size: 1.1rem;
      font-weight: 700;
      line-height: 1.25;
      color: var(--resources-result-list-text);
    }
    .title a {
      color: inherit;
      text-decoration: none;
    }
    .title a:hover {
      color: var(--resources-result-list-brand);
    }

    .badge {
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
      padding: 4px 10px;
      border-radius: 9999px;
      font-size: 0.65rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      background: rgba(229, 161, 26, 0.14);
      color: var(--resources-result-list-accent-amber);
      border: 1px solid rgba(229, 161, 26, 0.35);
    }

    .desc {
      margin: 0;
      color: var(--resources-result-list-text-muted);
      font-size: 0.92rem;
      line-height: 1.5;
      flex: 1;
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
      align-items: baseline;
      background: var(--resources-result-list-pill-bg);
      border: var(--resources-result-list-pill-border);
      border-radius: var(--resources-result-list-pill-radius);
      padding: var(--resources-result-list-pill-padding);
      font-size: var(--resources-result-list-pill-size);
      font-weight: 600;
      color: var(--resources-result-list-text);
      line-height: 1.2;
      max-width: 100%;
    }
    .pill__text {
      white-space: nowrap;
    }
    .pill__when {
      font-size: 0.7rem;
      font-weight: 500;
      color: var(--resources-result-list-text-muted);
      letter-spacing: 0.01em;
    }

    .match-block {
      margin-top: 4px;
      padding-top: 14px;
      border-top: 1px dashed var(--resources-result-list-card-border-color);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .match-label {
      margin: 0;
      font-size: 0.65rem;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--resources-result-list-match-color);
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .match-label svg {
      width: 12px;
      height: 12px;
      stroke: var(--resources-result-list-match-color);
      stroke-width: 2.4;
      fill: none;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .match-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--resources-result-list-match-bg);
      border: var(--resources-result-list-match-border);
      border-radius: 9999px;
      padding: 4px 12px;
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--resources-result-list-match-color);
      line-height: 1.2;
      white-space: nowrap;
    }
    .match-pill__dim {
      font-size: 0.62rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      opacity: 0.85;
    }
    .match-pill__sep {
      opacity: 0.55;
    }

    /* ── Empty / loading / error scaffolding ─────────────────────── */

    .state {
      box-sizing: border-box;
      padding: 56px 24px;
      text-align: center;
      background: var(--resources-result-list-card-bg);
      border: var(--resources-result-list-card-border);
      border-radius: var(--resources-result-list-card-radius);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .state__title {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      color: var(--resources-result-list-text);
    }
    .state__msg {
      margin: 0;
      color: var(--resources-result-list-text-muted);
      font-size: 0.95rem;
      line-height: 1.5;
      max-width: 56ch;
    }
    .state--error .state__title {
      color: var(--resources-result-list-accent-amber);
    }

    .spinner {
      width: 36px;
      height: 36px;
      border: 3px solid rgba(168, 178, 209, 0.25);
      border-top-color: var(--resources-result-list-brand);
      border-radius: 50%;
      animation: spin 720ms linear infinite;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `;

  // ── Lifecycle ──────────────────────────────────────────────────────

  connectedCallback() {
    super.connectedCallback();
    // Fetch on mount even if updated() has not fired yet for `filters`.
    this._fetch();
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('filters')) {
      this._fetch();
    }
  }

  // ── Fetch ──────────────────────────────────────────────────────────

  private async _fetch() {
    const seq = ++this._fetchSeq;
    this._loading = true;
    this._error = '';

    try {
      const input = this._sanitize(this.filters || {});
      // Always ask for a reasonable page size — the prototype renders
      // everything that comes back.
      if (input.limit == null) input.limit = 60;

      const res = await api.resources.list(input as any);
      // Discard if a newer fetch has already been issued.
      if (seq !== this._fetchSeq) return;
      this._resources = Array.isArray(res?.resources) ? (res.resources as Resource[]) : [];
      this._total = typeof res?.total === 'number' ? res.total : this._resources.length;
    } catch (err) {
      if (seq !== this._fetchSeq) return;
      const msg = (err && (err as Error).message) || 'Unable to load matching resources.';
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
   * Drop empty arrays and 'any' sentinels — they're noise to the API
   * (the routine treats absent and empty identically, and 'any' is a
   * resource-side value, not a filter-side one).
   */
  private _sanitize(f: ResourceFilters): ResourceFilters {
    const out: ResourceFilters = {};
    if (Array.isArray(f.service_type) && f.service_type.length > 0) {
      out.service_type = f.service_type.slice();
    }
    if (Array.isArray(f.target_stage) && f.target_stage.length > 0) {
      const v = f.target_stage.filter((s) => s !== 'any');
      if (v.length > 0) out.target_stage = v;
    }
    if (Array.isArray(f.target_demographics) && f.target_demographics.length > 0) {
      const v = f.target_demographics.filter((s) => s !== 'any');
      if (v.length > 0) out.target_demographics = v;
    }
    if (Array.isArray(f.industry_focus) && f.industry_focus.length > 0) {
      const v = f.industry_focus.filter((s) => s !== 'any');
      if (v.length > 0) out.industry_focus = v;
    }
    if (typeof f.application_type === 'string' && f.application_type) {
      out.application_type = f.application_type;
    }
    if (Array.isArray(f.funding_type) && f.funding_type.length > 0) {
      out.funding_type = f.funding_type.slice();
    }
    if (typeof f.is_free === 'boolean') out.is_free = f.is_free;
    if (typeof f.q === 'string' && f.q.trim() !== '') out.q = f.q;
    if (typeof f.limit === 'number') out.limit = f.limit;
    if (typeof f.offset === 'number') out.offset = f.offset;
    return out;
  }

  // ── Render ─────────────────────────────────────────────────────────

  private _renderApplicationBadge(r: Resource) {
    if (!r.application_type) return nothing;
    return html`<span class="badge" title=${r.application_type}>
      ${labelFor(APPLICATION_LABEL, r.application_type)}
    </span>`;
  }

  /**
   * Pretty-print the `when` predicate on a key offering. Founder-facing,
   * so we run the slug through the same label tables the rest of the
   * card uses; unknown keys fall back to `prettyTitleCase`.
   *
   *   { stage: ['pre-seed', 'seed'] }      → 'stage=Pre-seed, Seed'
   *   { goals: ['get-grant'] }             → 'goals=Get a grant'
   *   null / undefined / empty             → ''
   */
  private _formatWhen(when: Record<string, string[]> | null | undefined): string {
    if (!when || typeof when !== 'object') return '';
    const parts: string[] = [];
    for (const [key, values] of Object.entries(when)) {
      if (!Array.isArray(values) || values.length === 0) continue;
      const table =
        key === 'stage'        ? STAGE_LABEL :
        key === 'industry'     ? INDUSTRY_LABEL :
        key === 'demographics' ? DEMOGRAPHIC_LABEL :
        key === 'goals'        ? GOAL_LABEL :
        null;
      const labels = values.map((v) =>
        table ? labelFor(table, v) : prettyTitleCase(v)
      );
      parts.push(`${key}=${labels.join(', ')}`);
    }
    return parts.join(' · ');
  }

  private _renderKeyOfferings(r: Resource) {
    const offerings = Array.isArray(r.key_offerings) ? r.key_offerings : [];
    if (offerings.length === 0) return nothing;
    const top = offerings.slice(0, 3);
    return html`
      <ul class="pills" aria-label="Key offerings">
        ${top.map((o) => {
          const qualifier = this._formatWhen(o.when);
          return html`
            <li class="pill">
              <span class="pill__text">${o.text}</span>
              ${qualifier
                ? html`<span class="pill__when"> · ${qualifier}</span>`
                : nothing}
            </li>
          `;
        })}
      </ul>
    `;
  }

  private _renderMatches(r: Resource) {
    const matches = deriveMatches(r, this.filters || {});
    if (matches.length === 0) return nothing;
    return html`
      <div class="match-block">
        <p class="match-label">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <polyline points="3,8.5 6.5,12 13,4.5"></polyline>
          </svg>
          Why this matched
        </p>
        <ul class="pills" aria-label="Match reasons">
          ${matches.map((m) => html`
            <li class="match-pill">
              <span class="match-pill__dim">${m.dimension}</span>
              <span class="match-pill__sep">·</span>
              <span>${m.value}</span>
            </li>
          `)}
        </ul>
      </div>
    `;
  }

  private _resourceUrl(r: Resource): string {
    if (r.application_url) return r.application_url;
    if (r.link) return r.link;
    return `/hackathon/resource/${encodeURIComponent(r.slug || r.id)}`;
  }

  private _renderCard(r: Resource) {
    return html`
      <article class="card">
        <header class="head">
          <h3 class="title">
            <a
              href=${this._resourceUrl(r)}
              target="_blank"
              rel="noopener noreferrer"
            >${r.title}</a>
          </h3>
          ${this._renderApplicationBadge(r)}
        </header>
        ${r.short_description
          ? html`<p class="desc">${r.short_description}</p>`
          : nothing}
        ${this._renderKeyOfferings(r)}
        ${this._renderMatches(r)}
      </article>
    `;
  }

  private _renderSummary() {
    const n = this._resources.length;
    const noun = n === 1 ? 'match' : 'matches';
    const trailing = this._total > n ? ` of ${this._total}` : '';
    return html`<p class="summary">${n} ${noun}${trailing} for your answers</p>`;
  }

  render() {
    if (this._loading) {
      return html`
        <div class="state" role="status" aria-live="polite">
          <div class="spinner" aria-hidden="true"></div>
          <p class="state__title">Finding your matches…</p>
          <p class="state__msg">Searching Utah's resource directory.</p>
        </div>
      `;
    }

    if (this._error) {
      return html`
        <div class="state state--error" role="alert">
          <p class="state__title">Couldn't load matches</p>
          <p class="state__msg">${this._error}</p>
        </div>
      `;
    }

    if (!this._resources || this._resources.length === 0) {
      return html`
        <div class="state">
          <p class="state__title">No matches yet</p>
          <p class="state__msg">
            Try widening your answers — pick "I'm not sure" for stage, or
            skip the demographics question if it's narrowing things too much.
          </p>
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

customElements.define('resources-result-list', ResourcesResultList);
