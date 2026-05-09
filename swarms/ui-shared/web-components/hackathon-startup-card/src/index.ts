import { LitElement, html, css, nothing } from 'alera--shared-js--lit';

/**
 * <hackathon-startup-card>
 *
 * The single visual identity for a startup, used across the Directory:
 * magazine rows, sector pages, browse grid, map popups, program-alumni
 * grids. The `variant` prop controls which signal is foregrounded.
 *
 * Variants
 *   - default — city as signal; acquired stamp on acquired companies.
 *   - funding — "Series A · 2024 · $8M" line.
 *   - hiring  — "23 open roles" line.
 *   - outcome — "Acquired by X · 2023" line + acquired stamp.
 *   - compact — minimal: logo + name + sector chip. No stage, no
 *               signal, no photo, no stamp. For map popups, dense rows.
 *
 * Required to render: `startup.slug` AND `startup.name`. Without both,
 * the component renders nothing.
 *
 * Host owns navigation. The card emits `startup-select` with
 * `{ slug }` on click and on Enter/Space when focused.
 */

type StartupVariant = 'default' | 'funding' | 'hiring' | 'outcome' | 'compact';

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
  description?: string | null;
  logo_url?: string | null;
  photo_gallery?: string[] | null;
  city?: string | null;
  sector?: Sector | string | null;
  stage?: Stage | string | null;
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

export class HackathonStartupCard extends LitElement {
  static properties = {
    startup: { type: Object },
    variant: { type: String, reflect: true },
    _logoFailed: { type: Boolean, state: true },
  };

  declare startup: Startup | null;
  declare variant: StartupVariant;
  declare _logoFailed: boolean;

  constructor() {
    super();
    this.startup = null;
    this.variant = 'default';
    this._logoFailed = false;
  }

  // Reset the logo-fail flag when the startup itself changes — the new
  // startup may have a working logo even if the previous one didn't.
  updated(changedProps: Map<string, unknown>): void {
    if (changedProps.has('startup')) {
      this._logoFailed = false;
    }
  }

  private _onLogoError = (): void => {
    this._logoFailed = true;
  };

