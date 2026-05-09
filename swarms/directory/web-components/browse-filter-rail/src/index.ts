import { LitElement, html, css, nothing } from 'alera--shared-js--lit';

/**
 * <browse-filter-rail>
 *
 * Filter rail for the Directory browse page. Vertical rail on desktop;
 * collapses to a top "Filter" pill + bottom sheet on mobile.
 *
 * Filter shape mirrors a subset of `ListStartupsInput` from the
 * /hackathon/api/api lib (we re-declare the relevant types locally to
 * avoid coupling on the api lib at compile time):
 *
 *   {
 *     sector?:         StartupSector[];
 *     stage?:          StartupStage[];
 *     employees?:      StartupEmployeesBucket[];
 *     funding_min_usd?: number;
 *     funding_max_usd?: number;
 *     is_hiring?:      true;
 *     has_photo?:      true;
 *     claimed_only?:   true;
 *     city?:           string;
 *     company_status?: StartupCompanyStatus[];
 *   }
 *
 * Empty / off / default values are OMITTED from the emitted object so
 * the api default behavior takes over.
 *
 * On every change, emits `filter-change` with `{ filter: object }`
 * — the FULL new filter object, not a delta.
 */

type StartupSector =
  | 'b2b-software'
  | 'bio-medtech'
  | 'consumer'
  | 'energy'
  | 'fintech'
  | 'marketplaces'
  | 'security';

type StartupStage =
  | 'bootstrapped'
  | 'pre-seed'
  | 'seed'
  | 'series-a'
  | 'series-b'
  | 'series-c'
  | 'series-d-plus';

type StartupEmployeesBucket =
  | '2-10'
  | '11-50'
  | '51-200'
  | '201-500'
  | '501-1000'
  | '1000-5000';

type StartupCompanyStatus = 'active' | 'acquired' | 'shutdown';

interface FilterValue {
  sector?:           StartupSector[];
  stage?:            StartupStage[];
  employees?:        StartupEmployeesBucket[];
  funding_min_usd?:  number;
  funding_max_usd?:  number;
  is_hiring?:        true;
  has_photo?:        true;
  claimed_only?:     true;
  city?:             string;
  company_status?:   StartupCompanyStatus[];
  [key: string]: unknown;
}

const SECTORS: { value: StartupSector; label: string }[] = [
  { value: 'b2b-software',  label: 'B2B Software' },
  { value: 'bio-medtech',   label: 'Bio-Medtech' },
  { value: 'consumer',      label: 'Consumer' },
  { value: 'energy',        label: 'Energy' },
  { value: 'fintech',       label: 'Fintech' },
  { value: 'marketplaces',  label: 'Marketplaces' },
  { value: 'security',      label: 'Security' },
];

const STAGES: { value: StartupStage; label: string }[] = [
  { value: 'bootstrapped',   label: 'Bootstrapped' },
  { value: 'pre-seed',       label: 'Pre-seed' },
  { value: 'seed',           label: 'Seed' },
  { value: 'series-a',       label: 'Series A' },
  { value: 'series-b',       label: 'Series B' },
  { value: 'series-c',       label: 'Series C' },
  { value: 'series-d-plus',  label: 'Series D+' },
];

const EMPLOYEE_BUCKETS: { value: StartupEmployeesBucket; label: string }[] = [
  { value: '2-10',       label: '2–10' },
  { value: '11-50',      label: '11–50' },
  { value: '51-200',     label: '51–200' },
  { value: '201-500',    label: '201–500' },
  { value: '501-1000',   label: '501–1000' },
  { value: '1000-5000',  label: '1000–5000' },
];

const STATUSES: { value: StartupCompanyStatus; label: string }[] = [
  { value: 'active',    label: 'Active' },
  { value: 'acquired',  label: 'Acquired' },
  { value: 'shutdown',  label: 'Shutdown' },
];

// Curated city allowlist — the six clusters from the magazine architecture.
// Display labels match the messy raw `city` column verbatim so the api's
// case-insensitive equality match hits.
const CITY_ALLOWLIST = [
  'Salt Lake City',
  'Lehi',
  'Provo',
  'Park City',
  'Ogden',
  'St. George',
];

function toggleInArray<T>(arr: T[] | undefined, value: T): T[] {
  if (!arr || arr.length === 0) return [value];
  return arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];
}

function nonNegativeIntOrUndefined(raw: string): number | undefined {
  if (raw === '' || raw == null) return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.floor(n);
}

