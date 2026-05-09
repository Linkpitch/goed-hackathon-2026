import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api from 'hackathon--api--api';

// Side-effect import — registers <hackathon-startup-card> when this
// component's bundle is loaded individually.
import 'hackathon--ui-shared--hackathon-startup-card';

/**
 * <sector-spotlight-block>
 *
 * Editorial block spotlighting a single sector on the Directory
 * homepage. Renders:
 *
 *   - Headline: "{Sector} in Utah" (e.g. "Bio-Medtech in Utah")
 *   - Editorial blurb (passed in by the host — never fetched here)
 *   - 4–6 representative startups as <hackathon-startup-card>
 *   - "See all {N} {Sector} companies →" footer link
 *
 * The HOST owns:
 *   - which sector is spotlighted on this visit (rotation logic lives
 *     on the page, not in the component)
 *   - the editorial blurb text (passed via the `blurb` prop)
 *
 * The component owns:
 *   - the card selection (deterministic top-by-funding, OR an explicit
 *     `featuredIds` override)
 *   - the total count for the footer link
 *   - hide-on-empty / hide-on-failure behaviour
 *
 * Render gate: when no cards can be loaded, the entire block hides.
 */

const FEATURED_COUNT = 5;

const SECTOR_DISPLAY: Record<string, string> = {
  'b2b-software':  'B2B Software',
  'bio-medtech':   'Bio-Medtech',
  'consumer':      'Consumer',
  'energy':        'Energy',
  'fintech':       'Fintech',
  'marketplaces':  'Marketplaces',
  'security':      'Security',
};

export class SectorSpotlightBlock extends LitElement {
  static properties = {
    sector:      { type: String, reflect: true },
    blurb:       { type: String },
    featuredIds: { type: Array, attribute: 'featured-ids' },
    _startups:   { state: true },
    _total:      { type: Number, state: true },
    _loading:    { type: Boolean, state: true },
    _error:      { type: Boolean, state: true },
  };

  declare sector: string;
  declare blurb: string;
  declare featuredIds: string[];
  declare _startups: any[];
  declare _total: number;
  declare _loading: boolean;
  declare _error: boolean;

  private _fetchSeq = 0;

  constructor() {
    super();
    this.sector = '';
    this.blurb = '';
    this.featuredIds = [];
    this._startups = [];
    this._total = 0;
    this._loading = false;
    this._error = false;
  }

