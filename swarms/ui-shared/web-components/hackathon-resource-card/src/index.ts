import { LitElement, html, css, nothing } from 'alera--shared-js--lit';

/**
 * <hackathon-resource-card>
 *
 * Shared resource card — the single source of truth for resource visuals
 * across the site. Used by the canonical Resources Navigator and any
 * future product surface that lists resources.
 *
 * The component takes a `resource` object (full or partial — every
 * field is optional except `id` + `slug`, which are required for the
 * select event payload) and renders:
 *
 *   - Title
 *   - Short description (2-line CSS clamp)
 *   - Pill row 1 — primary service + stage chips
 *   - Pill row 2 — geography + free/fee + funding range + application type
 *
 * Emits `resource-select` (bubbles, composed) with detail
 * `{ slug, id }` when clicked or activated via Enter/Space.
 *
 * Equal-height: the card is `height: 100%` of its containing grid cell
 * and uses internal flex with `margin-top: auto` on the trailing pill
 * row, so sparse cards don't collapse and full cards align cleanly.
 *
 * Out of scope (per spec):
 *   - No "Why matched" pills (quiz-variant-only).
 *   - No inline apply button (the host page links out from detail).
 */

// ── Wire-shape mirror ──────────────────────────────────────────────
//
// Re-declared inline rather than imported from the api lib so this
// component compiles in isolation and so an API-lib type tweak doesn't
// ripple into shared UI. Mirrors the canonical /hackathon/resource
// data model. Only `id` and `slug` are required — every other field is
// optional, matching the spec's "full or partial resource record".

interface Resource {
  id: string;
  slug: string;
  title?: string;
  short_description?: string;
  primary_service?: string;
  target_stage?: string[];
  geographic_scope?: string;
  regions_served?: string[];
  is_free?: boolean | null;
  fee_summary?: string;
  funding_amount_range?: string;
  application_type?: string;
}

// ── Pretty-printers for closed-enum slugs ──────────────────────────
//
// Inline, not shared with the variants. The variants explicitly own
// their own copies (variant isolation is the point); this canonical
// card owns the labels for shared, cross-product surfaces. If a
// shared label module ever lands, this is a candidate hoist.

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

const APPLICATION_TYPE_LABEL: Record<string, string> = {
  'application':        'Apply',
  'membership':         'Membership',
  'inquiry':            'Inquiry',
  'walk-in':            'Walk-in',
  'event-registration': 'Register',
  'self-serve':         'Self-serve',
};

function prettyTitleCase(s: string): string {
  return s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function labelFor(table: Record<string, string>, value: string): string {
  return table[value] || prettyTitleCase(value);
}

/**
 * Format a USD amount as a compact display string:
 *   - >= $1M → "$N.NM" (one decimal, trailing ".0" trimmed)
 *   - >= $1K → "$NK"   (rounded to nearest thousand)
 *   - else   → "$N"
 */
function formatUsdCompact(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return '';
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    const rounded = Math.round(millions * 10) / 10;
    const str = Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1);
    return `$${str}M`;
  }
  if (amount >= 1_000) {
    const thousands = Math.round(amount / 1_000);
    return `$${thousands}K`;
  }
  return `$${Math.round(amount)}`;
}

/**
 * Prettify a `funding_amount_range` field. The wire format is intentionally
 * loose text — most entries are "min-max" with bare integers
 * (e.g. "5000-50000") but some are narrative or approximate. Strategy:
 *
 *   - "5000-50000"  → "$5K–$50K"
 *   - "1000000"     → "$1M" (single value)
 *   - "up to 25000" → "up to 25000" (raw — no clean parse)
 *
 * The fallback for anything that doesn't parse is the raw input,
 * trimmed. Better to show what the curator wrote than to swallow it.
 */