  static styles = css`
    :host {
      /* Card chrome */
      --hackathon-startup-card-bg:                var(--bg-elevated, #2f3d5a);
      --hackathon-startup-card-border-color:      var(--border, #374355);
      --hackathon-startup-card-border:            1px solid var(--hackathon-startup-card-border-color);
      --hackathon-startup-card-radius:            12px;
      --hackathon-startup-card-padding:           20px;
      --hackathon-startup-card-gap:               14px;
      --hackathon-startup-card-hover-translate:   -2px;
      --hackathon-startup-card-hover-shadow:      0 12px 30px rgba(0, 0, 0, 0.35);
      --hackathon-startup-card-focus-color:       var(--brand-green, #11df81);

      /* Photo */
      --hackathon-startup-card-photo-aspect:      16 / 9;
      --hackathon-startup-card-photo-radius:      8px;
      --hackathon-startup-card-photo-bg:          var(--bg, #0d192d);

      /* Logo / monogram */
      --hackathon-startup-card-logo-size:         48px;
      --hackathon-startup-card-logo-radius:       8px;
      --hackathon-startup-card-logo-bg:           var(--bg, #0d192d);
      --hackathon-startup-card-logo-border:       1px solid var(--border, #374355);
      --hackathon-startup-card-monogram-color:    #ffffff;
      --hackathon-startup-card-monogram-size:     1.25rem;
      --hackathon-startup-card-monogram-weight:   700;
      --hackathon-startup-card-monogram-bg-b2b-software: #1c5fd9;
      --hackathon-startup-card-monogram-bg-bio-medtech:  #11A36A;
      --hackathon-startup-card-monogram-bg-consumer:     #E5A11A;
      --hackathon-startup-card-monogram-bg-energy:       #E0581A;
      --hackathon-startup-card-monogram-bg-fintech:      #0FB5B5;
      --hackathon-startup-card-monogram-bg-marketplaces: #8C5BD9;
      --hackathon-startup-card-monogram-bg-security:     #C0394A;
      --hackathon-startup-card-monogram-bg-default:      var(--bg, #0d192d);

      /* Name */
      --hackathon-startup-card-name-color:        var(--text, #ffffff);
      --hackathon-startup-card-name-size:         1.125rem;
      --hackathon-startup-card-name-weight:       700;
      --hackathon-startup-card-name-line-height:  1.25;

      /* Chips */
      --hackathon-startup-card-chip-bg:           var(--bg, #0d192d);
      --hackathon-startup-card-chip-color:        var(--text, #ffffff);
      --hackathon-startup-card-chip-border:       1px solid var(--border, #374355);
      --hackathon-startup-card-chip-radius:       9999px;
      --hackathon-startup-card-chip-padding:      4px 10px;
      --hackathon-startup-card-chip-size:         0.72rem;
      --hackathon-startup-card-chip-weight:       700;
      --hackathon-startup-card-chip-tracking:     0.08em;
      --hackathon-startup-card-chip-gap:          6px;

      /* Sector chip — green tint to make sector the primary tag */
      --hackathon-startup-card-chip-sector-color:  var(--brand-green, #11df81);
      --hackathon-startup-card-chip-sector-border: 1px solid var(--brand-green-dark, #04813e);

      /* Stage chip — neutral muted */
      --hackathon-startup-card-chip-stage-color:   var(--text-muted, #a8b2d1);

      /* Signal line */
      --hackathon-startup-card-signal-color:      var(--text-muted, #a8b2d1);
      --hackathon-startup-card-signal-size:       0.875rem;
      --hackathon-startup-card-signal-weight:     500;

      /* Description preview (default variant) */
      --hackathon-startup-card-desc-color:        var(--text-muted, #a8b2d1);
      --hackathon-startup-card-desc-size:         0.875rem;
      --hackathon-startup-card-desc-line-height:  1.45;

      /* Meta row — city • funding • hiring */
      --hackathon-startup-card-meta-color:        var(--text-muted, #a8b2d1);
      --hackathon-startup-card-meta-size:         0.8125rem;
      --hackathon-startup-card-meta-funding-color: var(--text, #ffffff);
      --hackathon-startup-card-meta-hiring-color:  var(--brand-green, #11df81);
      --hackathon-startup-card-meta-pin-color:     var(--text-muted, #a8b2d1);

      /* Verified badge */
      --hackathon-startup-card-verified-bg:       var(--brand-green, #11df81);
      --hackathon-startup-card-verified-color:    var(--bg, #0d192d);
      --hackathon-startup-card-verified-size:     16px;

      /* Acquired stamp */
      --hackathon-startup-card-acquired-color:    var(--accent-amber, #E5A11A);
      --hackathon-startup-card-acquired-size:     0.7rem;
      --hackathon-startup-card-acquired-tracking: 0.18em;

      display: block;
    }

    .card {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: var(--hackathon-startup-card-gap);
      width: 100%;
      background: var(--hackathon-startup-card-bg);
      border: var(--hackathon-startup-card-border);
      border-radius: var(--hackathon-startup-card-radius);
      padding: var(--hackathon-startup-card-padding);
      color: var(--hackathon-startup-card-name-color);
      font-family: inherit;
      text-decoration: none;
      cursor: pointer;
      outline: none;
      transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
      overflow: hidden;
    }

    .card:focus-visible {
      border-color: var(--hackathon-startup-card-focus-color);
      box-shadow: 0 0 0 2px var(--hackathon-startup-card-focus-color);
    }

    @media (hover: hover) {
      .card:hover {
        transform: translateY(var(--hackathon-startup-card-hover-translate));
        box-shadow: var(--hackathon-startup-card-hover-shadow);
        border-color: var(--hackathon-startup-card-focus-color);
      }
    }

    /* Compact variant — denser for map popups and tight rows. */
    :host([variant="compact"]) .card {
      flex-direction: row;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
    }

    .photo {
      display: block;
      width: 100%;
      aspect-ratio: var(--hackathon-startup-card-photo-aspect);
      background: var(--hackathon-startup-card-photo-bg);
      border-radius: var(--hackathon-startup-card-photo-radius);
      overflow: hidden;
      /* Pull photo to the card edges minus padding so it sits flush at the top */
      margin: calc(var(--hackathon-startup-card-padding) * -1) calc(var(--hackathon-startup-card-padding) * -1) 0;
      border-radius: var(--hackathon-startup-card-radius) var(--hackathon-startup-card-radius) 0 0;
    }

    .photo img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .header {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      min-width: 0; /* allow children to truncate */
    }

    .logo {
      flex: 0 0 auto;
      width: var(--hackathon-startup-card-logo-size);
      height: var(--hackathon-startup-card-logo-size);
      border-radius: var(--hackathon-startup-card-logo-radius);
      background: var(--hackathon-startup-card-logo-bg);
      border: var(--hackathon-startup-card-logo-border);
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
      width: var(--hackathon-startup-card-logo-size);
      height: var(--hackathon-startup-card-logo-size);
      border-radius: var(--hackathon-startup-card-logo-radius);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--hackathon-startup-card-monogram-color);
      font-size: var(--hackathon-startup-card-monogram-size);
      font-weight: var(--hackathon-startup-card-monogram-weight);
      line-height: 1;
      background: var(--hackathon-startup-card-monogram-bg-default);
      user-select: none;
    }

    .monogram[data-sector="b2b-software"]  { background: var(--hackathon-startup-card-monogram-bg-b2b-software); }
    .monogram[data-sector="bio-medtech"]   { background: var(--hackathon-startup-card-monogram-bg-bio-medtech); }
    .monogram[data-sector="consumer"]      { background: var(--hackathon-startup-card-monogram-bg-consumer); }
    .monogram[data-sector="energy"]        { background: var(--hackathon-startup-card-monogram-bg-energy); }
    .monogram[data-sector="fintech"]       { background: var(--hackathon-startup-card-monogram-bg-fintech); }
    .monogram[data-sector="marketplaces"]  { background: var(--hackathon-startup-card-monogram-bg-marketplaces); }
    .monogram[data-sector="security"]      { background: var(--hackathon-startup-card-monogram-bg-security); }

    .text {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .name-row {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .name {
      font-size: var(--hackathon-startup-card-name-size);
      font-weight: var(--hackathon-startup-card-name-weight);
      line-height: var(--hackathon-startup-card-name-line-height);
      color: var(--hackathon-startup-card-name-color);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }

    .verified {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: var(--hackathon-startup-card-verified-size);
      height: var(--hackathon-startup-card-verified-size);
      border-radius: 50%;
      background: var(--hackathon-startup-card-verified-bg);
      color: var(--hackathon-startup-card-verified-color);
      font-size: 10px;
      font-weight: 900;
      line-height: 1;
    }

    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: var(--hackathon-startup-card-chip-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      background: var(--hackathon-startup-card-chip-bg);
      color: var(--hackathon-startup-card-chip-color);
      border: var(--hackathon-startup-card-chip-border);
      border-radius: var(--hackathon-startup-card-chip-radius);
      padding: var(--hackathon-startup-card-chip-padding);
      font-size: var(--hackathon-startup-card-chip-size);
      font-weight: var(--hackathon-startup-card-chip-weight);
      letter-spacing: var(--hackathon-startup-card-chip-tracking);
      text-transform: uppercase;
      line-height: 1.2;
      white-space: nowrap;
    }

    .chip--sector {
      color: var(--hackathon-startup-card-chip-sector-color);
      border: var(--hackathon-startup-card-chip-sector-border);
    }

    .chip--stage {
      color: var(--hackathon-startup-card-chip-stage-color);
    }

    .signal {
      margin: 0;
      color: var(--hackathon-startup-card-signal-color);
      font-size: var(--hackathon-startup-card-signal-size);
      font-weight: var(--hackathon-startup-card-signal-weight);
      line-height: 1.4;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .description {
      margin: 0;
      color: var(--hackathon-startup-card-desc-color);
      font-size: var(--hackathon-startup-card-desc-size);
      line-height: var(--hackathon-startup-card-desc-line-height);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      /* graceful fallback for non-webkit */
      max-height: calc(var(--hackathon-startup-card-desc-line-height) * 2 * 1em);
    }

    .meta-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
      color: var(--hackathon-startup-card-meta-color);
      font-size: var(--hackathon-startup-card-meta-size);
      line-height: 1.3;
      margin-top: auto; /* push to bottom of card if there's vertical slack */
    }

    .meta-row .city {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--hackathon-startup-card-meta-pin-color);
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .meta-row .city svg {
      flex: 0 0 auto;
      width: 12px;
      height: 12px;
      opacity: 0.85;
    }

    .meta-row .funding {
      color: var(--hackathon-startup-card-meta-funding-color);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.01em;
    }

    .meta-row .hiring {
      color: var(--hackathon-startup-card-meta-hiring-color);
      font-weight: 700;
      font-size: 0.7rem;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .meta-row .hiring::before {
      content: "";
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--hackathon-startup-card-meta-hiring-color);
      box-shadow: 0 0 0 3px rgba(17, 223, 129, 0.18);
    }

    .meta-sep {
      color: var(--border, #374355);
      font-weight: 700;
    }

    .acquired-stamp {
      align-self: flex-start;
      color: var(--hackathon-startup-card-acquired-color);
      font-size: var(--hackathon-startup-card-acquired-size);
      font-weight: 700;
      letter-spacing: var(--hackathon-startup-card-acquired-tracking);
      text-transform: uppercase;
      border: 1px solid var(--hackathon-startup-card-acquired-color);
      padding: 3px 8px;
      border-radius: 4px;
      line-height: 1;
    }
  `;

