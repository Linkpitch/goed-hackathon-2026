import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api from 'hackathon--api--api';

// Side-effect import — registers <hackathon-startup-card> when this
// component's bundle is loaded individually. When loaded via the
// /hackathon/directory.js swarm bundle, the registration is already
// included via the components dependency declaration.
import 'hackathon--ui-shared--hackathon-startup-card';

/**
 * <startup-card-row>
 *
 * Horizontal-scrolling row of <hackathon-startup-card> instances
 * for the Directory homepage. Fetches via list-startups, passes the
 * `variant` prop through to each card, hides itself when the result
 * count is below `minCount`.
 *
 * Behavior:
 *   - Fetches on mount and whenever `filter`, `sort`, or `variant`
 *     changes (filter / sort by reference, variant by value).
 *   - During the FIRST fetch, the row renders nothing (no skeleton
 *     state) so the host doesn't see an "appear-then-vanish" pop
 *     when the result count comes in below minCount.
 *   - After data arrives, if `_startups.length < minCount`, the row
 *     renders nothing.
 *   - Listens to `startup-select` and self-navigates to
 *     `/directory/companies/{slug}`. Self-contained — the host
 *     doesn't have to wire anything up.
 *   - Desktop: arrow buttons scroll left/right by ~one card width.
 *   - Mobile: arrows hidden; momentum / scroll-snap.
 */

interface ListStartupsFilter {
  q?: string;
  sector?: string[];
  stage?: string[];
  employees?: string[];
  is_hiring?: boolean;
  funding_min_usd?: number;
  funding_max_usd?: number;
  has_funding?: boolean;
  verification_status?: string[];
  company_status?: string[];
  program_id?: string;
  city?: string;
  min_funding_year?: number;
  max_funding_year?: number;
  has_photo?: boolean;
  claimed_only?: boolean;
  limit?: number;
  offset?: number;
}

type SortValue =
  | 'name_asc'
  | 'funding_year_desc'
  | 'funding_total_desc'
  | 'acquired_recency'
  | '';

type CardVariant = 'funding' | 'hiring' | 'outcome' | 'default';

const FETCH_LIMIT = 12;

export class StartupCardRow extends LitElement {
  static properties = {
    filter:     { type: Object },
    sort:       { type: String },
    variant:    { type: String },
    title:      { type: String },
    seeAllHref: { type: String, attribute: 'see-all-href' },
    minCount:   { type: Number, attribute: 'min-count' },
    _startups:  { state: true },
    _loading:   { type: Boolean, state: true },
    _hasFetched: { type: Boolean, state: true },
    _canScrollLeft:  { type: Boolean, state: true },
    _canScrollRight: { type: Boolean, state: true },
  };

  declare filter: ListStartupsFilter;
  declare sort: SortValue;
  declare variant: CardVariant;
  declare title: string;
  declare seeAllHref: string;
  declare minCount: number;
  declare _startups: any[];
  declare _loading: boolean;
  declare _hasFetched: boolean;
  declare _canScrollLeft: boolean;
  declare _canScrollRight: boolean;

  private _fetchSeq = 0;
  private _scrollEl: HTMLElement | null = null;

  constructor() {
    super();
    this.filter = {};
    this.sort = '';
    this.variant = 'default';
    this.title = '';
    this.seeAllHref = '';
    this.minCount = 4;
    this._startups = [];
    this._loading = false;
    this._hasFetched = false;
    this._canScrollLeft = false;
    this._canScrollRight = false;
  }

