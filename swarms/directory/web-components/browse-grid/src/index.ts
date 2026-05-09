import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api from 'hackathon--api--api';

// Side-effect imports — these custom elements are referenced in the
// template (<hackathon-startup-card>, <hackathon-loading-state>, etc.).
// Importing them ensures they're registered when bundled standalone.
import 'hackathon--ui-shared--hackathon-startup-card';
import 'hackathon--ui-shared--hackathon-loading-state';
import 'hackathon--ui-shared--hackathon-empty-state';
import 'hackathon--ui-shared--hackathon-error-state';

/**
 * <browse-grid>
 *
 * Diligence-tool grid for the /directory/browse page. Self-fetches
 * via api.startups.list using the supplied `filter` and `sort`.
 *
 *   - Card density → CSS grid of <hackathon-startup-card variant="default">.
 *   - Row density  → vertical list of denser horizontal rows rendered
 *                    inline (logo + name + chips + city + signals).
 *
 * Pagination: "Show more" button at the bottom (offset-based, append).
 * When `filter` / `sort` / `pageSize` change, the list resets to offset 0.
 *
 * Lifecycle states:
 *   - Loading  → <hackathon-loading-state variant="skeleton">
 *   - Error    → <hackathon-error-state retryable> (listens for retry-click)
 *   - Empty    → <hackathon-empty-state> with a "Clear filters" CTA that
 *                emits `clear-filters`
 *   - Loaded   → grid or row list + "Show more" footer
 */

interface Startup {
  id?: string;
  slug?: string;
  name?: string;
  description?: string | null;
  logo_url?: string | null;
  photo_gallery?: string[] | null;
  city?: string | null;
  sector?: string | null;
  stage?: string | null;
  is_hiring?: boolean | null;
  open_positions_count?: number | null;
  funding_total_usd?: number | null;
  funding_last_round_series?: string | null;
  funding_last_round_year?: number | null;
  company_status?: string | null;
  status_note?: string | null;
  verification_status?: string | null;
  [key: string]: unknown;
}

type Density = 'card' | 'row';

const SECTOR_LABELS: Record<string, string> = {
  'b2b-software':  'B2B Software',
  'bio-medtech':   'Bio-Medtech',
  'consumer':      'Consumer',
  'energy':        'Energy',
  'fintech':       'Fintech',
  'marketplaces':  'Marketplaces',
  'security':      'Security',
};

const STAGE_LABELS: Record<string, string> = {
  'bootstrapped':   'Bootstrapped',
  'pre-seed':       'Pre-seed',
  'seed':           'Seed',
  'series-a':       'Series A',
  'series-b':       'Series B',
  'series-c':       'Series C',
  'series-d-plus':  'Series D+',
};

function formatUsd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '';
  if (amount >= 1_000_000) {
    const m = amount / 1_000_000;
    const rounded = Math.round(m * 10) / 10;
    return `$${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}M`;
  }
  if (amount >= 1_000) return `$${Math.round(amount / 1_000)}K`;
  return `$${Math.round(amount)}`;
}

export class BrowseGrid extends LitElement {
  static properties = {
    filter:        { type: Object },
    sort:          { type: String },
    density:       { type: String, reflect: true },
    pageSize:      { type: Number, attribute: 'page-size' },

    _startups:     { type: Array, state: true },
    _total:        { type: Number, state: true },
    _offset:       { type: Number, state: true },
    _loading:      { type: Boolean, state: true },
    _loadingMore:  { type: Boolean, state: true },
    _error:        { type: String, state: true },
    _lastFetchKey: { type: String, state: true },
    _failedLogos:  { type: Object, state: true },
  };

  declare filter:    Record<string, unknown>;
  declare sort:      string;
  declare density:   Density;
  declare pageSize:  number;

  declare _startups:     Startup[];
  declare _total:        number;
  declare _offset:       number;
  declare _loading:      boolean;
  declare _loadingMore:  boolean;
  declare _error:        string;
  declare _lastFetchKey: string;
  declare _failedLogos:  Record<string, true>;

  // Bumped per fetch — request results that arrive out of order are dropped.
  private _fetchSeq = 0;

  constructor() {
    super();
    this.filter   = {};
    this.sort     = 'name_asc';
    this.density  = 'card';
    this.pageSize = 24;

    this._startups     = [];
    this._total        = 0;
    this._offset       = 0;
    this._loading      = false;
    this._loadingMore  = false;
    this._error        = '';
    this._lastFetchKey = '';
    this._failedLogos  = {};
  }

