import { LitElement, html, css, nothing } from 'alera--shared-js--lit';

/**
 * <company-detail-header>
 *
 * Magazine cover-feel header for a startup detail page. Renders the
 * company's identity — large logo (or sector-colored monogram), name as
 * h1, sector chip, optional stage chip, city, optional verified badge,
 * optional hiring badge — and nothing else. The page composes the
 * funding panel, photo gallery, and other panels as siblings.
 *
 * Sector→color palette is re-declared as constants here (not imported
 * from hackathon-startup-card) so this component stays self-contained.
 * Both surfaces stay in sync via the /hackathon/startup data model.
 */

type Sector =
  | 'b2b-software'
  | 'bio-medtech'
  | 'consumer'
  | 'energy'
  | 'fintech'
  | 'marketplaces'
  | 'security';

type Stage =
  | 'bootstrapped'
  | 'pre-seed'
  | 'seed'
  | 'series-a'
  | 'series-b'
  | 'series-c'
  | 'series-d-plus';

interface Startup {
  slug?: string;
  name?: string;
  logo_url?: string | null;
  city?: string | null;
  sector?: Sector | string | null;
  stage?: Stage | string | null;
  is_hiring?: boolean | null;
  open_positions_count?: number | null;
  verification_status?: string | null;
  [key: string]: unknown;
}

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

export class CompanyDetailHeader extends LitElement {
  static properties = {
    startup: { type: Object },
  };

  declare startup: Startup | null;

  constructor() {
    super();
    this.startup = null;
  }