export class BrowseFilterRail extends LitElement {
  static properties = {
    value:           { type: Object },
    _statusOpen:     { type: Boolean, state: true },
    _sheetOpen:      { type: Boolean, state: true },
    _cityInput:      { type: String, state: true },
  };

  declare value: FilterValue;
  declare _statusOpen: boolean;
  declare _sheetOpen: boolean;
  declare _cityInput: string;

  constructor() {
    super();
    this.value = {};
    this._statusOpen = false;
    this._sheetOpen = false;
    this._cityInput = '';
  }

  static styles = css`
    :host {
      --browse-filter-rail-bg:                 var(--bg-elevated, #2f3d5a);
      --browse-filter-rail-border:             1px solid var(--border, #374355);
      --browse-filter-rail-radius:             12px;
      --browse-filter-rail-padding:            20px;
      --browse-filter-rail-section-gap:        24px;
      --browse-filter-rail-text-color:         var(--text, #ffffff);

      --browse-filter-rail-label-color:        var(--text-muted, #a8b2d1);
      --browse-filter-rail-label-size:         0.7rem;
      --browse-filter-rail-label-tracking:     0.15em;

      --browse-filter-rail-chip-bg:            var(--bg, #0d192d);
      --browse-filter-rail-chip-color:         var(--text, #ffffff);
      --browse-filter-rail-chip-border:        1px solid var(--border, #374355);
      --browse-filter-rail-chip-radius:        9999px;
      --browse-filter-rail-chip-padding:       6px 12px;
      --browse-filter-rail-chip-size:          0.78rem;
      --browse-filter-rail-chip-weight:        600;
      --browse-filter-rail-chip-tracking:      0.05em;
      --browse-filter-rail-chip-gap:           6px;

      --browse-filter-rail-chip-active-bg:     var(--brand-green, #11df81);
      --browse-filter-rail-chip-active-color:  var(--bg, #0d192d);
      --browse-filter-rail-chip-active-border: 1px solid var(--brand-green, #11df81);

      --browse-filter-rail-input-bg:           var(--input-bg, #242d3d);
      --browse-filter-rail-input-color:        var(--text, #ffffff);
      --browse-filter-rail-input-border:       1px solid var(--border, #374355);
      --browse-filter-rail-input-radius:       8px;
      --browse-filter-rail-input-padding:      8px 12px;
      --browse-filter-rail-input-size:         0.9rem;

      --browse-filter-rail-toggle-track-bg:    var(--bg, #0d192d);
      --browse-filter-rail-toggle-track-on-bg: var(--brand-green, #11df81);
      --browse-filter-rail-toggle-knob-bg:     #ffffff;

      --browse-filter-rail-clear-color:        var(--text-muted, #a8b2d1);
      --browse-filter-rail-clear-hover-color:  var(--accent-amber, #E5A11A);

      --browse-filter-rail-sheet-bg:           var(--bg, #0d192d);
      --browse-filter-rail-sheet-handle-bg:    var(--border, #374355);

      display: block;
      width: 100%;
      color: var(--browse-filter-rail-text-color);
      font-family: inherit;
    }

    /* ---- Desktop rail ---- */
    .rail {
      display: flex;
      flex-direction: column;
      gap: var(--browse-filter-rail-section-gap);
      background: var(--browse-filter-rail-bg);
      border: var(--browse-filter-rail-border);
      border-radius: var(--browse-filter-rail-radius);
      padding: var(--browse-filter-rail-padding);
      box-sizing: border-box;
    }

    @media (max-width: 767px) {
      .rail {
        display: none;
      }
    }

    /* ---- Mobile trigger + sheet ---- */
    .mobile-trigger {
      display: none;
      align-items: center;
      gap: 8px;
      padding: 10px 18px;
      background: var(--bg-elevated, #2f3d5a);
      color: var(--text, #ffffff);
      border: 1px solid var(--border, #374355);
      border-radius: 9999px;
      font: inherit;
      font-weight: 700;
      font-size: 0.875rem;
      cursor: pointer;
    }

    .mobile-trigger .badge {
      background: var(--brand-green, #11df81);
      color: var(--bg, #0d192d);
      font-size: 0.7rem;
      font-weight: 800;
      padding: 1px 7px;
      border-radius: 9999px;
      line-height: 1.5;
    }

    @media (max-width: 767px) {
      .mobile-trigger {
        display: inline-flex;
      }
    }

    .scrim {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.55);
      z-index: 100;
    }

    .scrim[data-open="true"] {
      display: block;
    }

    .sheet {
      display: none;
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      max-height: 86vh;
      background: var(--browse-filter-rail-sheet-bg);
      border-top-left-radius: 18px;
      border-top-right-radius: 18px;
      box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.5);
      z-index: 101;
      flex-direction: column;
    }

    .sheet[data-open="true"] {
      display: flex;
    }

    .sheet-handle {
      width: 36px;
      height: 4px;
      border-radius: 999px;
      background: var(--browse-filter-rail-sheet-handle-bg);
      margin: 10px auto 4px;
    }

    .sheet-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 18px 4px;
    }

    .sheet-title {
      color: var(--browse-filter-rail-text-color);
      font-size: 0.95rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }

    .sheet-close {
      background: transparent;
      color: var(--browse-filter-rail-clear-color);
      border: none;
      font: inherit;
      font-size: 0.85rem;
      cursor: pointer;
      padding: 8px;
    }

    .sheet-body {
      padding: 12px 18px 24px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: var(--browse-filter-rail-section-gap);
    }

    /* ---- Sections ---- */
    .section {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .section-label {
      color: var(--browse-filter-rail-label-color);
      font-size: var(--browse-filter-rail-label-size);
      letter-spacing: var(--browse-filter-rail-label-tracking);
      text-transform: uppercase;
      font-weight: 700;
    }

    .chip-group {
      display: flex;
      flex-wrap: wrap;
      gap: var(--browse-filter-rail-chip-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      background: var(--browse-filter-rail-chip-bg);
      color: var(--browse-filter-rail-chip-color);
      border: var(--browse-filter-rail-chip-border);
      border-radius: var(--browse-filter-rail-chip-radius);
      padding: var(--browse-filter-rail-chip-padding);
      font-size: var(--browse-filter-rail-chip-size);
      font-weight: var(--browse-filter-rail-chip-weight);
      letter-spacing: var(--browse-filter-rail-chip-tracking);
      line-height: 1.2;
      cursor: pointer;
      font-family: inherit;
    }

    .chip[aria-pressed="true"] {
      background: var(--browse-filter-rail-chip-active-bg);
      color: var(--browse-filter-rail-chip-active-color);
      border: var(--browse-filter-rail-chip-active-border);
    }

    .chip:focus-visible {
      outline: 2px solid var(--brand-green, #11df81);
      outline-offset: 2px;
    }

    /* ---- Funding range inputs ---- */
    .range-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .range-input {
      flex: 1 1 0;
      min-width: 0;
      background: var(--browse-filter-rail-input-bg);
      color: var(--browse-filter-rail-input-color);
      border: var(--browse-filter-rail-input-border);
      border-radius: var(--browse-filter-rail-input-radius);
      padding: var(--browse-filter-rail-input-padding);
      font-size: var(--browse-filter-rail-input-size);
      font-family: inherit;
    }

    .range-sep {
      color: var(--browse-filter-rail-label-color);
      font-size: 0.85rem;
    }

    .hint {
      color: var(--browse-filter-rail-label-color);
      font-size: 0.7rem;
      font-style: italic;
    }

    /* ---- City input ---- */
    .city-input {
      background: var(--browse-filter-rail-input-bg);
      color: var(--browse-filter-rail-input-color);
      border: var(--browse-filter-rail-input-border);
      border-radius: var(--browse-filter-rail-input-radius);
      padding: var(--browse-filter-rail-input-padding);
      font-size: var(--browse-filter-rail-input-size);
      font-family: inherit;
      width: 100%;
      box-sizing: border-box;
    }

    /* ---- Toggles ---- */
    .toggle-row {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .toggle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      cursor: pointer;
      user-select: none;
      font-size: 0.9rem;
    }

    .toggle-track {
      flex: 0 0 auto;
      width: 36px;
      height: 20px;
      border-radius: 9999px;
      background: var(--browse-filter-rail-toggle-track-bg);
      border: 1px solid var(--border, #374355);
      position: relative;
      transition: background 0.15s ease;
    }

    .toggle input {
      position: absolute;
      opacity: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      cursor: pointer;
    }

    .toggle input:checked + .toggle-track {
      background: var(--browse-filter-rail-toggle-track-on-bg);
      border-color: var(--browse-filter-rail-toggle-track-on-bg);
    }

    .toggle-knob {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: var(--browse-filter-rail-toggle-knob-bg);
      transition: transform 0.15s ease;
    }

    .toggle input:checked + .toggle-track .toggle-knob {
      transform: translateX(16px);
    }

    .toggle input:focus-visible + .toggle-track {
      outline: 2px solid var(--brand-green, #11df81);
      outline-offset: 2px;
    }

    /* ---- Status section ---- */
    .status-summary {
      cursor: pointer;
      list-style: none;
      display: flex;
      align-items: center;
      gap: 6px;
      color: var(--browse-filter-rail-label-color);
      font-size: var(--browse-filter-rail-label-size);
      letter-spacing: var(--browse-filter-rail-label-tracking);
      text-transform: uppercase;
      font-weight: 700;
    }

    .status-summary::-webkit-details-marker {
      display: none;
    }

    .status-summary::after {
      content: "▾";
      font-size: 0.7rem;
      color: var(--browse-filter-rail-label-color);
      transition: transform 0.15s ease;
    }

    details[open] > .status-summary::after {
      transform: rotate(180deg);
    }

    /* ---- Clear all ---- */
    .clear-all {
      align-self: flex-start;
      background: transparent;
      color: var(--browse-filter-rail-clear-color);
      border: none;
      padding: 0;
      cursor: pointer;
      font: inherit;
      font-size: 0.8rem;
      text-decoration: underline;
    }

    .clear-all:hover {
      color: var(--browse-filter-rail-clear-hover-color);
    }
  `;