  private _onRowLogoError = (e: Event): void => {
    const img = e.target as HTMLImageElement;
    const slug = img?.dataset?.slug;
    if (!slug) return;
    if (this._failedLogos[slug]) return;
    this._failedLogos = { ...this._failedLogos, [slug]: true };
  };

  static styles = css`
    :host {
      --browse-grid-gap:                  20px;
      --browse-grid-card-min-width:       300px;
      --browse-grid-section-gap:          20px;

      --browse-grid-row-bg:               var(--bg-elevated, #2f3d5a);
      --browse-grid-row-border:           1px solid var(--border, #374355);
      --browse-grid-row-radius:           10px;
      --browse-grid-row-padding:          14px 16px;
      --browse-grid-row-gap:              16px;
      --browse-grid-row-hover-border:     var(--brand-green, #11df81);

      --browse-grid-row-logo-size:        40px;
      --browse-grid-row-logo-radius:      6px;
      --browse-grid-row-logo-bg:          var(--bg, #0d192d);
      --browse-grid-row-logo-border:      1px solid var(--border, #374355);

      --browse-grid-row-name-color:       var(--text, #ffffff);
      --browse-grid-row-name-size:        1rem;
      --browse-grid-row-name-weight:      700;

      --browse-grid-row-chip-bg:          var(--bg, #0d192d);
      --browse-grid-row-chip-border:      1px solid var(--border, #374355);
      --browse-grid-row-chip-radius:      9999px;
      --browse-grid-row-chip-padding:     2px 8px;
      --browse-grid-row-chip-size:        0.65rem;
      --browse-grid-row-chip-weight:      700;
      --browse-grid-row-chip-tracking:    0.08em;
      --browse-grid-row-chip-sector-color: var(--brand-green, #11df81);
      --browse-grid-row-chip-stage-color:  var(--text-muted, #a8b2d1);

      --browse-grid-row-meta-color:       var(--text-muted, #a8b2d1);
      --browse-grid-row-meta-size:        0.85rem;

      --browse-grid-row-acquired-color:   var(--accent-amber, #E5A11A);
      --browse-grid-row-hiring-color:     var(--brand-green, #11df81);

      --browse-grid-count-color:          var(--text-muted, #a8b2d1);
      --browse-grid-count-size:           0.85rem;

      --browse-grid-show-more-color:      var(--brand-green, #11df81);
      --browse-grid-show-more-bg-hover:   rgba(17, 223, 129, 0.12);
      --browse-grid-show-more-border:     2px solid var(--brand-green, #11df81);
      --browse-grid-show-more-padding:    10px 28px;
      --browse-grid-show-more-radius:     9999px;

      display: block;
      width: 100%;
      color: var(--text, #ffffff);
      font-family: inherit;
    }

    .root {
      display: flex;
      flex-direction: column;
      gap: var(--browse-grid-section-gap);
    }

    .count {
      color: var(--browse-grid-count-color);
      font-size: var(--browse-grid-count-size);
      margin: 0;
    }

    /* Card density */
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(var(--browse-grid-card-min-width), 1fr));
      gap: var(--browse-grid-gap);
    }

    /* Each card stretches to share the row height so the meta-row sits
       neatly at the same baseline regardless of description length. */
    .grid hackathon-startup-card {
      display: flex;
    }

    /* Row density */
    .rows {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .row {
      display: flex;
      align-items: center;
      gap: var(--browse-grid-row-gap);
      background: var(--browse-grid-row-bg);
      border: var(--browse-grid-row-border);
      border-radius: var(--browse-grid-row-radius);
      padding: var(--browse-grid-row-padding);
      cursor: pointer;
      transition: border-color 0.15s ease, transform 0.15s ease;
    }

    .row:focus-visible {
      outline: 2px solid var(--browse-grid-row-hover-border);
      outline-offset: 2px;
    }

    @media (hover: hover) {
      .row:hover {
        border-color: var(--browse-grid-row-hover-border);
        transform: translateY(-1px);
      }
    }

    .row-logo {
      flex: 0 0 auto;
      width: var(--browse-grid-row-logo-size);
      height: var(--browse-grid-row-logo-size);
      background: var(--browse-grid-row-logo-bg);
      border: var(--browse-grid-row-logo-border);
      border-radius: var(--browse-grid-row-logo-radius);
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .row-logo img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    .row-monogram {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #ffffff;
      background: var(--bg, #0d192d);
      font-weight: 700;
      font-size: 0.95rem;
    }

    .row-monogram[data-sector="b2b-software"]  { background: #1c5fd9; }
    .row-monogram[data-sector="bio-medtech"]   { background: #11A36A; }
    .row-monogram[data-sector="consumer"]      { background: #E5A11A; }
    .row-monogram[data-sector="energy"]        { background: #E0581A; }
    .row-monogram[data-sector="fintech"]       { background: #0FB5B5; }
    .row-monogram[data-sector="marketplaces"]  { background: #8C5BD9; }
    .row-monogram[data-sector="security"]      { background: #C0394A; }

    .row-body {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .row-name {
      color: var(--browse-grid-row-name-color);
      font-size: var(--browse-grid-row-name-size);
      font-weight: var(--browse-grid-row-name-weight);
      line-height: 1.2;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .row-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      color: var(--browse-grid-row-meta-color);
      font-size: var(--browse-grid-row-meta-size);
    }

    .row-chip {
      display: inline-flex;
      align-items: center;
      background: var(--browse-grid-row-chip-bg);
      border: var(--browse-grid-row-chip-border);
      border-radius: var(--browse-grid-row-chip-radius);
      padding: var(--browse-grid-row-chip-padding);
      font-size: var(--browse-grid-row-chip-size);
      font-weight: var(--browse-grid-row-chip-weight);
      letter-spacing: var(--browse-grid-row-chip-tracking);
      text-transform: uppercase;
      line-height: 1.2;
      white-space: nowrap;
    }

    .row-chip.sector { color: var(--browse-grid-row-chip-sector-color); }
    .row-chip.stage  { color: var(--browse-grid-row-chip-stage-color); }

    .row-funding,
    .row-hiring {
      color: var(--browse-grid-row-meta-color);
    }

    .row-hiring {
      color: var(--browse-grid-row-hiring-color);
      font-weight: 600;
    }

    .row-acquired {
      color: var(--browse-grid-row-acquired-color);
      border: 1px solid var(--browse-grid-row-acquired-color);
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 0.65rem;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      font-weight: 700;
    }

    /* Show more footer */
    .footer {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }

    .show-more {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: transparent;
      color: var(--browse-grid-show-more-color);
      border: var(--browse-grid-show-more-border);
      border-radius: var(--browse-grid-show-more-radius);
      padding: var(--browse-grid-show-more-padding);
      font: inherit;
      font-size: 0.875rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      cursor: pointer;
      text-transform: uppercase;
      transition: background 0.15s ease;
    }

    .show-more:hover,
    .show-more:focus-visible {
      background: var(--browse-grid-show-more-bg-hover);
      outline: none;
    }

    .show-more:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .clear-cta {
      background: transparent;
      color: var(--brand-green, #11df81);
      border: 2px solid var(--brand-green, #11df81);
      border-radius: 9999px;
      padding: 8px 24px;
      font: inherit;
      font-size: 0.85rem;
      font-weight: 700;
      cursor: pointer;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .clear-cta:hover {
      background: rgba(17, 223, 129, 0.12);
    }
  `;