function formatFundingRange(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';

  // Strict "min-max" with bare integers.
  const rangeMatch = /^\s*(\d[\d,]*)\s*[-–—]\s*(\d[\d,]*)\s*$/.exec(s);
  if (rangeMatch) {
    const min = Number(rangeMatch[1].replace(/,/g, ''));
    const max = Number(rangeMatch[2].replace(/,/g, ''));
    if (Number.isFinite(min) && Number.isFinite(max)) {
      return `${formatUsdCompact(min)}–${formatUsdCompact(max)}`;
    }
  }

  // Single bare integer.
  const singleMatch = /^\s*(\d[\d,]*)\s*$/.exec(s);
  if (singleMatch) {
    const n = Number(singleMatch[1].replace(/,/g, ''));
    if (Number.isFinite(n)) return formatUsdCompact(n);
  }

  // Anything else — narrative, approximate, etc. — render verbatim.
  return s;
}

// ───────────────────────────────────────────────────────────────────

export class HackathonResourceCard extends LitElement {
  static properties = {
    resource: { type: Object },
  };

  declare resource: Resource | null;

  constructor() {
    super();
    this.resource = null;
  }

  static styles = css`
    :host {
      /* ── Theming surface — every visual decision is a CSS var ─── */

      /* Card chrome */
      --hackathon-resource-card-bg:                var(--bg-elevated, #2f3d5a);
      --hackathon-resource-card-border-color:      var(--border, #374355);
      --hackathon-resource-card-border:            1px solid var(--hackathon-resource-card-border-color);
      --hackathon-resource-card-radius:            14px;
      --hackathon-resource-card-padding:           24px;
      --hackathon-resource-card-gap:               14px;
      --hackathon-resource-card-hover-shadow:      0 12px 32px -16px rgba(17, 223, 129, 0.35);
      --hackathon-resource-card-focus-ring:        0 0 0 3px rgba(17, 223, 129, 0.4);
      --hackathon-resource-card-transition:        border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease;

      /* Typography */
      --hackathon-resource-card-font-family:       system-ui, -apple-system, sans-serif;
      --hackathon-resource-card-text:              var(--text, #ffffff);
      --hackathon-resource-card-text-muted:        var(--text-muted, #a8b2d1);
      --hackathon-resource-card-brand:             var(--brand-green, #11df81);
      --hackathon-resource-card-accent-amber:      var(--accent-amber, #e5a11a);

      --hackathon-resource-card-title-size:        1.1rem;
      --hackathon-resource-card-title-weight:      700;
      --hackathon-resource-card-title-line:        1.25;

      --hackathon-resource-card-desc-size:         0.92rem;
      --hackathon-resource-card-desc-line:         1.5;
      --hackathon-resource-card-desc-clamp:        2;

      /* Pill base */
      --hackathon-resource-card-pill-bg:           var(--bg, #0d192d);
      --hackathon-resource-card-pill-border-color: var(--border, #374355);
      --hackathon-resource-card-pill-border:       1px solid var(--hackathon-resource-card-pill-border-color);
      --hackathon-resource-card-pill-color:        var(--text, #ffffff);
      --hackathon-resource-card-pill-radius:       9999px;
      --hackathon-resource-card-pill-padding:      4px 12px;
      --hackathon-resource-card-pill-size:         0.78rem;
      --hackathon-resource-card-pill-gap:          6px;

      /* Pill variants */
      --hackathon-resource-card-primary-pill-bg:     rgba(17, 223, 129, 0.12);
      --hackathon-resource-card-primary-pill-border: 1px solid rgba(17, 223, 129, 0.35);
      --hackathon-resource-card-primary-pill-color:  var(--brand-green, #11df81);

      --hackathon-resource-card-free-pill-bg:        rgba(17, 223, 129, 0.10);
      --hackathon-resource-card-free-pill-border:    1px solid rgba(17, 223, 129, 0.45);
      --hackathon-resource-card-free-pill-color:     var(--brand-green, #11df81);

      --hackathon-resource-card-funding-pill-bg:     rgba(229, 161, 26, 0.10);
      --hackathon-resource-card-funding-pill-border: 1px solid rgba(229, 161, 26, 0.40);
      --hackathon-resource-card-funding-pill-color:  var(--accent-amber, #e5a11a);

      /* Default block layout — host grids size cards via height: 100%
         on the cell child, but the card always lays out as a column. */
      display: block;
      height: 100%;
      color: var(--hackathon-resource-card-text);
      font-family: var(--hackathon-resource-card-font-family);
    }

    /* Empty resource — render nothing visible. Safe to drop in
       unconditionally while data is loading. */
    :host(.is-empty) {
      display: none;
    }

    .card {
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      background: var(--hackathon-resource-card-bg);
      border: var(--hackathon-resource-card-border);
      border-radius: var(--hackathon-resource-card-radius);
      padding: var(--hackathon-resource-card-padding);
      display: flex;
      flex-direction: column;
      gap: var(--hackathon-resource-card-gap);
      cursor: pointer;
      text-align: left;
      color: inherit;
      font: inherit;
      transition: var(--hackathon-resource-card-transition);
    }

    .card:hover,
    .card:focus-visible {
      transform: translateY(-2px);
      border-color: var(--hackathon-resource-card-brand);
      box-shadow: var(--hackathon-resource-card-hover-shadow);
      outline: none;
    }

    .card:focus-visible {
      box-shadow:
        var(--hackathon-resource-card-hover-shadow),
        var(--hackathon-resource-card-focus-ring);
    }

    .title {
      margin: 0;
      font-size: var(--hackathon-resource-card-title-size);
      font-weight: var(--hackathon-resource-card-title-weight);
      line-height: var(--hackathon-resource-card-title-line);
      color: var(--hackathon-resource-card-text);
    }

    .desc {
      margin: 0;
      color: var(--hackathon-resource-card-text-muted);
      font-size: var(--hackathon-resource-card-desc-size);
      line-height: var(--hackathon-resource-card-desc-line);
      display: -webkit-box;
      -webkit-line-clamp: var(--hackathon-resource-card-desc-clamp);
      line-clamp: var(--hackathon-resource-card-desc-clamp);
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .pills {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      gap: var(--hackathon-resource-card-pill-gap);
    }

    /* Pin the trailing pill row to the bottom so equal-height cards
       align cleanly across a grid. */
    .pills--meta {
      margin-top: auto;
    }

    .pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      max-width: 100%;
      background: var(--hackathon-resource-card-pill-bg);
      border: var(--hackathon-resource-card-pill-border);
      border-radius: var(--hackathon-resource-card-pill-radius);
      padding: var(--hackathon-resource-card-pill-padding);
      font-size: var(--hackathon-resource-card-pill-size);
      font-weight: 600;
      color: var(--hackathon-resource-card-pill-color);
      line-height: 1.2;
      /* Allow long pill text (e.g. verbose fee_summary) to wrap inside
         the pill rather than blowing out the card width and overflowing
         the parent grid. Combined with min-width: 0 on the grid cell
         this keeps the grid honoring its column count at every viewport
         width. */
      white-space: normal;
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    .pill--primary {
      background: var(--hackathon-resource-card-primary-pill-bg);
      border: var(--hackathon-resource-card-primary-pill-border);
      color: var(--hackathon-resource-card-primary-pill-color);
    }

    .pill--free {
      background: var(--hackathon-resource-card-free-pill-bg);
      border: var(--hackathon-resource-card-free-pill-border);
      color: var(--hackathon-resource-card-free-pill-color);
    }

    .pill--funding {
      background: var(--hackathon-resource-card-funding-pill-bg);
      border: var(--hackathon-resource-card-funding-pill-border);
      color: var(--hackathon-resource-card-funding-pill-color);
    }
  `;