  // ----------------------------------------------------------
  // Lifecycle
  // ----------------------------------------------------------

  updated(changedProps: Map<string, unknown>): void {
    if (changedProps.has('value')) {
      const incomingCity = typeof this.value?.city === 'string' ? this.value.city : '';
      // Only sync the input field when the value differs from what the user
      // currently has typed — avoids fighting the user's keystrokes.
      if (incomingCity !== this._cityInput) {
        this._cityInput = incomingCity;
      }
    }
  }

  // ----------------------------------------------------------
  // Helpers — assemble + emit a fresh filter object
  // ----------------------------------------------------------

  private _emit(next: FilterValue): void {
    // Strip empty arrays / undefined / falsy toggles so api defaults apply.
    const cleaned: FilterValue = {};
    if (next.sector && next.sector.length > 0)             cleaned.sector = next.sector;
    if (next.stage && next.stage.length > 0)               cleaned.stage = next.stage;
    if (next.employees && next.employees.length > 0)       cleaned.employees = next.employees;
    if (typeof next.funding_min_usd === 'number')          cleaned.funding_min_usd = next.funding_min_usd;
    if (typeof next.funding_max_usd === 'number')          cleaned.funding_max_usd = next.funding_max_usd;
    if (next.is_hiring === true)                           cleaned.is_hiring = true;
    if (next.has_photo === true)                           cleaned.has_photo = true;
    if (next.claimed_only === true)                        cleaned.claimed_only = true;
    if (typeof next.city === 'string' && next.city.trim()) cleaned.city = next.city.trim();
    if (next.company_status && next.company_status.length > 0) cleaned.company_status = next.company_status;

    this.dispatchEvent(new CustomEvent('filter-change', {
      detail: { filter: cleaned },
      bubbles: true,
      composed: true,
    }));
  }