  // ----------------------------------------------------------
  // Lifecycle
  // ----------------------------------------------------------

  connectedCallback(): void {
    super.connectedCallback();
    this._fetchInitial();
  }

  updated(changedProps: Map<string, unknown>): void {
    if (
      changedProps.has('filter') ||
      changedProps.has('sort') ||
      changedProps.has('pageSize')
    ) {
      this._fetchInitial();
    }
  }

  // ----------------------------------------------------------
  // Fetch
  // ----------------------------------------------------------

  private _fetchKey(): string {
    // Stable key for the current filter+sort+pageSize. Used to detect
    // whether an updated() call needs to refetch (the parent might pass
    // a structurally-equivalent object that's just a new reference).
    return JSON.stringify({ f: this.filter ?? {}, s: this.sort, p: this.pageSize });
  }

  private async _fetchInitial(): Promise<void> {
    const key = this._fetchKey();
    if (key === this._lastFetchKey && this._startups.length > 0 && !this._error) {
      // No-op: same query, already populated.
      return;
    }
    this._lastFetchKey = key;
    this._offset = 0;
    this._startups = [];
    this._total = 0;
    this._error = '';
    this._loading = true;
    this._loadingMore = false;

    const seq = ++this._fetchSeq;
    try {
      const res = await api.startups.list({
        ...(this.filter ?? {}),
        sort: this.sort as never,
        limit: this.pageSize,
        offset: 0,
      } as never);
      if (seq !== this._fetchSeq) return; // stale response — drop
      this._startups = Array.isArray(res?.startups) ? res.startups : [];
      this._total = typeof res?.total === 'number' ? res.total : this._startups.length;
      this._offset = this._startups.length;
      this._error = '';
      this._emitLoaded();
    } catch (err) {
      if (seq !== this._fetchSeq) return;
      this._error = (err as Error)?.message ?? 'Failed to load startups';
    } finally {
      if (seq === this._fetchSeq) {
        this._loading = false;
      }
    }
  }