  // ── Sub-renders ──────────────────────────────────────────────────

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
    const filtered = stages.filter((s) => s && s !== 'any');
    if (filtered.length === 0) return nothing;

    const MAX = 3;
    const head = filtered.slice(0, MAX);
    const overflow = filtered.length - head.length;

    return html`
      ${head.map(
        (s) => html`<li class="pill">${labelFor(STAGE_LABEL, s)}</li>`
      )}
      ${overflow > 0
        ? html`<li class="pill" aria-label="${overflow} more stages">+${overflow}</li>`
        : nothing}
    `;
  }

  private _renderGeographyChip(r: Resource) {
    const regions = Array.isArray(r.regions_served) ? r.regions_served : [];
    if (regions.length > 0) {
      const head = regions[0];
      const more = regions.length > 1 ? ` +${regions.length - 1}` : '';
      return html`<li class="pill">${labelFor(REGION_LABEL, head)}${more}</li>`;
    }
    if (r.geographic_scope) {
      return html`<li class="pill">${labelFor(SCOPE_LABEL, r.geographic_scope)}</li>`;
    }
    return nothing;
  }

  private _renderFreeFeeChip(r: Resource) {
    if (r.is_free === true) {
      return html`<li class="pill pill--free">✓ Free</li>`;
    }
    if (typeof r.fee_summary === 'string' && r.fee_summary.trim() !== '') {
      // Long fee summaries (e.g. "Free to follow on LinkedIn; Acceler8
      // Wasatch Week event tickets via Eventbrite") are common in the
      // wire data. Truncate to a digestible preview at the card layer
      // so the trailing pill row stays scannable; the full text lives
      // on the detail page.
      const fee = r.fee_summary.trim();
      const MAX = 48;
      const text = fee.length > MAX ? `${fee.slice(0, MAX - 1)}…` : fee;
      return html`<li class="pill" title=${fee}>${text}</li>`;
    }
    return nothing;
  }

  private _renderFundingChip(r: Resource) {
    const raw = (r.funding_amount_range || '').trim();
    if (!raw) return nothing;
    const label = formatFundingRange(raw);
    if (!label) return nothing;
    return html`<li class="pill pill--funding">${label}</li>`;
  }

  private _renderApplicationTypeChip(r: Resource) {
    const t = (r.application_type || '').trim();
    if (!t) return nothing;
    return html`<li class="pill">${labelFor(APPLICATION_TYPE_LABEL, t)}</li>`;
  }

  // ── Activation ───────────────────────────────────────────────────

  private _onCardActivate = (e: Event) => {
    if (e instanceof KeyboardEvent) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
    }
    const r = this.resource;
    if (!r || !r.id || !r.slug) return;

    this.dispatchEvent(
      new CustomEvent('resource-select', {
        detail: { slug: r.slug, id: r.id },
        bubbles: true,
        composed: true,
      })
    );
  };

  // ── Render ───────────────────────────────────────────────────────

  render() {
    const r = this.resource;
    if (!r || typeof r !== 'object') return nothing;

    const title = r.title || '';
    const ariaLabel = title || 'Resource';

    return html`
      <article
        class="card"
        role="button"
        tabindex="0"
        aria-label=${ariaLabel}
        @click=${this._onCardActivate}
        @keydown=${this._onCardActivate}
      >
        ${title
          ? html`<h3 class="title">${title}</h3>`
          : nothing}
        ${r.short_description
          ? html`<p class="desc">${r.short_description}</p>`
          : nothing}

        <ul class="pills" aria-label="Service & stage">
          ${this._renderPrimaryService(r)}
          ${this._renderStageChips(r)}
        </ul>

        <ul class="pills pills--meta" aria-label="Geography, cost, funding & application type">
          ${this._renderGeographyChip(r)}
          ${this._renderFreeFeeChip(r)}
          ${this._renderFundingChip(r)}
          ${this._renderApplicationTypeChip(r)}
        </ul>
      </article>
    `;
  }
}

customElements.define('hackathon-resource-card', HackathonResourceCard);
