import { LitElement, html, css, nothing } from 'alera--shared-js--lit';

/**
 * <hackathon-funding-panel>
 *
 * Investor-legible card for a startup's funding profile:
 *   - Total raised, in large brand-green type
 *   - Last round in compact form ("Series B · 2024")
 *   - Named investors as wrapping chips
 *   - Optional provenance attribution line
 *
 * The last-round line resolves its time component from `last-round-year`
 * (preferred) or the deprecated `last-round-date` (formatted as "MMM YYYY").
 * `last-round-amount-usd` is also tolerated for backward compatibility
 * but is no longer surfaced by the founder-facing data model.
 *
 * When `funding-total-usd` is null/undefined, the component renders
 * nothing visible — making it safe to drop into the public profile
 * page unconditionally.
 *
 * Card chrome matches style-guide §6: --bg-elevated background, 1px
 * --border, 12px radius, generous padding.
 */

interface Provenance {
  source?: string;
  fetched_at?: string;
}

export class HackathonFundingPanel extends LitElement {
  static properties = {
    fundingTotalUsd:    { type: Number, attribute: 'funding-total-usd' },
    lastRoundSeries:    { type: String, attribute: 'last-round-series' },
    lastRoundYear:      { type: Number, attribute: 'last-round-year' },
    /** @deprecated tolerated for backward compatibility — prefer last-round-year. */
    lastRoundDate:      { type: String, attribute: 'last-round-date' },
    /** @deprecated tolerated for backward compatibility — the data model no longer carries a per-round amount. */
    lastRoundAmountUsd: { type: Number, attribute: 'last-round-amount-usd' },
    investors:          { type: Array },
    provenance:         { type: Object },
  };

  declare fundingTotalUsd: number | null;
  declare lastRoundSeries: string;
  declare lastRoundYear: number | null;
  declare lastRoundDate: string;
  declare lastRoundAmountUsd: number | null;
  declare investors: string[];
  declare provenance: Provenance | null;

  constructor() {
    super();
    this.fundingTotalUsd = null;
    this.lastRoundSeries = '';
    this.lastRoundYear = null;
    this.lastRoundDate = '';
    this.lastRoundAmountUsd = null;
    this.investors = [];
    this.provenance = null;
  }

  static styles = css`
    :host {
      /* Theming surface */
      --hackathon-funding-panel-bg:                var(--bg-elevated, #2f3d5a);
      --hackathon-funding-panel-border-color:      var(--border, #374355);
      --hackathon-funding-panel-border:            1px solid var(--hackathon-funding-panel-border-color);
      --hackathon-funding-panel-radius:            12px;
      --hackathon-funding-panel-padding:           32px;
      --hackathon-funding-panel-gap:               20px;

      --hackathon-funding-panel-eyebrow-color:     var(--text-muted, #a8b2d1);
      --hackathon-funding-panel-eyebrow-size:      0.75rem;
      --hackathon-funding-panel-eyebrow-tracking:  0.15em;

      --hackathon-funding-panel-total-color:       var(--brand-green, #11df81);
      --hackathon-funding-panel-total-size:        clamp(2rem, 4.5vw, 3rem);
      --hackathon-funding-panel-total-weight:      700;

      --hackathon-funding-panel-round-color:       var(--text, #ffffff);
      --hackathon-funding-panel-round-size:        1rem;

      --hackathon-funding-panel-section-label-color: var(--text-muted, #a8b2d1);
      --hackathon-funding-panel-section-label-size:  0.7rem;
      --hackathon-funding-panel-section-label-tracking: 0.15em;

      --hackathon-funding-panel-chip-bg:           var(--bg, #0d192d);
      --hackathon-funding-panel-chip-color:        var(--text, #ffffff);
      --hackathon-funding-panel-chip-border:       1px solid var(--border, #374355);
      --hackathon-funding-panel-chip-radius:       9999px;
      --hackathon-funding-panel-chip-padding:      6px 14px;
      --hackathon-funding-panel-chip-size:         0.85rem;
      --hackathon-funding-panel-chip-gap:          8px;

      --hackathon-funding-panel-provenance-color:  var(--text-muted, #a8b2d1);
      --hackathon-funding-panel-provenance-size:   0.75rem;

      display: block;
    }

    /* When funding-total-usd is null/undefined, render nothing visible. */
    :host([hidden]),
    :host(.is-empty) {
      display: none;
    }

    .card {
      box-sizing: border-box;
      background: var(--hackathon-funding-panel-bg);
      border: var(--hackathon-funding-panel-border);
      border-radius: var(--hackathon-funding-panel-radius);
      padding: var(--hackathon-funding-panel-padding);
      display: flex;
      flex-direction: column;
      gap: var(--hackathon-funding-panel-gap);
    }

    .eyebrow {
      margin: 0;
      color: var(--hackathon-funding-panel-eyebrow-color);
      font-size: var(--hackathon-funding-panel-eyebrow-size);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: var(--hackathon-funding-panel-eyebrow-tracking);
      line-height: 1.2;
    }

    .total {
      margin: 0;
      color: var(--hackathon-funding-panel-total-color);
      font-size: var(--hackathon-funding-panel-total-size);
      font-weight: var(--hackathon-funding-panel-total-weight);
      line-height: 1.05;
      letter-spacing: 0.01em;
    }

    .total .raised-suffix {
      color: var(--hackathon-funding-panel-total-color);
      font-weight: 700;
      font-size: 0.55em;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-left: 0.4em;
      vertical-align: 0.25em;
    }

    .last-round {
      margin: 0;
      color: var(--hackathon-funding-panel-round-color);
      font-size: var(--hackathon-funding-panel-round-size);
      line-height: 1.4;
    }

    .last-round .sep {
      opacity: 0.5;
      margin: 0 0.4em;
    }

    .investors {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .section-label {
      margin: 0;
      color: var(--hackathon-funding-panel-section-label-color);
      font-size: var(--hackathon-funding-panel-section-label-size);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: var(--hackathon-funding-panel-section-label-tracking);
      line-height: 1.2;
    }

    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--hackathon-funding-panel-chip-gap);
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      background: var(--hackathon-funding-panel-chip-bg);
      color: var(--hackathon-funding-panel-chip-color);
      border: var(--hackathon-funding-panel-chip-border);
      border-radius: var(--hackathon-funding-panel-chip-radius);
      padding: var(--hackathon-funding-panel-chip-padding);
      font-size: var(--hackathon-funding-panel-chip-size);
      font-weight: 600;
      line-height: 1.2;
      white-space: nowrap;
    }

    .provenance {
      margin: 0;
      color: var(--hackathon-funding-panel-provenance-color);
      font-size: var(--hackathon-funding-panel-provenance-size);
      line-height: 1.4;
      font-style: italic;
    }
  `;