  private async _fetchMore(): Promise<void> {
    if (this._loading || this._loadingMore) return;
    if (this._offset >= this._total) return;
    this._loadingMore = true;

    const seq = ++this._fetchSeq;
    try {
      const res = await api.startups.list({
        ...(this.filter ?? {}),
        sort: this.sort as never,
        limit: this.pageSize,
        offset: this._offset,
      } as never);
      if (seq !== this._fetchSeq) return;
      const more = Array.isArray(res?.startups) ? res.startups : [];
      this._startups = [...this._startups, ...more];
      this._total = typeof res?.total === 'number' ? res.total : this._total;
      this._offset = this._startups.length;
      this._emitLoaded();
    } catch (err) {
      if (seq !== this._fetchSeq) return;
      this._error = (err as Error)?.message ?? 'Failed to load more startups';
    } finally {
      if (seq === this._fetchSeq) {
        this._loadingMore = false;
      }
    }
  }

  private _emitLoaded(): void {
    this.dispatchEvent(new CustomEvent('loaded', {
      detail: { count: this._startups.length, total: this._total },
      bubbles: true,
      composed: true,
    }));
  }

  private _emitClearFilters(): void {
    this.dispatchEvent(new CustomEvent('clear-filters', {
      detail: {},
      bubbles: true,
      composed: true,
    }));
  }

  private _onRetry = (): void => {
    this._error = '';
    this._fetchInitial();
  };

  private _onShowMore = (): void => {
    this._fetchMore();
  };

  // ----------------------------------------------------------
  // Row variant rendering
  // ----------------------------------------------------------

  private _onRowClick = (e: Event): void => {
    const target = e.currentTarget as HTMLElement;
    const slug = target.dataset.slug;
    if (!slug) return;
    e.preventDefault();
    this.dispatchEvent(new CustomEvent('startup-select', {
      detail: { slug },
      bubbles: true,
      composed: true,
    }));
  };