  static styles = css`
    :host {
      /* Layout */
      --company-detail-header-gap:                 24px;
      --company-detail-header-logo-size:           112px;
      --company-detail-header-logo-radius:         16px;
      --company-detail-header-logo-bg:             var(--bg, #0d192d);
      --company-detail-header-logo-border:         1px solid var(--border, #374355);

      /* Monogram (used when logo_url is missing) */
      --company-detail-header-monogram-color:      #ffffff;
      --company-detail-header-monogram-size:       3rem;
      --company-detail-header-monogram-weight:     700;
      --company-detail-header-monogram-bg-b2b-software: #1c5fd9;
      --company-detail-header-monogram-bg-bio-medtech:  #11A36A;
      --company-detail-header-monogram-bg-consumer:     #E5A11A;
      --company-detail-header-monogram-bg-energy:       #E0581A;
      --company-detail-header-monogram-bg-fintech:      #0FB5B5;
      --company-detail-header-monogram-bg-marketplaces: #8C5BD9;
      --company-detail-header-monogram-bg-security:     #C0394A;
      --company-detail-header-monogram-bg-default:      var(--bg, #0d192d);

      /* Name (h1) */
      --company-detail-header-name-color:          var(--text, #ffffff);
      --company-detail-header-name-size:           clamp(2rem, 5vw, 3.5rem);
      --company-detail-header-name-weight:         700;
      --company-detail-header-name-tracking:       0.01em;
      --company-detail-header-name-line-height:    1.05;

      /* Meta row (chips + city + hiring) */
      --company-detail-header-meta-gap:            10px;
      --company-detail-header-meta-color:          var(--text-muted, #a8b2d1);
      --company-detail-header-meta-size:           0.95rem;

      /* Chips */
      --company-detail-header-chip-bg:             var(--bg, #0d192d);
      --company-detail-header-chip-radius:         9999px;
      --company-detail-header-chip-padding:        5px 12px;
      --company-detail-header-chip-size:           0.75rem;
      --company-detail-header-chip-weight:         700;
      --company-detail-header-chip-tracking:       0.08em;

      --company-detail-header-chip-sector-color:   var(--brand-green, #11df81);
      --company-detail-header-chip-sector-border:  1px solid var(--brand-green-dark, #04813e);

      --company-detail-header-chip-stage-color:    var(--text-muted, #a8b2d1);
      --company-detail-header-chip-stage-border:   1px solid var(--border, #374355);

      /* Verified badge */
      --company-detail-header-verified-bg:         var(--brand-green, #11df81);
      --company-detail-header-verified-color:      var(--bg, #0d192d);
      --company-detail-header-verified-size:       22px;

      /* Hiring badge — small green pill */
      --company-detail-header-hiring-bg:           rgba(17, 223, 129, 0.15);
      --company-detail-header-hiring-color:        var(--brand-green, #11df81);
      --company-detail-header-hiring-border:       1px solid var(--brand-green-dark, #04813e);
      --company-detail-header-hiring-radius:       9999px;
      --company-detail-header-hiring-padding:      5px 14px;
      --company-detail-header-hiring-size:         0.8125rem;
      --company-detail-header-hiring-weight:       700;

      /* Divider */
      --company-detail-header-divider-color:       var(--border, #374355);
      --company-detail-header-divider-margin-top:  28px;

      display: block;
      width: 100%;
      color: var(--company-detail-header-name-color);
      font-family: inherit;
    }

    .root {
      display: flex;
      align-items: flex-start;
      gap: var(--company-detail-header-gap);
      width: 100%;
    }

    @media (max-width: 600px) {
      .root {
        flex-direction: column;
        align-items: flex-start;
        gap: 16px;
      }
    }

    .logo {
      flex: 0 0 auto;
      width: var(--company-detail-header-logo-size);
      height: var(--company-detail-header-logo-size);
      border-radius: var(--company-detail-header-logo-radius);
      background: var(--company-detail-header-logo-bg);
      border: var(--company-detail-header-logo-border);
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .logo img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    .monogram {
      flex: 0 0 auto;
      width: var(--company-detail-header-logo-size);
      height: var(--company-detail-header-logo-size);
      border-radius: var(--company-detail-header-logo-radius);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--company-detail-header-monogram-color);
      font-size: var(--company-detail-header-monogram-size);
      font-weight: var(--company-detail-header-monogram-weight);
      line-height: 1;
      background: var(--company-detail-header-monogram-bg-default);
      user-select: none;
    }

    .monogram[data-sector="b2b-software"]  { background: var(--company-detail-header-monogram-bg-b2b-software); }
    .monogram[data-sector="bio-medtech"]   { background: var(--company-detail-header-monogram-bg-bio-medtech); }
    .monogram[data-sector="consumer"]      { background: var(--company-detail-header-monogram-bg-consumer); }
    .monogram[data-sector="energy"]        { background: var(--company-detail-header-monogram-bg-energy); }
    .monogram[data-sector="fintech"]       { background: var(--company-detail-header-monogram-bg-fintech); }
    .monogram[data-sector="marketplaces"]  { background: var(--company-detail-header-monogram-bg-marketplaces); }
    .monogram[data-sector="security"]      { background: var(--company-detail-header-monogram-bg-security); }

    .body {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .name-row {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }

    h1.name {
      margin: 0;
      color: var(--company-detail-header-name-color);
      font-size: var(--company-detail-header-name-size);
      font-weight: var(--company-detail-header-name-weight);
      letter-spacing: var(--company-detail-header-name-tracking);
      line-height: var(--company-detail-header-name-line-height);
      /* Override theme's all-caps treatment — company names stay as-typed. */
      text-transform: none;
    }

    .verified {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: var(--company-detail-header-verified-size);
      height: var(--company-detail-header-verified-size);
      border-radius: 50%;
      background: var(--company-detail-header-verified-bg);
      color: var(--company-detail-header-verified-color);
      font-size: 13px;
      font-weight: 900;
      line-height: 1;
    }

    .meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--company-detail-header-meta-gap);
      color: var(--company-detail-header-meta-color);
      font-size: var(--company-detail-header-meta-size);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .meta li {
      display: inline-flex;
      align-items: center;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      background: var(--company-detail-header-chip-bg);
      border-radius: var(--company-detail-header-chip-radius);
      padding: var(--company-detail-header-chip-padding);
      font-size: var(--company-detail-header-chip-size);
      font-weight: var(--company-detail-header-chip-weight);
      letter-spacing: var(--company-detail-header-chip-tracking);
      text-transform: uppercase;
      line-height: 1.2;
      white-space: nowrap;
    }

    .chip--sector {
      color: var(--company-detail-header-chip-sector-color);
      border: var(--company-detail-header-chip-sector-border);
    }

    .chip--stage {
      color: var(--company-detail-header-chip-stage-color);
      border: var(--company-detail-header-chip-stage-border);
    }

    .city {
      color: var(--company-detail-header-meta-color);
    }

    .hiring {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--company-detail-header-hiring-bg);
      color: var(--company-detail-header-hiring-color);
      border: var(--company-detail-header-hiring-border);
      border-radius: var(--company-detail-header-hiring-radius);
      padding: var(--company-detail-header-hiring-padding);
      font-size: var(--company-detail-header-hiring-size);
      font-weight: var(--company-detail-header-hiring-weight);
      line-height: 1;
    }

    .hiring::before {
      content: '';
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--company-detail-header-hiring-color);
      flex: 0 0 auto;
    }

    .divider {
      height: 1px;
      background: var(--company-detail-header-divider-color);
      margin-top: var(--company-detail-header-divider-margin-top);
      width: 100%;
    }
  `;