  private _patch(patch: Partial<FilterValue>): FilterValue {
    return { ...this.value, ...patch };
  }

  // Sector / stage / employees toggles (chip groups)
  private _toggleSector = (e: Event): void => {
    const value = (e.currentTarget as HTMLElement).dataset.value as StartupSector;
    this._emit(this._patch({ sector: toggleInArray(this.value.sector, value) }));
  };

  private _toggleStage = (e: Event): void => {
    const value = (e.currentTarget as HTMLElement).dataset.value as StartupStage;
    this._emit(this._patch({ stage: toggleInArray(this.value.stage, value) }));
  };

  private _toggleEmployees = (e: Event): void => {
    const value = (e.currentTarget as HTMLElement).dataset.value as StartupEmployeesBucket;
    this._emit(this._patch({ employees: toggleInArray(this.value.employees, value) }));
  };

  private _toggleStatus = (e: Event): void => {
    const value = (e.currentTarget as HTMLElement).dataset.value as StartupCompanyStatus;
    this._emit(this._patch({ company_status: toggleInArray(this.value.company_status, value) }));
  };

  // Funding inputs
  private _onFundingMin = (e: Event): void => {
    const raw = (e.currentTarget as HTMLInputElement).value;
    this._emit(this._patch({ funding_min_usd: nonNegativeIntOrUndefined(raw) }));
  };

