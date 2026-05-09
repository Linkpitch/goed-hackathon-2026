import { LitElement, html, css } from 'alera--shared-js--lit';
import api from 'hackathon--api--api';

/**
 * <by-the-numbers-strip>
 *
 * Four-cell editorial chyron for the Directory homepage and section
 * pages. Renders:
 *
 *   {N} companies
 *   ${formatted} funding raised
 *   {N} acquisitions
 *   {N} cities represented
 *
 * Pure spectacle — never blocks the page on errors. On load failure,
 * the cells render `—` placeholders so the strip stays visible and
 * the page layout doesn't shift.
 *
 * Optional `scope` prop is forwarded to `list-startup-stats`. Pass
 * `{ sector: 'fintech' }`, `{ city: 'Salt Lake City' }`, or
 * `{ program_id: '2611' }` to scope the four numbers; labels stay
 * the same.
 */

interface ScopeInput {
  sector?: string;
  city?: string;
  program_id?: string;
}

interface StatsData {
  totalCompanies: number;
  fundingRaisedUsd: number;
  acquisitionsCount: number;
  citiesRepresented: number;
}

const COUNT_FMT = new Intl.NumberFormat('en-US');

/**
 * Compact USD formatter for ecosystem-scale aggregates.
 *
 *   $1.2B / $640M / $750K / $42
 *
 * Trailing `.0` is trimmed so $8.0M renders as $8M. Distinct from the
 * card's per-startup formatter (which never reaches $1B).
 */
function formatUsdCompact(usd: number): string {
  if (!Number.isFinite(usd) || usd <= 0) return '$0';

  const trim = (s: string) => s.replace(/\.0$/, '');

  if (usd >= 1_000_000_000) {
    return '$' + trim((usd / 1_000_000_000).toFixed(1)) + 'B';
  }
  if (usd >= 1_000_000) {
    return '$' + trim((usd / 1_000_000).toFixed(1)) + 'M';
  }
  if (usd >= 1_000) {
    return '$' + Math.round(usd / 1_000) + 'K';
  }
  return '$' + Math.round(usd);
}

export class ByTheNumbersStrip extends LitElement {
  static properties = {
    scope:    { type: Object },
    _stats:   { state: true },
    _loading: { type: Boolean, state: true },
    _error:   { type: Boolean, state: true },
  };

  declare scope: ScopeInput | null;
  declare _stats: StatsData | null;
  declare _loading: boolean;
  declare _error: boolean;

  private _fetchSeq = 0;

  constructor() {
    super();
    this.scope = null;
    this._stats = null;
    this._loading = false;
    this._error = false;
  }

  static styles = css`
    :host {
      --by-the-numbers-strip-text: var(--text, #ffffff);
      --by-the-numbers-strip-text-muted: var(--text-muted, #a8b2d1);
      --by-the-numbers-strip-brand: var(--brand-green, #11df81);
      --by-the-numbers-strip-border: var(--border, #374355);

      --by-the-numbers-strip-number-size: clamp(2.5rem, 6vw, 4.5rem);
      --by-the-numbers-strip-number-weight: 700;
      --by-the-numbers-strip-number-color: var(--text, #ffffff);
      --by-the-numbers-strip-number-line-height: 1;

      --by-the-numbers-strip-label-size: 0.75rem;
      --by-the-numbers-strip-label-weight: 700;
      --by-the-numbers-strip-label-tracking: 0.15em;
      --by-the-numbers-strip-label-color: var(--text-muted, #a8b2d1);

      --by-the-numbers-strip-gap-x: 32px;
      --by-the-numbers-strip-gap-y: 14px;
      --by-the-numbers-strip-cell-gap: 8px;

      --by-the-numbers-strip-divider: 1px solid var(--border, #374355);

      display: block;
      color: var(--by-the-numbers-strip-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
    }

    .strip {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      column-gap: var(--by-the-numbers-strip-gap-x);
      row-gap: var(--by-the-numbers-strip-gap-y);
      align-items: start;
    }

    .cell {
      display: flex;
      flex-direction: column;
      gap: var(--by-the-numbers-strip-cell-gap);
      padding-left: var(--by-the-numbers-strip-gap-x);
      border-left: var(--by-the-numbers-strip-divider);
      min-width: 0;
    }

    .cell:first-child {
      padding-left: 0;
      border-left: none;
    }

    .number {
      font-size: var(--by-the-numbers-strip-number-size);
      font-weight: var(--by-the-numbers-strip-number-weight);
      color: var(--by-the-numbers-strip-number-color);
      line-height: var(--by-the-numbers-strip-number-line-height);
      letter-spacing: 0.01em;
      word-break: keep-all;
      overflow-wrap: anywhere;
    }

    .label {
      font-size: var(--by-the-numbers-strip-label-size);
      font-weight: var(--by-the-numbers-strip-label-weight);
      letter-spacing: var(--by-the-numbers-strip-label-tracking);
      color: var(--by-the-numbers-strip-label-color);
      text-transform: uppercase;
    }

    @media (max-width: 720px) {
      .strip {
        grid-template-columns: repeat(2, 1fr);
      }
      .cell {
        padding-left: 0;
        border-left: none;
        border-top: var(--by-the-numbers-strip-divider);
        padding-top: 16px;
      }
      .cell:nth-child(-n + 2) {
        border-top: none;
        padding-top: 0;
      }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    this._fetch();
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('scope')) {
      this._fetch();
    }
  }

  private async _fetch(): Promise<void> {
    const seq = ++this._fetchSeq;
    this._loading = true;
    this._error = false;
    try {
      const scope = this.scope && Object.keys(this.scope).length > 0
        ? this.scope
        : undefined;
      const stats = await api.startups.stats(scope as any);
      if (seq !== this._fetchSeq) return;
      this._stats = {
        totalCompanies: stats.totalCompanies ?? 0,
        fundingRaisedUsd: stats.fundingRaisedUsd ?? 0,
        acquisitionsCount: stats.acquisitionsCount ?? 0,
        citiesRepresented: stats.citiesRepresented ?? 0,
      };
    } catch (err) {
      if (seq !== this._fetchSeq) return;
      console.warn('[by-the-numbers-strip] stats load failed:', err);
      this._stats = null;
      this._error = true;
    } finally {
      if (seq === this._fetchSeq) {
        this._loading = false;
      }
    }
  }

  private _cell(value: string, label: string) {
    return html`
      <div class="cell">
        <div class="number">${value}</div>
        <div class="label">${label}</div>
      </div>
    `;
  }

  render() {
    const placeholder = '—';
    const s = this._stats;
    const companies = s ? COUNT_FMT.format(s.totalCompanies) : placeholder;
    const funding = s ? formatUsdCompact(s.fundingRaisedUsd) : placeholder;
    const acquisitions = s ? COUNT_FMT.format(s.acquisitionsCount) : placeholder;
    const cities = s ? COUNT_FMT.format(s.citiesRepresented) : placeholder;

    return html`
      <div class="strip" role="group" aria-label="Directory by the numbers">
        ${this._cell(companies, 'companies')}
        ${this._cell(funding, 'funding raised')}
        ${this._cell(acquisitions, 'acquisitions')}
        ${this._cell(cities, 'cities represented')}
      </div>
    `;
  }
}

customElements.define('by-the-numbers-strip', ByTheNumbersStrip);