  static styles = css`
    :host {
      --startup-card-row-text: var(--text, #ffffff);
      --startup-card-row-text-muted: var(--text-muted, #a8b2d1);
      --startup-card-row-brand: var(--brand-green, #11df81);
      --startup-card-row-border: var(--border, #374355);
      --startup-card-row-bg-elevated: var(--bg-elevated, #2f3d5a);

      --startup-card-row-title-size: 1.4rem;
      --startup-card-row-title-weight: 700;
      --startup-card-row-title-tracking: 0.08em;
      --startup-card-row-title-color: var(--text, #ffffff);

      --startup-card-row-see-all-color: var(--brand-green, #11df81);
      --startup-card-row-see-all-size: 0.85rem;
      --startup-card-row-see-all-tracking: 0.08em;

      --startup-card-row-card-width: 320px;
      --startup-card-row-gap: 16px;
      --startup-card-row-header-gap: 12px;
      --startup-card-row-header-margin-bottom: 16px;

      --startup-card-row-arrow-size: 40px;
      --startup-card-row-arrow-bg: var(--bg-elevated, #2f3d5a);
      --startup-card-row-arrow-border: 1px solid var(--border, #374355);
      --startup-card-row-arrow-color: var(--text, #ffffff);
      --startup-card-row-arrow-hover-color: var(--brand-green, #11df81);
      --startup-card-row-arrow-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);

      display: block;
      color: var(--startup-card-row-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
    }

    .header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--startup-card-row-header-gap);
      margin: 0 0 var(--startup-card-row-header-margin-bottom);
    }

    .title {
      margin: 0;
      font-size: var(--startup-card-row-title-size);
      font-weight: var(--startup-card-row-title-weight);
      letter-spacing: var(--startup-card-row-title-tracking);
      text-transform: uppercase;
      color: var(--startup-card-row-title-color);
    }

    .see-all {
      font-size: var(--startup-card-row-see-all-size);
      font-weight: 700;
      letter-spacing: var(--startup-card-row-see-all-tracking);
      text-transform: uppercase;
      color: var(--startup-card-row-see-all-color);
      text-decoration: none;
      white-space: nowrap;
    }

    .see-all:hover {
      text-decoration: underline;
    }

    .row-wrap {
      position: relative;
    }

    .row {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: var(--startup-card-row-card-width);
      gap: var(--startup-card-row-gap);
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      scroll-padding-left: 4px;
      -webkit-overflow-scrolling: touch;
      padding: 4px 4px 8px;
      scrollbar-width: thin;
    }

    .row::-webkit-scrollbar {
      height: 8px;
    }
    .row::-webkit-scrollbar-thumb {
      background: var(--startup-card-row-border);
      border-radius: 4px;
    }

    .card-cell {
      scroll-snap-align: start;
      min-width: 0;
    }

    .card-cell hackathon-startup-card {
      width: 100%;
      height: 100%;
    }

    .arrow {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      width: var(--startup-card-row-arrow-size);
      height: var(--startup-card-row-arrow-size);
      border-radius: 9999px;
      background: var(--startup-card-row-arrow-bg);
      border: var(--startup-card-row-arrow-border);
      color: var(--startup-card-row-arrow-color);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: var(--startup-card-row-arrow-shadow);
      transition: color 160ms ease, transform 160ms ease;
      z-index: 2;
      padding: 0;
    }

    .arrow:hover {
      color: var(--startup-card-row-arrow-hover-color);
      transform: translateY(-50%) scale(1.05);
    }

    .arrow:focus-visible {
      outline: 2px solid var(--startup-card-row-brand);
      outline-offset: 2px;
    }

    .arrow[disabled] {
      opacity: 0;
      pointer-events: none;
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
        --startup-card-row-card-width: 280px;
      }
      .arrow { display: none; }
    }

    @media (hover: none) {
      .arrow { display: none; }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    this._fetch();
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('filter') || changed.has('sort')) {
      this._fetch();
    }
    if (changed.has('_startups')) {
      // Recompute scroll affordances after the row renders.
      Promise.resolve().then(() => this._updateScrollState());
    }
  }

  private async _fetch(): Promise<void> {
    const seq = ++this._fetchSeq;
    this._loading = true;
    try {
      const input: ListStartupsFilter = { ...(this.filter || {}) };
      if (this.sort) (input as any).sort = this.sort;
      if (input.limit == null) input.limit = FETCH_LIMIT;

      const res = await api.startups.list(input as any);
      if (seq !== this._fetchSeq) return;
      this._startups = Array.isArray(res?.startups) ? res.startups : [];
    } catch (err) {
      if (seq !== this._fetchSeq) return;
      console.warn('[startup-card-row] fetch failed:', err);
      this._startups = [];
    } finally {
      if (seq === this._fetchSeq) {
        this._loading = false;
        this._hasFetched = true;
      }
    }
  }

  // ── Navigation ───────────────────────────────────────────────────

  private _onStartupSelect = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (!detail || typeof detail.slug !== 'string') return;
    if (typeof window !== 'undefined') {
      window.location.href = `/directory/companies/${detail.slug}`;
    }
  };

  // ── Scroll affordances ───────────────────────────────────────────

  private _onRowScroll = () => {
    this._updateScrollState();
  };

  private _updateScrollState(): void {
    const el = this.renderRoot.querySelector('.row') as HTMLElement | null;
    this._scrollEl = el;
    if (!el) {
      this._canScrollLeft = false;
      this._canScrollRight = false;
      return;
    }
    const max = el.scrollWidth - el.clientWidth;
    this._canScrollLeft = el.scrollLeft > 4;
    this._canScrollRight = el.scrollLeft < max - 4;
  }

  private _scrollBy(direction: 1 | -1) {
    const el = this._scrollEl
      || (this.renderRoot.querySelector('.row') as HTMLElement | null);
    if (!el) return;
    const cardWidth = el.firstElementChild instanceof HTMLElement
      ? el.firstElementChild.offsetWidth
      : 320;
    const gap = 16;
    el.scrollBy({ left: direction * (cardWidth + gap), behavior: 'smooth' });
  }

  // ── Render ───────────────────────────────────────────────────────

  render() {
    // Hide entirely on first fetch and whenever count is short.
    if (!this._hasFetched) return nothing;
    if (this._startups.length < this.minCount) return nothing;

    const showSeeAll = !!this.seeAllHref;

    return html`
      ${this.title || showSeeAll
        ? html`
            <div class="header">
              ${this.title
                ? html`<h2 class="title">${this.title}</h2>`
                : html`<span></span>`}
              ${showSeeAll
                ? html`
                    <a class="see-all" href=${this.seeAllHref}>
                      See all →
                    </a>
                  `
                : nothing}
            </div>
          `
        : nothing}

      <div
        class="row-wrap"
        @startup-select=${this._onStartupSelect}
      >
        <button
          type="button"
          class="arrow arrow--left"
          aria-label="Scroll left"
          ?disabled=${!this._canScrollLeft}
          @click=${() => this._scrollBy(-1)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <polyline points="15 6 9 12 15 18"></polyline>
          </svg>
        </button>

        <div
          class="row"
          role="list"
          @scroll=${this._onRowScroll}
        >
          ${this._startups.map((s) => html`
            <div class="card-cell" role="listitem">
              <hackathon-startup-card
                variant=${this.variant}
                .startup=${s}
              ></hackathon-startup-card>
            </div>
          `)}
        </div>

        <button
          type="button"
          class="arrow arrow--right"
          aria-label="Scroll right"
          ?disabled=${!this._canScrollRight}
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

customElements.define('startup-card-row', StartupCardRow);