  private _onFundingMax = (e: Event): void => {
    const raw = (e.currentTarget as HTMLInputElement).value;
    this._emit(this._patch({ funding_max_usd: nonNegativeIntOrUndefined(raw) }));
  };

  // City typed input (autocomplete via <datalist>)
  private _onCityInput = (e: Event): void => {
    const raw = (e.currentTarget as HTMLInputElement).value;
    this._cityInput = raw;
  };

  private _onCityChange = (e: Event): void => {
    // Only emit on commit (blur / Enter / datalist pick) so we don't
    // refetch on every keystroke.
    const raw = (e.currentTarget as HTMLInputElement).value;
    this._emit(this._patch({ city: raw }));
  };

  // Toggles
  private _onHiring = (e: Event): void => {
    const checked = (e.currentTarget as HTMLInputElement).checked;
    this._emit(this._patch({ is_hiring: checked ? true : undefined }));
  };

  private _onHasPhoto = (e: Event): void => {
    const checked = (e.currentTarget as HTMLInputElement).checked;
    this._emit(this._patch({ has_photo: checked ? true : undefined }));
  };

  private _onClaimedOnly = (e: Event): void => {
    const checked = (e.currentTarget as HTMLInputElement).checked;
    this._emit(this._patch({ claimed_only: checked ? true : undefined }));
  };

  private _onClearAll = (): void => {
    this._cityInput = '';
    this._emit({});
  };

  private _toggleSheet = (open: boolean): void => {
    this._sheetOpen = open;
  };

  // ----------------------------------------------------------
  // Computed: count of active filters (for mobile badge)
  // ----------------------------------------------------------

  private _activeCount(): number {
    let n = 0;
    if (this.value.sector && this.value.sector.length > 0) n++;
    if (this.value.stage && this.value.stage.length > 0) n++;
    if (this.value.employees && this.value.employees.length > 0) n++;
    if (typeof this.value.funding_min_usd === 'number') n++;
    if (typeof this.value.funding_max_usd === 'number') n++;
    if (this.value.is_hiring === true) n++;
    if (this.value.has_photo === true) n++;
    if (this.value.claimed_only === true) n++;
    if (typeof this.value.city === 'string' && this.value.city.trim()) n++;
    if (this.value.company_status && this.value.company_status.length > 0) n++;
    return n;
  }

  // ----------------------------------------------------------
  // Render
  // ----------------------------------------------------------