  // ----------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------

  private _formatUsd(amount: number | null | undefined): string {
    if (amount == null || !Number.isFinite(amount)) return '';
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
    // First non-whitespace character; fall back to ? for empty/non-ASCII oddities.
    const trimmed = name.trim();
    if (!trimmed) return '?';
    const first = trimmed.charAt(0).toUpperCase();
    // Crude ASCII-letter check; anything else (emoji, CJK, punctuation) → "?".
    return /[A-Z0-9]/.test(first) ? first : '?';
  }

  /**
   * Parse `status_note` for an "Acquired by X · YYYY" shape. Returns null
   * when nothing useful can be extracted.
   *
   * Patterns handled (case-insensitive):
   *   "Acquired by Stripe in 2023"
   *   "Acquired by Motorola Solutions in Nov 2025."
   *   "Acquired by Foo Inc 2024"
   *   "Acquired by Foo, Inc. (2023)"
   * Plus fallback: any 4-digit year anywhere in the note → "Acquired · YYYY".
   */
  private _parseAcquired(note: string | null | undefined): string | null {
    if (!note || typeof note !== 'string') return null;

    const yearMatch = note.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : '';

    // Try to extract acquirer name. Stop at "in YYYY", "(YYYY)", or end-of-clause.
    const m = note.match(/acquired\s+by\s+(.+?)(?:\s+in\s+(?:\w+\s+)?(?:19|20)\d{2}|\s*\((?:19|20)\d{2}\)|[.;]|$)/i);
    if (m) {
      const acquirer = m[1].trim().replace(/[,\s]+$/, '');
      if (acquirer) {
        return year ? `Acquired by ${acquirer} · ${year}` : `Acquired by ${acquirer}`;
      }
    }

    // Bare "acquired" or unparseable — fall back.
    if (/acquired/i.test(note)) {
      return year ? `Acquired · ${year}` : 'Acquired';
    }
    return year ? `Acquired · ${year}` : null;
  }