  /**
   * Format a USD amount per the spec:
   *   - >= $1M  → "$N.NM" (one decimal, trimmed if .0)
   *   - >= $1K  → "$NK"   (rounded to nearest thousand)
   *   - else    → "$N"
   */
  private _formatUsd(amount: number | null | undefined): string {
    if (amount == null || !Number.isFinite(amount)) return '';
    if (amount >= 1_000_000) {
      const millions = amount / 1_000_000;
      // One decimal place, but drop a trailing ".0" for clean integers.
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
   * Format an ISO date as "MMM YYYY" (e.g. "Sep 2024"). Returns the
   * original string if it cannot be parsed — better to render the raw
   * input than to silently swallow it.
   */
  private _formatDate(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }

  private _hasLastRound(): boolean {
    return Boolean(
      this.lastRoundSeries ||
      (this.lastRoundYear != null && Number.isFinite(this.lastRoundYear)) ||
      (this.lastRoundAmountUsd != null && Number.isFinite(this.lastRoundAmountUsd)) ||
      this.lastRoundDate
    );
  }

  /**
   * Resolve the time component of the last-round line. Prefers the new
   * `last-round-year` prop (just the year, e.g. "2024"); falls back to
   * the deprecated `last-round-date` (formatted as "MMM YYYY") so older
   * callers continue to work.
   */
  private _resolveLastRoundTime(): string {
    if (this.lastRoundYear != null && Number.isFinite(this.lastRoundYear)) {
      return String(this.lastRoundYear);
    }
    return this._formatDate(this.lastRoundDate);
  }

  private _renderLastRound() {
    if (!this._hasLastRound()) return null;
    const parts: string[] = [];
    if (this.lastRoundSeries) parts.push(this.lastRoundSeries);
    const amount = this._formatUsd(this.lastRoundAmountUsd);
    if (amount) parts.push(amount);
    const time = this._resolveLastRoundTime();
    if (time) parts.push(time);

    return html`
      <p class="last-round">
        <span class="eyebrow" style="display: inline; margin-right: 0.6em;">Last round</span>
        ${parts.map((part, i) => html`
          ${i > 0 ? html`<span class="sep">·</span>` : nothing}
          <span>${part}</span>
        `)}
      </p>
    `;
  }

  private _renderInvestors() {
    if (!Array.isArray(this.investors) || this.investors.length === 0) return null;
    return html`
      <div class="investors">
        <p class="section-label">Investors</p>
        <ul class="chips" role="list">
          ${this.investors.map((name) => html`
            <li class="chip">${name}</li>
          `)}
        </ul>
      </div>
    `;
  }

  private _renderProvenance() {
    const p = this.provenance;
    if (!p || (typeof p !== 'object')) return null;
    const source = typeof p.source === 'string' ? p.source : '';
    const fetched = typeof p.fetched_at === 'string' ? this._formatDate(p.fetched_at) : '';
    if (!source && !fetched) return null;
    const parts: string[] = [];
    if (source) parts.push(`Source: ${source}`);
    if (fetched) parts.push(`as of ${fetched}`);
    return html`<p class="provenance">${parts.join(' · ')}</p>`;
  }

  render() {
    // Spec: when funding-total-usd is null/undefined, render nothing
    // visible. We return nothing so there's no card chrome at all.
    if (this.fundingTotalUsd == null || !Number.isFinite(this.fundingTotalUsd)) {
      return nothing;
    }

    const total = this._formatUsd(this.fundingTotalUsd);

    return html`
      <section class="card" aria-label="Funding">
        <p class="eyebrow">Funding</p>
        <p class="total">
          ${total}<span class="raised-suffix">raised</span>
        </p>
        ${this._renderLastRound()}
        ${this._renderInvestors()}
        ${this._renderProvenance()}
      </section>
    `;
  }
}

customElements.define('hackathon-funding-panel', HackathonFundingPanel);