  // ----------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------

  private _sectorLabel(sector: string | null | undefined): string {
    if (!sector) return '';
    return SECTOR_LABELS[sector] ?? sector;
  }

  private _stageLabel(stage: string | null | undefined): string {
    if (!stage) return '';
    return STAGE_LABELS[stage] ?? stage;
  }

  private _monogramChar(name: string | null | undefined): string {
    if (!name) return '?';
    const trimmed = name.trim();
    if (!trimmed) return '?';
    const first = trimmed.charAt(0).toUpperCase();
    return /[A-Z0-9]/.test(first) ? first : '?';
  }

  private _hiringText(s: Startup): string {
    if (!s.is_hiring) return '';
    const n = s.open_positions_count;
    if (n != null && Number.isFinite(n) && (n as number) > 0) {
      return `${n} open ${(n as number) === 1 ? 'role' : 'roles'}`;
    }
    return 'Hiring';
  }

  // ----------------------------------------------------------
  // Render
  // ----------------------------------------------------------

  render() {
    const s = this.startup;
    if (!s || typeof s !== 'object') return nothing;
    const name = typeof s.name === 'string' ? s.name : '';
    if (!name) return nothing;

    const sectorRaw = (s.sector as string | null | undefined) ?? '';
    const sectorLabel = this._sectorLabel(sectorRaw);
    const stageLabel = this._stageLabel(s.stage as string | null | undefined);
    const isVerified = s.verification_status === 'verified';
    const logoUrl = typeof s.logo_url === 'string' && s.logo_url ? s.logo_url : '';
    const city = typeof s.city === 'string' && s.city ? s.city : '';
    const hiring = this._hiringText(s);

    return html`
      <header>
        <div class="root">
          ${logoUrl ? html`
            <div class="logo">
              <img src=${logoUrl} alt="" loading="lazy" />
            </div>
          ` : html`
            <div
              class="monogram"
              data-sector=${sectorRaw || nothing}
              aria-hidden="true"
            >${this._monogramChar(name)}</div>
          `}

          <div class="body">
            <div class="name-row">
              <h1 class="name">${name}</h1>
              ${isVerified ? html`
                <span
                  class="verified"
                  role="img"
                  aria-label="Verified profile"
                  title="Verified profile"
                >✓</span>
              ` : nothing}
            </div>

            <ul class="meta" role="list">
              ${sectorLabel ? html`
                <li>
                  <span
                    class="chip chip--sector"
                    aria-label=${`Sector: ${sectorLabel}`}
                  >${sectorLabel}</span>
                </li>
              ` : nothing}
              ${stageLabel ? html`
                <li>
                  <span
                    class="chip chip--stage"
                    aria-label=${`Stage: ${stageLabel}`}
                  >${stageLabel}</span>
                </li>
              ` : nothing}
              ${city ? html`
                <li>
                  <span class="city" aria-label=${`City: ${city}`}>${city}</span>
                </li>
              ` : nothing}
              ${hiring ? html`
                <li>
                  <span
                    class="hiring"
                    aria-label=${`${hiring} — currently hiring`}
                  >${hiring}</span>
                </li>
              ` : nothing}
            </ul>
          </div>
        </div>
        <div class="divider" role="presentation"></div>
      </header>
    `;
  }
}

customElements.define('company-detail-header', CompanyDetailHeader);