  private _resolveSignal(s: Startup): string {
    switch (this.variant) {
      case 'default': {
        return s.city ? String(s.city) : '';
      }
      case 'funding': {
        const parts: string[] = [];
        if (s.funding_last_round_series) parts.push(String(s.funding_last_round_series));
        if (s.funding_last_round_year != null && Number.isFinite(s.funding_last_round_year)) {
          parts.push(String(s.funding_last_round_year));
        }
        const total = this._formatUsd(s.funding_total_usd ?? null);
        if (total) parts.push(total);
        return parts.join(' · ');
      }
      case 'hiring': {
        if (!s.is_hiring) return '';
        const n = s.open_positions_count;
        if (n != null && Number.isFinite(n) && (n as number) > 0) {
          return `${n} open ${(n as number) === 1 ? 'role' : 'roles'}`;
        }
        return 'Hiring';
      }
      case 'outcome': {
        const parsed = this._parseAcquired(s.status_note ?? null);
        return parsed ?? 'Acquired';
      }
      case 'compact':
      default:
        return '';
    }
  }

  private _shouldShowAcquiredStamp(s: Startup): boolean {
    if (this.variant === 'compact') return false;
    if (this.variant === 'outcome') return true;
    if (this.variant === 'default' && s.company_status === 'acquired') return true;
    return false;
  }