  private _renderSections() {
    const v = this.value;

    return html`
      <div class="section">
        <span class="section-label">Sector</span>
        <ul class="chip-group" role="list">
          ${SECTORS.map((s) => html`
            <li>
              <button
                class="chip"
                type="button"
                role="checkbox"
                aria-pressed=${v.sector?.includes(s.value) ? 'true' : 'false'}
                aria-checked=${v.sector?.includes(s.value) ? 'true' : 'false'}
                data-value=${s.value}
                @click=${this._toggleSector}
              >${s.label}</button>
            </li>
          `)}
        </ul>
      </div>

      <div class="section">
        <span class="section-label">Stage</span>
        <ul class="chip-group" role="list">
          ${STAGES.map((s) => html`
            <li>
              <button
                class="chip"
                type="button"
                role="checkbox"
                aria-pressed=${v.stage?.includes(s.value) ? 'true' : 'false'}
                aria-checked=${v.stage?.includes(s.value) ? 'true' : 'false'}
                data-value=${s.value}
                @click=${this._toggleStage}
              >${s.label}</button>
            </li>
          `)}
        </ul>
      </div>

      <div class="section">
        <span class="section-label">Funding raised (USD)</span>
        <div class="range-row">
          <input
            class="range-input"
            type="number"
            inputmode="numeric"
            min="0"
            placeholder="Min"
            aria-label="Minimum funding in USD"
            .value=${typeof v.funding_min_usd === 'number' ? String(v.funding_min_usd) : ''}
            @change=${this._onFundingMin}
          />
          <span class="range-sep">–</span>
          <input
            class="range-input"
            type="number"
            inputmode="numeric"
            min="0"
            placeholder="Max"
            aria-label="Maximum funding in USD"
            .value=${typeof v.funding_max_usd === 'number' ? String(v.funding_max_usd) : ''}
            @change=${this._onFundingMax}
          />
        </div>
        <span class="hint">Whole dollars. Leave blank for no bound.</span>
      </div>

      <div class="section">
        <span class="section-label">Employees</span>
        <ul class="chip-group" role="list">
          ${EMPLOYEE_BUCKETS.map((b) => html`
            <li>
              <button
                class="chip"
                type="button"
                role="checkbox"
                aria-pressed=${v.employees?.includes(b.value) ? 'true' : 'false'}
                aria-checked=${v.employees?.includes(b.value) ? 'true' : 'false'}
                data-value=${b.value}
                @click=${this._toggleEmployees}
              >${b.label}</button>
            </li>
          `)}
        </ul>
      </div>

      <div class="section">
        <label class="section-label" for="browse-filter-rail-city">City</label>
        <input
          id="browse-filter-rail-city"
          class="city-input"
          type="text"
          list="browse-filter-rail-city-list"
          autocomplete="off"
          placeholder="e.g. Salt Lake City"
          .value=${this._cityInput}
          @input=${this._onCityInput}
          @change=${this._onCityChange}
        />
        <datalist id="browse-filter-rail-city-list">
          ${CITY_ALLOWLIST.map((city) => html`<option value=${city}></option>`)}
        </datalist>
      </div>

      <div class="section">
        <span class="section-label">Signals</span>
        <div class="toggle-row">
          <label class="toggle">
            <span>Hiring</span>
            <span style="position: relative; display: inline-block;">
              <input
                type="checkbox"
                .checked=${v.is_hiring === true}
                @change=${this._onHiring}
                aria-label="Hiring only"
              />
              <span class="toggle-track"><span class="toggle-knob"></span></span>
            </span>
          </label>

          <label class="toggle">
            <span>Has photo</span>
            <span style="position: relative; display: inline-block;">
              <input
                type="checkbox"
                .checked=${v.has_photo === true}
                @change=${this._onHasPhoto}
                aria-label="Has photo only"
              />
              <span class="toggle-track"><span class="toggle-knob"></span></span>
            </span>
          </label>

          <label class="toggle">
            <span>Claimed only</span>
            <span style="position: relative; display: inline-block;">
              <input
                type="checkbox"
                .checked=${v.claimed_only === true}
                @change=${this._onClaimedOnly}
                aria-label="Claimed startups only"
              />
              <span class="toggle-track"><span class="toggle-knob"></span></span>
            </span>
          </label>
        </div>
      </div>

      <details
        class="section"
        ?open=${this._statusOpen || (v.company_status && v.company_status.length > 0)}
        @toggle=${(e: Event) => { this._statusOpen = (e.currentTarget as HTMLDetailsElement).open; }}
      >
        <summary class="status-summary">Company status</summary>
        <ul class="chip-group" role="list" style="margin-top: 10px;">
          ${STATUSES.map((s) => html`
            <li>
              <button
                class="chip"
                type="button"
                role="checkbox"
                aria-pressed=${v.company_status?.includes(s.value) ? 'true' : 'false'}
                aria-checked=${v.company_status?.includes(s.value) ? 'true' : 'false'}
                data-value=${s.value}
                @click=${this._toggleStatus}
              >${s.label}</button>
            </li>
          `)}
        </ul>
        <span class="hint" style="margin-top: 8px;">
          Default is active only. Select to widen.
        </span>
      </details>

      <button
        class="clear-all"
        type="button"
        @click=${this._onClearAll}
      >Clear all filters</button>
    `;
  }

  render() {
    const activeCount = this._activeCount();

    return html`
      <button
        class="mobile-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-expanded=${this._sheetOpen ? 'true' : 'false'}
        @click=${() => this._toggleSheet(true)}
      >
        <span>Filter</span>
        ${activeCount > 0 ? html`<span class="badge">${activeCount}</span>` : nothing}
      </button>

      <aside class="rail" aria-label="Browse filters">
        ${this._renderSections()}
      </aside>

      <div class="scrim" data-open=${this._sheetOpen ? 'true' : 'false'} @click=${() => this._toggleSheet(false)}></div>
      <div
        class="sheet"
        data-open=${this._sheetOpen ? 'true' : 'false'}
        role="dialog"
        aria-modal="true"
        aria-label="Browse filters"
      >
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="sheet-header">
          <span class="sheet-title">Filters</span>
          <button class="sheet-close" type="button" @click=${() => this._toggleSheet(false)}>Done</button>
        </div>
        <div class="sheet-body">
          ${this._renderSections()}
        </div>
      </div>
    `;
  }
}

customElements.define('browse-filter-rail', BrowseFilterRail);