  static styles = css`
    :host {
      --sector-spotlight-block-text: var(--text, #ffffff);
      --sector-spotlight-block-text-muted: var(--text-muted, #a8b2d1);
      --sector-spotlight-block-brand: var(--brand-green, #11df81);

      --sector-spotlight-block-headline-size: clamp(1.75rem, 4vw, 2.5rem);
      --sector-spotlight-block-headline-weight: 700;
      --sector-spotlight-block-headline-tracking: 0.05em;
      --sector-spotlight-block-headline-color: var(--brand-green, #11df81);
      --sector-spotlight-block-headline-line-height: 1.15;

      --sector-spotlight-block-blurb-size: 1.05rem;
      --sector-spotlight-block-blurb-color: var(--text-muted, #a8b2d1);
      --sector-spotlight-block-blurb-line-height: 1.55;
      --sector-spotlight-block-blurb-max-width: 720px;

      --sector-spotlight-block-grid-min: 280px;
      --sector-spotlight-block-grid-gap: 16px;

      --sector-spotlight-block-see-all-color: var(--brand-green, #11df81);
      --sector-spotlight-block-see-all-size: 0.95rem;
      --sector-spotlight-block-see-all-tracking: 0.04em;

      --sector-spotlight-block-section-gap: 24px;

      display: block;
      color: var(--sector-spotlight-block-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
    }

    .block {
      display: flex;
      flex-direction: column;
      gap: var(--sector-spotlight-block-section-gap);
    }

    .headline {
      margin: 0;
      font-size: var(--sector-spotlight-block-headline-size);
      font-weight: var(--sector-spotlight-block-headline-weight);
      line-height: var(--sector-spotlight-block-headline-line-height);
      letter-spacing: var(--sector-spotlight-block-headline-tracking);
      text-transform: uppercase;
      color: var(--sector-spotlight-block-headline-color);
    }

    .blurb {
      margin: 0;
      font-size: var(--sector-spotlight-block-blurb-size);
      line-height: var(--sector-spotlight-block-blurb-line-height);
      color: var(--sector-spotlight-block-blurb-color);
      max-width: var(--sector-spotlight-block-blurb-max-width);
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(
        auto-fit,
        minmax(var(--sector-spotlight-block-grid-min), 1fr)
      );
      gap: var(--sector-spotlight-block-grid-gap);
    }

    .footer {
      display: flex;
      justify-content: flex-end;
    }

    .see-all {
      font-size: var(--sector-spotlight-block-see-all-size);
      font-weight: 700;
      letter-spacing: var(--sector-spotlight-block-see-all-tracking);
      text-transform: uppercase;
      color: var(--sector-spotlight-block-see-all-color);
      text-decoration: none;
    }

    .see-all:hover {
      text-decoration: underline;
    }

    /* ── Skeleton during initial load ───────────────────────── */

    .skeleton-card {
      background: var(--bg-elevated, #2f3d5a);
      border: 1px solid var(--border, #374355);
      border-radius: 12px;
      padding: 20px;
      min-height: 240px;
      position: relative;
      overflow: hidden;
    }

    .skeleton-card::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(
        90deg,
        transparent 0%,
        rgba(255, 255, 255, 0.04) 50%,
        transparent 100%
      );
      animation: skeleton-shimmer 1.4s linear infinite;
    }

    @keyframes skeleton-shimmer {
      0% { transform: translateX(-100%); }
      100% { transform: translateX(100%); }
    }

    @media (prefers-reduced-motion: reduce) {
      .skeleton-card::after {
        animation: none;
      }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    this._fetch();
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('sector') || changed.has('featuredIds')) {
      this._fetch();
    }
  }

  // ── Fetch ────────────────────────────────────────────────────────

  private async _fetch(): Promise<void> {
    if (!this.sector) {
      this._startups = [];
      this._total = 0;
      this._loading = false;
      return;
    }

    const seq = ++this._fetchSeq;
    this._loading = true;
    this._error = false;

    try {
      let cards: any[] = [];
      let total = 0;

      if (this.featuredIds && this.featuredIds.length > 0) {
        // Explicit override — fetch each by slug, render whatever
        // resolves; in parallel, get the total via a single list call.
        const [settled, listRes] = await Promise.all([
          Promise.allSettled(
            this.featuredIds.map((slug) => api.startups.get({ slug }))
          ),
          api.startups.list({
            sector: [this.sector] as any,
            company_status: ['active', 'acquired'],
            limit: 1,
          }),
        ]);

        for (let i = 0; i < settled.length; i++) {
          const r = settled[i];
          if (r.status === 'fulfilled' && r.value && r.value.startup) {
            cards.push(r.value.startup);
          } else {
            console.warn(
              `[sector-spotlight-block] slug "${this.featuredIds[i]}" failed:`,
              (r as PromiseRejectedResult).reason
            );
          }
        }
        total = listRes?.total ?? 0;
      } else {
        // Deterministic — top by funding, fold total from the same call.
        const res = await api.startups.list({
          sector: [this.sector] as any,
          company_status: ['active', 'acquired'],
          sort: 'funding_total_desc',
          limit: FEATURED_COUNT,
        });
        cards = Array.isArray(res?.startups) ? res.startups : [];
        total = res?.total ?? cards.length;
      }

      if (seq !== this._fetchSeq) return;

      this._startups = cards;
      this._total = total;
    } catch (err) {
      if (seq !== this._fetchSeq) return;
      console.warn('[sector-spotlight-block] fetch failed:', err);
      this._startups = [];
      this._total = 0;
      this._error = true;
    } finally {
      if (seq === this._fetchSeq) {
        this._loading = false;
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

  // ── Render ───────────────────────────────────────────────────────

  private _renderSkeleton() {
    return html`
      <div class="grid" aria-hidden="true">
        ${Array.from({ length: FEATURED_COUNT }, () => html`
          <div class="skeleton-card"></div>
        `)}
      </div>
    `;
  }

  render() {
    if (!this.sector) return nothing;

    // Hide entirely on failure / empty after fetch completes.
    if (!this._loading && this._startups.length === 0) return nothing;

    const sectorLabel = SECTOR_DISPLAY[this.sector] || this.sector;
    const headline = `${sectorLabel} in Utah`;
    const sectorPath = encodeURIComponent(this.sector);
    const seeAllHref = `/directory/sectors/${sectorPath}`;
    const seeAllText = `See all ${this._total || ''} ${sectorLabel} companies →`
      .replace(/\s+/g, ' ');

    return html`
      <section
        class="block"
        aria-labelledby="sector-spotlight-headline"
        @startup-select=${this._onStartupSelect}
      >
        <h2 id="sector-spotlight-headline" class="headline">${headline}</h2>

        ${this.blurb
          ? html`<p class="blurb">${this.blurb}</p>`
          : nothing}

        ${this._loading && this._startups.length === 0
          ? this._renderSkeleton()
          : html`
              <div class="grid" role="list">
                ${this._startups.map((s) => html`
                  <div role="listitem">
                    <hackathon-startup-card
                      variant="default"
                      .startup=${s}
                    ></hackathon-startup-card>
                  </div>
                `)}
              </div>
            `}

        ${!this._loading && this._total > 0
          ? html`
              <div class="footer">
                <a class="see-all" href=${seeAllHref}>${seeAllText}</a>
              </div>
            `
          : nothing}
      </section>
    `;
  }
}

customElements.define('sector-spotlight-block', SectorSpotlightBlock);