  private _shouldShowPhoto(s: Startup): boolean {
    if (this.variant === 'compact') return false;
    const photo = s.photo_gallery && s.photo_gallery.length > 0 ? s.photo_gallery[0] : '';
    return Boolean(photo);
  }

  private _shouldShowStage(s: Startup): boolean {
    if (this.variant === 'compact') return false;
    return Boolean(s.stage);
  }

  private _buildAriaLabel(s: Startup): string {
    const parts: string[] = [String(s.name ?? '')];
    const sector = this._sectorLabel(s.sector as string | null | undefined);
    if (sector) parts.push(sector);
    if (s.stage) parts.push(this._stageLabel(s.stage as string | null | undefined));
    if (s.city) parts.push(`in ${s.city}`);
    if (s.company_status === 'acquired') parts.push('— acquired');
    return parts.join(', ');
  }

  // ----------------------------------------------------------
  // Events
  // ----------------------------------------------------------

  private _emitSelect(slug: string): void {
    this.dispatchEvent(new CustomEvent('startup-select', {
      detail: { slug },
      bubbles: true,
      composed: true,
    }));
  }

  private _onClick = (e: Event): void => {
    const slug = this.startup?.slug;
    if (!slug) return;
    e.preventDefault();
    this._emitSelect(String(slug));
  };