  private _onRowKeydown = (e: KeyboardEvent): void => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    const target = e.currentTarget as HTMLElement;
    const slug = target.dataset.slug;
    if (!slug) return;
    e.preventDefault();
    this.dispatchEvent(new CustomEvent('startup-select', {
      detail: { slug },
      bubbles: true,
      composed: true,
    }));
  };

  private _monogramChar(name: string | null | undefined): string {
    if (!name) return '?';
    const trimmed = name.trim();
    if (!trimmed) return '?';
    const first = trimmed.charAt(0).toUpperCase();
    return /[A-Z0-9]/.test(first) ? first : '?';
  }

  private _renderRow(s: Startup) {
    const slug = typeof s.slug === 'string' ? s.slug : '';
    const name = typeof s.name === 'string' ? s.name : '';
    if (!slug || !name) return nothing;

    const sectorLabel = SECTOR_LABELS[s.sector ?? ''] ?? (s.sector ?? '');
    const stageLabel  = STAGE_LABELS[s.stage ?? ''] ?? (s.stage ?? '');
    const fundingParts: string[] = [];
    if (s.funding_last_round_series) fundingParts.push(String(s.funding_last_round_series));
    if (s.funding_last_round_year != null && Number.isFinite(s.funding_last_round_year)) {
      fundingParts.push(String(s.funding_last_round_year));
    }
    const totalLabel = formatUsd(s.funding_total_usd ?? null);
    if (totalLabel) fundingParts.push(totalLabel);
    const fundingLabel = fundingParts.join(' · ');

    const hiringCount = s.is_hiring && typeof s.open_positions_count === 'number' && s.open_positions_count > 0
      ? s.open_positions_count
      : null;
    const hiringLabel = s.is_hiring
      ? (hiringCount != null ? `${hiringCount} open ${hiringCount === 1 ? 'role' : 'roles'}` : 'Hiring')
      : '';

    const isAcquired = s.company_status === 'acquired';
    const rawLogoUrl = typeof s.logo_url === 'string' && s.logo_url ? s.logo_url : '';
    const logoFailed = Boolean(this._failedLogos[slug]);
    const logoUrl = logoFailed ? '' : rawLogoUrl;
    const sectorRaw = s.sector ?? '';

    return html`
      <li>
        <a
          class="row"
          role="link"
          tabindex="0"
          data-slug=${slug}
          aria-label=${`${name}${sectorLabel ? `, ${sectorLabel}` : ''}${s.city ? `, in ${s.city}` : ''}`}
          @click=${this._onRowClick}
          @keydown=${this._onRowKeydown}
        >
          <div class="row-logo">
            ${logoUrl
              ? html`<img src=${logoUrl} alt="" loading="lazy" data-slug=${slug} @error=${this._onRowLogoError} />`
              : html`<span class="row-monogram" data-sector=${sectorRaw || nothing} aria-hidden="true">${this._monogramChar(name)}</span>`}
          </div>
          <div class="row-body">
            <span class="row-name" title=${name}>${name}</span>
            <div class="row-meta">
              ${sectorLabel ? html`<span class="row-chip sector">${sectorLabel}</span>` : nothing}
              ${stageLabel  ? html`<span class="row-chip stage">${stageLabel}</span>`  : nothing}
              ${s.city      ? html`<span>${s.city}</span>` : nothing}
              ${fundingLabel ? html`<span class="row-funding">${fundingLabel}</span>` : nothing}
              ${hiringLabel  ? html`<span class="row-hiring">${hiringLabel}</span>` : nothing}
              ${isAcquired   ? html`<span class="row-acquired" aria-label="Acquired company">Acquired</span>` : nothing}
            </div>
          </div>
        </a>
      </li>
    `;
  }

  // ----------------------------------------------------------
  // Render
  // ----------------------------------------------------------

  render() {
    if (this._loading && this._startups.length === 0) {
      return html`
        <div class="root">
          <hackathon-loading-state variant="skeleton" lines="6"></hackathon-loading-state>
        </div>
      `;
    }

    if (this._error && this._startups.length === 0) {
      return html`
        <div class="root">
          <hackathon-error-state
            title="Couldn't load startups"
            message=${this._error}
            retryable
            @retry-click=${this._onRetry}
          ></hackathon-error-state>
        </div>
      `;
    }

    if (this._startups.length === 0) {
      return html`
        <div class="root">
          <hackathon-empty-state
            title="No matches"
            description="Try removing the most restrictive filter — for example, your city or funding range."
            icon="search"
          >
            <button
              class="clear-cta"
              slot="cta"
              type="button"
              @click=${this._emitClearFilters}
            >Clear filters</button>
          </hackathon-empty-state>
        </div>
      `;
    }

    const showMore = this._offset < this._total;
    const showInlineError = this._error && this._startups.length > 0;

    return html`
      <div class="root">
        ${this.density === 'row' ? html`
          <ol class="rows" role="list">
            ${this._startups.map((s) => this._renderRow(s))}
          </ol>
        ` : html`
          <div class="grid" role="list">
            ${this._startups.map((s) => html`
              <hackathon-startup-card
                role="listitem"
                variant="default"
                .startup=${s}
              ></hackathon-startup-card>
            `)}
          </div>
        `}

        ${showInlineError ? html`
          <hackathon-error-state
            title="Couldn't load more"
            message=${this._error}
            retryable
            @retry-click=${this._onRetry}
          ></hackathon-error-state>
        ` : nothing}

        ${showMore ? html`
          <div class="footer">
            <button
              class="show-more"
              type="button"
              ?disabled=${this._loadingMore}
              @click=${this._onShowMore}
            >${this._loadingMore ? 'Loading…' : 'Show more'}</button>
          </div>
        ` : nothing}
      </div>
    `;
  }
}

customElements.define('browse-grid', BrowseGrid);