  private _onKeydown = (e: KeyboardEvent): void => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    const slug = this.startup?.slug;
    if (!slug) return;
    e.preventDefault();
    this._emitSelect(String(slug));
  };

  // ----------------------------------------------------------
  // Render
  // ----------------------------------------------------------

  render() {
    const s = this.startup;
    if (!s || typeof s !== 'object') return nothing;
    const slug = typeof s.slug === 'string' ? s.slug : '';
    const name = typeof s.name === 'string' ? s.name : '';
    if (!slug || !name) return nothing;

    const sectorRaw = (s.sector as string | null | undefined) ?? '';
    const sectorLabel = this._sectorLabel(sectorRaw);
    const stageLabel  = this._stageLabel(s.stage as string | null | undefined);
    const isVerified  = s.verification_status === 'verified';

    const showPhoto      = this._shouldShowPhoto(s);
    const showStage      = this._shouldShowStage(s);
    const showAcquired   = this._shouldShowAcquiredStamp(s);
    const isDefaultVariant = this.variant === 'default';
    // For non-default, non-compact variants we keep the legacy single signal
    // line. The default variant gets a richer description + meta row instead.
    const showSignalLine = this.variant !== 'compact' && !isDefaultVariant;
    const signal         = showSignalLine ? this._resolveSignal(s) : '';

    // Default-variant data
    const description    = isDefaultVariant && typeof s.description === 'string'
      ? s.description.trim()
      : '';
    // Suppress $0 — it carries no signal and clutters bootstrapped cards.
    const fundingTotal   = isDefaultVariant && typeof s.funding_total_usd === 'number' && s.funding_total_usd > 0
      ? this._formatUsd(s.funding_total_usd)
      : '';
    const hiringActive   = isDefaultVariant && s.is_hiring === true;
    const hiringCount    = hiringActive && typeof s.open_positions_count === 'number' && s.open_positions_count > 0
      ? s.open_positions_count
      : null;
    const hiringLabel    = hiringActive
      ? (hiringCount != null ? `${hiringCount} ${hiringCount === 1 ? 'role' : 'roles'}` : 'Hiring')
      : '';
    const cityLabel      = isDefaultVariant && typeof s.city === 'string' && s.city ? s.city : '';
    const showMetaRow    = isDefaultVariant && (cityLabel || fundingTotal || hiringLabel);

    const photoUrl = showPhoto && s.photo_gallery && s.photo_gallery.length > 0
      ? String(s.photo_gallery[0])
      : '';

    const rawLogoUrl = typeof s.logo_url === 'string' && s.logo_url ? s.logo_url : '';
    const logoUrl = this._logoFailed ? '' : rawLogoUrl;

    return html`
      <a
        class="card"
        role="link"
        tabindex="0"
        aria-label=${this._buildAriaLabel(s)}
        @click=${this._onClick}
        @keydown=${this._onKeydown}
      >
        ${photoUrl ? html`
          <div class="photo">
            <img src=${photoUrl} alt="" loading="lazy" />
          </div>
        ` : nothing}

        <div class="header">
          ${logoUrl ? html`
            <div class="logo">
              <img src=${logoUrl} alt="" loading="lazy" @error=${this._onLogoError} />
            </div>
          ` : html`
            <div
              class="monogram"
              data-sector=${sectorRaw || nothing}
              aria-hidden="true"
            >${this._monogramChar(name)}</div>
          `}

          <div class="text">
            <div class="name-row">
              <span class="name" title=${name}>${name}</span>
              ${isVerified ? html`
                <span
                  class="verified"
                  role="img"
                  aria-label="Verified profile"
                  title="Verified profile"
                >✓</span>
              ` : nothing}
            </div>

            <ul class="chips" role="list">
              ${sectorLabel ? html`
                <li
                  class="chip chip--sector"
                  aria-label=${`Sector: ${sectorLabel}`}
                >${sectorLabel}</li>
              ` : nothing}
              ${showStage && stageLabel ? html`
                <li
                  class="chip chip--stage"
                  aria-label=${`Stage: ${stageLabel}`}
                >${stageLabel}</li>
              ` : nothing}
            </ul>
          </div>
        </div>

        ${showSignalLine && signal ? html`
          <p class="signal">${signal}</p>
        ` : nothing}

        ${isDefaultVariant && description ? html`
          <p class="description">${description}</p>
        ` : nothing}

        ${showMetaRow ? html`
          <div class="meta-row" aria-label="Company signals">
            ${cityLabel ? html`
              <span class="city" title=${cityLabel}>
                <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <path d="M6 1.25a3.5 3.5 0 0 0-3.5 3.5c0 2.625 3.5 6 3.5 6s3.5-3.375 3.5-6A3.5 3.5 0 0 0 6 1.25Zm0 4.875A1.375 1.375 0 1 1 6 3.375a1.375 1.375 0 0 1 0 2.75Z" fill="currentColor"/>
                </svg>
                <span>${cityLabel}</span>
              </span>
            ` : nothing}
            ${cityLabel && fundingTotal ? html`<span class="meta-sep" aria-hidden="true">·</span>` : nothing}
            ${fundingTotal ? html`<span class="funding" aria-label=${`Total funding: ${fundingTotal}`}>${fundingTotal}</span>` : nothing}
            ${(cityLabel || fundingTotal) && hiringLabel ? html`<span class="meta-sep" aria-hidden="true">·</span>` : nothing}
            ${hiringLabel ? html`<span class="hiring" aria-label=${`Hiring: ${hiringLabel}`}>${hiringLabel}</span>` : nothing}
          </div>
        ` : nothing}

        ${showAcquired ? html`
          <span class="acquired-stamp" aria-label="Acquired company">Acquired</span>
        ` : nothing}
      </a>
    `;
  }
}

customElements.define('hackathon-startup-card', HackathonStartupCard);
