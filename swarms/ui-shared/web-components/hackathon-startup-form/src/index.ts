// ============================================================
// hackathon-startup-form
// Reusable startup-data form for create + edit pages.
// Emits `submit` with { patch } — the host page owns the API call.
// ============================================================

import { LitElement, html, css, nothing } from 'alera--shared-js--lit';

// ------------------------------------------------------------
// Closed enums — mirrored from /hackathon/data-models/startup.
// Treat the data model as canonical; this duplicate exists because
// the parallel /hackathon/api/api JS lib may not be importable yet.
// ------------------------------------------------------------

export const SECTOR_OPTIONS = [
  'b2b-software',
  'bio-medtech',
  'consumer',
  'energy',
  'fintech',
  'marketplaces',
  'security',
] as const;

export const STAGE_OPTIONS = [
  'bootstrapped',
  'pre-seed',
  'seed',
  'series-a',
  'series-b',
  'series-c',
  'series-d-plus',
] as const;

export const EMPLOYEES_OPTIONS = [
  '2-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000-5000',
] as const;

/**
 * Closed enum of mixed-case display strings for the most recent
 * funding round. Mirrors the `funding_last_round_series` column on
 * /hackathon/data-models/startup. NOTE: these are display labels
 * (e.g. `'Series A'`) — distinct from the lowercased-hyphenated
 * `STAGE_OPTIONS` vocabulary above.
 */
export const FUNDING_LAST_ROUND_SERIES_OPTIONS = [
  'Bootstrapped',
  'Pre-seed',
  'Seed',
  'Series A',
  'Series B',
  'Series C',
  'Series D',
  'Series E+',
  'Acquired',
] as const;

export type Sector                 = typeof SECTOR_OPTIONS[number];
export type Stage                  = typeof STAGE_OPTIONS[number];
export type Employees              = typeof EMPLOYEES_OPTIONS[number];
export type FundingLastRoundSeries = typeof FUNDING_LAST_ROUND_SERIES_OPTIONS[number];

// ------------------------------------------------------------
// Types
// ------------------------------------------------------------

export type FormMode = 'create' | 'edit';

export interface StartupFormShape {
  // PK fields — disabled in edit mode
  name?: string;
  website?: string;

  // Free-text
  description?: string;
  linkedin_url?: string;

  // Address
  address?: string;
  street?: string;
  city?: string;
  state?: string;
  postal_code?: string;

  // Numeric
  founded_year?: number | null;

  // Closed enums
  sector?: Sector | '';
  stage?: Stage | '';
  employees?: Employees | '';

  // Booleans / hiring
  is_hiring?: boolean;
  job_postings_url?: string;

  // Enrichment / hiring count (edit-mode-only)
  open_positions_count?: number | null;

  // Funding panel (edit-mode-only)
  funding_last_round_series?: FundingLastRoundSeries | '';
  funding_last_round_year?: number | null;

  // Lists
  tags?: string[];
  photo_gallery?: string[];

  // Logo (edit-mode-only)
  logo_url?: string;

  // Allow extra unknown fields through without crashing.
  [key: string]: unknown;
}

/**
 * Async handler the host wires up to the upload routine
 * (e.g. api.startups.uploadAsset). Returns the served URL of the
 * uploaded asset.
 */
export type UploadHandler = (file: File) => Promise<string>;

// ------------------------------------------------------------
// Component
// ------------------------------------------------------------

const TEXT_FIELDS: Array<keyof StartupFormShape> = [
  'name',
  'website',
  'description',
  'linkedin_url',
  'address',
  'street',
  'city',
  'state',
  'postal_code',
  'founded_year',
  'sector',
  'stage',
  'employees',
  'is_hiring',
  'job_postings_url',
  'open_positions_count',
  'funding_last_round_series',
  'funding_last_round_year',
];

const URL_FIELDS = new Set<keyof StartupFormShape>(['website', 'linkedin_url', 'job_postings_url']);

/**
 * Whitelist of fields that may appear in an edit-mode patch sent to
 * `update-startup`. Mirrors the routine's `writableFields` map.
 * `name` and `website` are intentionally excluded — they're disabled
 * in the UI as PKs, but listing them here would also belt-and-brace
 * the diff path.
 *
 * Fields the routine does NOT accept (and which therefore must never
 * leak into a patch even if the diff sees them change): `id`, `slug`,
 * `created_at`, `updated_at`, `verification_status`, `source`,
 * `programs_attended`, `company_status`, `status_note`. Anything not
 * in this set is dropped.
 */
const EDIT_PATCH_WHITELIST: ReadonlySet<string> = new Set<string>([
  'description',
  'linkedin_url',
  'address',
  'street',
  'city',
  'state',
  'postal_code',
  'lat',
  'lng',
  'lat_lng_precision',
  'stage',
  'employees',
  'sector',
  'founded_year',
  'is_hiring',
  'job_postings_url',
  'logo_url',
  'photo_gallery',
  'tags',
  'employees_count',
  'open_positions_count',
  'funding_total_usd',
  'funding_last_round_series',
  'funding_last_round_year',
]);

/**
 * Save lifecycle state for the action row's inline feedback, driven
 * by the host page. The form itself does not call any API — the host
 * sets this in response to its own request lifecycle. Used to:
 *   - swap the submit button label to 'Saving…' and disable it,
 *   - render an inline 'Saved' / error message next to the buttons,
 *     so the user gets feedback at the point of click instead of
 *     having to scroll back up to a top-of-page banner.
 */
export type FormSaveState = 'idle' | 'saving' | 'saved' | 'error';

export class HackathonStartupForm extends LitElement {
  static properties = {
    mode:                 { type: String, reflect: true },
    startup:              { attribute: false },
    logoUploadHandler:    { attribute: false },
    photoUploadHandler:   { attribute: false },
    saveState:            { type: String, attribute: 'save-state' },
    saveMessage:          { type: String, attribute: 'save-message' },

    _values:    { state: true },
    _initial:   { state: true },
    _touched:   { state: true },
    _errors:    { state: true },
    _tagDraft:  { state: true },
    _logoUploading:  { state: true },
    _photoUploading: { state: true },
  };

  declare mode: FormMode;
  declare startup: StartupFormShape | null;
  declare logoUploadHandler: UploadHandler | null;
  declare photoUploadHandler: UploadHandler | null;
  declare saveState: FormSaveState;
  declare saveMessage: string;

  declare _values:    StartupFormShape;
  declare _initial:   StartupFormShape;
  declare _touched:   Record<string, boolean>;
  declare _errors:    Record<string, string>;
  declare _tagDraft:  string;
  declare _logoUploading:  boolean;
  declare _photoUploading: boolean;

  constructor() {
    super();
    this.mode = 'create';
    this.startup = null;
    this.logoUploadHandler = null;
    this.photoUploadHandler = null;
    this.saveState = 'idle';
    this.saveMessage = '';

    this._values   = this._blankValues();
    this._initial  = this._blankValues();
    this._touched  = {};
    this._errors   = {};
    this._tagDraft = '';
    this._logoUploading  = false;
    this._photoUploading = false;
  }

  private _blankValues(): StartupFormShape {
    return {
      name: '',
      website: '',
      description: '',
      linkedin_url: '',
      address: '',
      street: '',
      city: '',
      state: '',
      postal_code: '',
      founded_year: null,
      sector: '',
      stage: '',
      employees: '',
      is_hiring: false,
      job_postings_url: '',
      open_positions_count: null,
      funding_last_round_series: '',
      funding_last_round_year: null,
      tags: [],
      photo_gallery: [],
      logo_url: '',
    };
  }

  // ----------------------------------------------------------
  // Lifecycle
  // ----------------------------------------------------------

  updated(changed: Map<string, unknown>) {
    if (changed.has('startup') || changed.has('mode')) {
      this._hydrateFromStartup();
    }
  }

  private _hydrateFromStartup() {
    const blank = this._blankValues();
    const incoming = (this.startup ?? {}) as StartupFormShape;
    const merged: StartupFormShape = { ...blank };
    for (const key of Object.keys(blank)) {
      const v = (incoming as Record<string, unknown>)[key];
      if (v === undefined || v === null) continue;
      (merged as Record<string, unknown>)[key] = v;
    }
    // Defensive: nullable numeric fields should stay null when not set.
    if (incoming.founded_year === null || incoming.founded_year === undefined) {
      merged.founded_year = null;
    }
    if (incoming.open_positions_count === null || incoming.open_positions_count === undefined) {
      merged.open_positions_count = null;
    }
    if (incoming.funding_last_round_year === null || incoming.funding_last_round_year === undefined) {
      merged.funding_last_round_year = null;
    }
    // Tags / photo_gallery: clone arrays so we don't mutate caller data.
    merged.tags          = Array.isArray(incoming.tags) ? [...incoming.tags] : [];
    merged.photo_gallery = Array.isArray(incoming.photo_gallery) ? [...incoming.photo_gallery] : [];

    this._values  = merged;
    this._initial = JSON.parse(JSON.stringify(merged));
    this._touched = {};
    this._errors  = {};
  }

  // ----------------------------------------------------------
  // Field updates
  // ----------------------------------------------------------

  private _setField<K extends keyof StartupFormShape>(field: K, value: StartupFormShape[K]) {
    this._values = { ...this._values, [field]: value };
    // Live-clear error if user fixed it.
    if (this._errors[field as string]) {
      const e = { ...this._errors };
      delete e[field as string];
      this._errors = e;
    }
    // When the user starts editing again after a save/error, drop the
    // inline status so they aren't left looking at stale feedback.
    // (The host's top-of-page banner is governed separately.)
    if (this.saveState === 'saved' || this.saveState === 'error') {
      this.saveState = 'idle';
      this.saveMessage = '';
    }
  }

  private _markTouched(field: string) {
    if (!this._touched[field]) {
      this._touched = { ...this._touched, [field]: true };
    }
  }

  private _onTextInput(field: keyof StartupFormShape, e: Event) {
    const t = e.target as HTMLInputElement | HTMLTextAreaElement;
    this._setField(field, t.value as StartupFormShape[typeof field]);
  }

  private _onIntInput(field: keyof StartupFormShape, e: Event) {
    const t = e.target as HTMLInputElement;
    const raw = t.value.trim();
    if (raw === '') {
      this._setField(field, null as StartupFormShape[typeof field]);
      return;
    }
    const n = parseInt(raw, 10);
    this._setField(field, (Number.isNaN(n) ? null : n) as StartupFormShape[typeof field]);
  }

  private _onSelectChange(field: keyof StartupFormShape, e: Event) {
    const t = e.target as HTMLSelectElement;
    this._setField(field, t.value as StartupFormShape[typeof field]);
  }

  private _onBlur(field: string) {
    this._markTouched(field);
    this._normalizeUrlField(field);
    this._validateField(field);
  }

  /**
   * If the user typed a bare domain into a URL field (e.g. "linkpitch.io"),
   * silently prepend "https://" so they don't have to. Only triggers when:
   *   - the field is in URL_FIELDS,
   *   - the value is non-empty,
   *   - the value lacks any scheme (no leading `proto://`),
   *   - the shape looks domain-like (has a dot followed by a letter-only TLD).
   * Anything else (e.g. a single bare word like "linkpitch") falls through
   * to the validator's "must be a valid URL" message.
   */
  private _normalizeUrlField(field: string) {
    if (!URL_FIELDS.has(field as keyof StartupFormShape)) return;
    const cur = String((this._values as Record<string, unknown>)[field] ?? '').trim();
    if (!cur) return;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(cur)) return;
    if (/^[A-Za-z0-9][A-Za-z0-9.-]*\.[A-Za-z]{2,}(?:[/?#].*)?$/.test(cur)) {
      this._setField(
        field as keyof StartupFormShape,
        ('https://' + cur) as StartupFormShape[keyof StartupFormShape],
      );
    }
  }

  private _onToggleHiring(e: Event) {
    const t = e.target as HTMLInputElement;
    this._setField('is_hiring', t.checked);
    if (!t.checked) {
      // Clear the URL error if hiding the field.
      if (this._errors['job_postings_url']) {
        const e2 = { ...this._errors };
        delete e2['job_postings_url'];
        this._errors = e2;
      }
    }
  }

  // ----------------------------------------------------------
  // Tags (chip input)
  // ----------------------------------------------------------

  private _onTagDraftInput(e: Event) {
    this._tagDraft = (e.target as HTMLInputElement).value;
  }

  private _onTagKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      this._commitTagDraft();
    } else if (e.key === 'Backspace' && this._tagDraft === '') {
      const tags = this._values.tags ?? [];
      if (tags.length > 0) {
        this._setField('tags', tags.slice(0, -1));
      }
    }
  }

  private _commitTagDraft() {
    const raw = this._tagDraft.trim().replace(/,$/, '').trim();
    if (!raw) return;
    const tags = this._values.tags ?? [];
    if (tags.includes(raw)) {
      this._tagDraft = '';
      return;
    }
    this._setField('tags', [...tags, raw]);
    this._tagDraft = '';
  }

  private _removeTag(tag: string) {
    const tags = this._values.tags ?? [];
    this._setField('tags', tags.filter(t => t !== tag));
  }

  // ----------------------------------------------------------
  // Logo upload (edit mode)
  // ----------------------------------------------------------

  private async _onLogoFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // allow re-selecting the same file
    if (!file) return;
    if (!this.logoUploadHandler) {
      this._dispatch('error', { message: 'No logo upload handler configured on the form.' });
      return;
    }
    this._logoUploading = true;
    try {
      const url = await this.logoUploadHandler(file);
      this._setField('logo_url', url);
      this._dispatch('logo-change', { url });
    } catch (err) {
      const message = (err as Error)?.message || 'Logo upload failed.';
      this._dispatch('error', { message });
    } finally {
      this._logoUploading = false;
    }
  }

  private _onRemoveLogo() {
    this._setField('logo_url', '');
    this._dispatch('logo-change', { url: '' });
  }

  // ----------------------------------------------------------
  // Photo gallery (edit mode)
  // ----------------------------------------------------------

  private async _uploadPhotoFiles(files: FileList | File[]) {
    if (!this.photoUploadHandler) {
      this._dispatch('error', { message: 'No photo upload handler configured on the form.' });
      return;
    }
    this._photoUploading = true;
    try {
      for (const file of Array.from(files)) {
        try {
          const url = await this.photoUploadHandler(file);
          const gallery = this._values.photo_gallery ?? [];
          this._setField('photo_gallery', [...gallery, url]);
          this._dispatch('photo-add', { url });
        } catch (err) {
          const message = (err as Error)?.message || 'Photo upload failed.';
          this._dispatch('error', { message });
        }
      }
    } finally {
      this._photoUploading = false;
    }
  }

  private _onPhotoFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const files = input.files;
    if (files && files.length > 0) {
      this._uploadPhotoFiles(files);
    }
    input.value = '';
  }

  private _onPhotoDrop(e: DragEvent) {
    e.preventDefault();
    const dz = this.shadowRoot?.querySelector('.dropzone');
    dz?.classList.remove('dragover');
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) this._uploadPhotoFiles(files);
  }

  private _onPhotoDragOver(e: DragEvent) {
    e.preventDefault();
    const dz = this.shadowRoot?.querySelector('.dropzone');
    dz?.classList.add('dragover');
  }

  private _onPhotoDragLeave() {
    const dz = this.shadowRoot?.querySelector('.dropzone');
    dz?.classList.remove('dragover');
  }

  private _removePhoto(url: string) {
    const gallery = this._values.photo_gallery ?? [];
    this._setField('photo_gallery', gallery.filter(u => u !== url));
    this._dispatch('photo-remove', { url });
  }

  // ----------------------------------------------------------
  // Validation
  // ----------------------------------------------------------

  private _validateField(field: string): string {
    const v = (this._values as Record<string, unknown>)[field];

    if (field === 'name') {
      if (!String(v ?? '').trim()) return 'Name is required.';
    }
    if (field === 'website') {
      const s = String(v ?? '').trim();
      if (!s) return 'Website is required.';
      if (!this._isValidUrl(s)) return 'Website must be a valid URL (https://...).';
    }
    if (URL_FIELDS.has(field as keyof StartupFormShape) && field !== 'website') {
      const s = String(v ?? '').trim();
      if (s && !this._isValidUrl(s)) return 'Must be a valid URL.';
    }
    if (field === 'job_postings_url' && this._values.is_hiring) {
      const s = String(v ?? '').trim();
      if (s && !this._isValidUrl(s)) return 'Must be a valid URL.';
    }
    if (field === 'sector') {
      const s = String(v ?? '');
      if (s && !SECTOR_OPTIONS.includes(s as Sector)) return 'Invalid sector.';
    }
    if (field === 'stage') {
      const s = String(v ?? '');
      if (s && !STAGE_OPTIONS.includes(s as Stage)) return 'Invalid stage.';
    }
    if (field === 'employees') {
      const s = String(v ?? '');
      if (s && !EMPLOYEES_OPTIONS.includes(s as Employees)) return 'Invalid employees range.';
    }
    if (field === 'founded_year' && v !== null && v !== undefined && v !== '') {
      const n = typeof v === 'number' ? v : parseInt(String(v), 10);
      const max = new Date().getFullYear() + 1;
      if (Number.isNaN(n) || n < 1900 || n > max) {
        return `Founded year must be between 1900 and ${max}.`;
      }
    }
    if (field === 'funding_last_round_year' && v !== null && v !== undefined && v !== '') {
      const n = typeof v === 'number' ? v : parseInt(String(v), 10);
      const max = new Date().getFullYear() + 1;
      if (Number.isNaN(n) || n < 1900 || n > max) {
        return `Last funding round year must be between 1900 and ${max}.`;
      }
    }
    if (field === 'open_positions_count' && v !== null && v !== undefined && v !== '') {
      const n = typeof v === 'number' ? v : parseInt(String(v), 10);
      if (Number.isNaN(n) || n < 0 || !Number.isInteger(n)) {
        return 'Open positions must be a whole number ≥ 0.';
      }
    }
    if (field === 'funding_last_round_series') {
      const s = String(v ?? '');
      if (s && !FUNDING_LAST_ROUND_SERIES_OPTIONS.includes(s as FundingLastRoundSeries)) {
        return 'Invalid funding round series.';
      }
    }

    // No error.
    if (this._errors[field]) {
      const e = { ...this._errors };
      delete e[field];
      this._errors = e;
    }
    return '';
  }

  private _isValidUrl(s: string): boolean {
    try {
      const u = new URL(s);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
      return false;
    }
  }

  private _validateAll(): boolean {
    const fields = [...TEXT_FIELDS] as string[];
    const errors: Record<string, string> = {};
    for (const f of fields) {
      const msg = this._computeError(f);
      if (msg) errors[f] = msg;
    }
    this._errors = errors;
    // Mark every field with an error as touched so messages render.
    const touched = { ...this._touched };
    for (const f of Object.keys(errors)) touched[f] = true;
    this._touched = touched;
    return Object.keys(errors).length === 0;
  }

  /** Pure error compute for a single field — used by submit. */
  private _computeError(field: string): string {
    // Reuse _validateField's logic but without mutating side-effects.
    // _validateField only mutates _errors when clearing — for compute we
    // accept the side-effect because it only ever clears.
    const before = this._errors[field];
    const msg = this._validateField(field);
    if (msg && msg !== before) {
      // We need to set it; do so via the regular path.
      this._errors = { ...this._errors, [field]: msg };
    }
    return msg;
  }

  // ----------------------------------------------------------
  // Submit / cancel
  // ----------------------------------------------------------

  private _onSubmit(e: Event) {
    e.preventDefault();
    // Normalize URL fields once more — covers the case where the user hits
    // Submit without ever blurring the field (e.g. presses Enter from a
    // sibling input, or auto-fill never triggers blur).
    for (const f of URL_FIELDS) this._normalizeUrlField(f as string);
    if (!this._validateAll()) {
      // Scroll to first error for usability.
      const firstErrorField = Object.keys(this._errors)[0];
      if (firstErrorField) {
        const el = this.shadowRoot?.querySelector(
          `[data-field="${firstErrorField}"]`,
        ) as HTMLElement | null;
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el?.focus?.();
      }
      return;
    }
    const patch = this._computePatch();
    this._dispatch('submit', { patch });
  }

  private _onCancel() {
    this._dispatch('cancel');
  }

  /**
   * Compute the patch:
   * - create mode: every populated field (truthy strings, non-null numbers,
   *   non-empty arrays, booleans only when true OR when explicitly toggled).
   * - edit mode: every field whose current value differs from the initial.
   *   For PKs (name, website) which are disabled, they'll never differ.
   */
  private _computePatch(): Record<string, unknown> {
    if (this.mode === 'edit') {
      return this._diffPatch();
    }
    return this._createPatch();
  }

  private _createPatch(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    const v = this._values;

    const setIfStr = (k: keyof StartupFormShape) => {
      const s = String((v as Record<string, unknown>)[k] ?? '').trim();
      if (s) out[k as string] = s;
    };

    setIfStr('name');
    setIfStr('website');
    setIfStr('description');
    setIfStr('linkedin_url');
    setIfStr('address');
    setIfStr('street');
    setIfStr('city');
    setIfStr('state');
    setIfStr('postal_code');

    if (typeof v.founded_year === 'number') out.founded_year = v.founded_year;
    if (v.sector)    out.sector    = v.sector;
    if (v.stage)     out.stage     = v.stage;
    if (v.employees) out.employees = v.employees;

    if (v.is_hiring) {
      out.is_hiring = true;
      const url = String(v.job_postings_url ?? '').trim();
      if (url) out.job_postings_url = url;
    }

    if (Array.isArray(v.tags) && v.tags.length > 0) out.tags = [...v.tags];
    return out;
  }

  private _diffPatch(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    const cur = this._values as Record<string, unknown>;
    const ini = this._initial as Record<string, unknown>;
    // Walk only the explicit whitelist of edit-mode-writable fields.
    // Anything outside the whitelist is dropped — even if the form
    // happens to hold a hydrated value for it (e.g. company_status,
    // verification_status, id, slug). This mirrors the update-startup
    // routine's writableFields map and protects against accidental
    // submission of admin/system-managed columns.
    for (const k of EDIT_PATCH_WHITELIST) {
      if (!this._deepEqual(cur[k], ini[k])) {
        out[k] = cur[k];
      }
    }
    return out;
  }

  private _deepEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (a === null || b === null) return a === b;
    if (typeof a !== typeof b) return false;
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (!this._deepEqual(a[i], b[i])) return false;
      }
      return true;
    }
    if (typeof a === 'object' && typeof b === 'object') {
      const ka = Object.keys(a as object);
      const kb = Object.keys(b as object);
      if (ka.length !== kb.length) return false;
      for (const k of ka) {
        if (!this._deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) {
          return false;
        }
      }
      return true;
    }
    return false;
  }

  // ----------------------------------------------------------
  // Events
  // ----------------------------------------------------------

  private _dispatch(name: string, detail: Record<string, unknown> = {}) {
    this.dispatchEvent(new CustomEvent(name, {
      detail,
      bubbles: true,
      composed: true,
    }));
  }

  // ----------------------------------------------------------
  // Render
  // ----------------------------------------------------------

  static styles = css`
    :host {
      /* Public theming surface. All defaults pull from the global
         hackathon theme tokens, with hard-coded fallbacks for safety. */
      --hackathon-startup-form-bg:           var(--bg-elevated, #2f3d5a);
      --hackathon-startup-form-card-bg:      rgba(255, 255, 255, 0.02);
      --hackathon-startup-form-border:       var(--border, #374355);
      --hackathon-startup-form-text:         var(--text, #ffffff);
      --hackathon-startup-form-text-muted:   var(--text-muted, #a8b2d1);
      --hackathon-startup-form-brand:        var(--brand-green, #11df81);
      --hackathon-startup-form-brand-light:  var(--brand-green-light, #A3F0AE);
      --hackathon-startup-form-brand-dark:   var(--brand-green-dark, #04813e);
      --hackathon-startup-form-input-bg:     var(--input-bg, #242d3d);
      --hackathon-startup-form-input-text:   var(--input-text-dark, #ffffff);
      --hackathon-startup-form-select-text:  #474747;
      --hackathon-startup-form-error:        #ff6b6b;
      --hackathon-startup-form-radius:       12px;
      --hackathon-startup-form-input-radius: 8px;
      --hackathon-startup-form-padding:      32px;
      --hackathon-startup-form-gap:          18px;
      --hackathon-startup-form-section-gap:  32px;
      --hackathon-startup-form-max-width:    760px;
      --hackathon-startup-form-font-size:    var(--font-size-base, 18px);
      --hackathon-startup-form-font-family:  var(--font-family-base, system-ui, -apple-system, sans-serif);

      display: block;
      color: var(--hackathon-startup-form-text);
      font-family: var(--hackathon-startup-form-font-family);
      font-size: var(--hackathon-startup-form-font-size);
    }

    form {
      max-width: var(--hackathon-startup-form-max-width);
      margin: 0 auto;
      background: var(--hackathon-startup-form-card-bg);
      border: 1px solid var(--hackathon-startup-form-border);
      border-radius: var(--hackathon-startup-form-radius);
      padding: var(--hackathon-startup-form-padding);
      box-sizing: border-box;
    }

    /* Section heading — all-caps, letter-spaced, brand green */
    .section-title {
      display: block;
      font-size: 0.85rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.15em;
      color: var(--hackathon-startup-form-brand);
      margin: 0 0 16px;
    }

    .section + .section {
      margin-top: var(--hackathon-startup-form-section-gap);
      padding-top: var(--hackathon-startup-form-section-gap);
      border-top: 1px solid var(--hackathon-startup-form-border);
    }

    .row {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--hackathon-startup-form-gap);
    }
    .row.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .row.full  { grid-template-columns: 1fr; }

    @media (max-width: 640px) {
      .row, .row.three { grid-template-columns: 1fr; }
      form { padding: 20px; }
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }

    label {
      font-size: 0.85rem;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: var(--hackathon-startup-form-text);
    }
    .required-star {
      color: #ff4040;
      margin-left: 2px;
      vertical-align: sub;
    }
    .hint {
      font-size: 0.8rem;
      color: var(--hackathon-startup-form-text-muted);
    }

    input[type='text'],
    input[type='url'],
    input[type='number'],
    input[type='email'],
    textarea,
    select {
      width: 100%;
      padding: 11px 14px;
      box-sizing: border-box;
      background: var(--hackathon-startup-form-input-bg);
      color: var(--hackathon-startup-form-input-text);
      border: 1px solid var(--hackathon-startup-form-border);
      border-radius: var(--hackathon-startup-form-input-radius);
      font-size: 1rem;
      font-family: inherit;
      outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    /* Per style guide: selects must use gray text on the OS-native
       dropdown. Keep the field background dark to match the form. */
    select {
      color: var(--hackathon-startup-form-select-text);
      appearance: none;
      background-image: linear-gradient(45deg, transparent 50%, var(--hackathon-startup-form-text-muted) 50%),
                        linear-gradient(135deg, var(--hackathon-startup-form-text-muted) 50%, transparent 50%);
      background-position: calc(100% - 18px) 50%, calc(100% - 13px) 50%;
      background-size: 5px 5px, 5px 5px;
      background-repeat: no-repeat;
      padding-right: 32px;
    }
    select option {
      background: var(--hackathon-startup-form-input-bg);
      color: var(--hackathon-startup-form-text);
    }

    textarea {
      min-height: 110px;
      resize: vertical;
      line-height: 1.5;
    }

    input:focus,
    textarea:focus,
    select:focus {
      border-color: var(--hackathon-startup-form-brand);
      box-shadow: 0 0 0 3px rgba(17, 223, 129, 0.18);
    }

    input::placeholder,
    textarea::placeholder {
      color: var(--hackathon-startup-form-text-muted);
      opacity: 0.6;
    }

    input:disabled,
    select:disabled,
    textarea:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .error[data-error] {
      border-color: var(--hackathon-startup-form-error);
    }
    .error-msg {
      font-size: 0.8rem;
      color: var(--hackathon-startup-form-error);
      min-height: 1em;
    }

    /* Toggle */
    .toggle {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      cursor: pointer;
      user-select: none;
    }
    .toggle input { position: absolute; opacity: 0; pointer-events: none; }
    .toggle-track {
      width: 44px;
      height: 24px;
      border-radius: 9999px;
      background: var(--hackathon-startup-form-input-bg);
      border: 1px solid var(--hackathon-startup-form-border);
      position: relative;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .toggle-thumb {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: var(--hackathon-startup-form-text-muted);
      transition: transform 0.15s ease, background 0.15s ease;
    }
    .toggle input:checked ~ .toggle-track {
      background: var(--hackathon-startup-form-brand);
      border-color: var(--hackathon-startup-form-brand);
    }
    .toggle input:checked ~ .toggle-track .toggle-thumb {
      transform: translateX(20px);
      background: #fff;
    }
    .toggle-label {
      font-size: 0.95rem;
      color: var(--hackathon-startup-form-text);
    }

    /* Tags */
    .tag-input {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      padding: 8px;
      background: var(--hackathon-startup-form-input-bg);
      border: 1px solid var(--hackathon-startup-form-border);
      border-radius: var(--hackathon-startup-form-input-radius);
      cursor: text;
    }
    .tag-input:focus-within {
      border-color: var(--hackathon-startup-form-brand);
      box-shadow: 0 0 0 3px rgba(17, 223, 129, 0.18);
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px 4px 12px;
      background: rgba(17, 223, 129, 0.16);
      border: 1px solid var(--hackathon-startup-form-brand);
      color: var(--hackathon-startup-form-text);
      border-radius: 9999px;
      font-size: 0.85rem;
      font-weight: 600;
      letter-spacing: 0.02em;
    }
    .chip button {
      background: none;
      border: none;
      color: inherit;
      cursor: pointer;
      font-size: 1rem;
      line-height: 1;
      padding: 0 2px;
      opacity: 0.85;
    }
    .chip button:hover { opacity: 1; color: var(--hackathon-startup-form-brand); }

    .tag-input input {
      flex: 1;
      min-width: 140px;
      padding: 4px 6px;
      background: transparent;
      color: var(--hackathon-startup-form-input-text);
      border: none;
      outline: none;
      font-size: 0.95rem;
      font-family: inherit;
    }

    /* Logo */
    .logo-row {
      display: flex;
      align-items: center;
      gap: 18px;
    }
    .logo-preview {
      width: 84px;
      height: 84px;
      border-radius: 12px;
      background: var(--hackathon-startup-form-input-bg);
      border: 1px solid var(--hackathon-startup-form-border);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      flex-shrink: 0;
    }
    .logo-preview img { max-width: 100%; max-height: 100%; display: block; }
    .logo-preview .placeholder {
      color: var(--hackathon-startup-form-text-muted);
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.1em;
    }
    .logo-actions { display: flex; gap: 12px; flex-wrap: wrap; }

    /* Photo gallery */
    .gallery {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
      gap: 10px;
      margin-bottom: 12px;
    }
    .gallery-item {
      position: relative;
      aspect-ratio: 1 / 1;
      border-radius: 10px;
      overflow: hidden;
      background: var(--hackathon-startup-form-input-bg);
      border: 1px solid var(--hackathon-startup-form-border);
    }
    .gallery-item img {
      width: 100%; height: 100%; object-fit: cover; display: block;
    }
    .gallery-item .remove {
      position: absolute;
      top: 6px;
      right: 6px;
      background: rgba(13, 25, 45, 0.85);
      color: #fff;
      border: 1px solid var(--hackathon-startup-form-border);
      border-radius: 9999px;
      width: 26px;
      height: 26px;
      cursor: pointer;
      font-size: 0.9rem;
      line-height: 1;
      padding: 0;
    }
    .gallery-item .remove:hover { color: var(--hackathon-startup-form-error); }

    .dropzone {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-direction: column;
      gap: 6px;
      padding: 24px;
      border: 2px dashed var(--hackathon-startup-form-border);
      border-radius: 12px;
      background: var(--hackathon-startup-form-input-bg);
      color: var(--hackathon-startup-form-text-muted);
      text-align: center;
      transition: border-color 0.15s ease, background 0.15s ease;
      cursor: pointer;
    }
    .dropzone:hover,
    .dropzone.dragover {
      border-color: var(--hackathon-startup-form-brand);
      background: rgba(17, 223, 129, 0.06);
      color: var(--hackathon-startup-form-text);
    }
    .dropzone .small { font-size: 0.8rem; }
    .dropzone input { display: none; }

    /* Buttons (pills) */
    .actions {
      margin-top: var(--hackathon-startup-form-section-gap);
      display: flex;
      gap: 12px;
      justify-content: flex-end;
      align-items: center;
      flex-wrap: wrap;
    }
    /* Inline save status sits to the LEFT of the action buttons by
       claiming the leading space (margin-right: auto), so users get
       feedback right where they clicked rather than having to scroll
       back up to a page-level banner. */
    .actions-status {
      margin-right: auto;
      font-size: 0.9rem;
      font-weight: 600;
      letter-spacing: 0.01em;
    }
    .actions-status.success { color: var(--hackathon-startup-form-brand); }
    .actions-status.error   { color: var(--hackathon-startup-form-error); }
    .actions-status .check  { font-weight: 700; margin-right: 4px; }
    button.btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5em;
      padding: 0.65em 1.75em;
      border-radius: 9999px;
      font-size: 1rem;
      font-weight: 700;
      line-height: 1;
      letter-spacing: 0.02em;
      cursor: pointer;
      border: 2px solid var(--hackathon-startup-form-brand);
      font-family: inherit;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    button.btn-primary {
      background: var(--hackathon-startup-form-brand);
      color: #0d192d;
    }
    button.btn-primary:hover:not(:disabled) {
      background: var(--hackathon-startup-form-brand-light);
      border-color: var(--hackathon-startup-form-brand-light);
    }
    button.btn-outline {
      background: transparent;
      color: var(--hackathon-startup-form-text);
    }
    button.btn-outline:hover:not(:disabled) {
      background: var(--hackathon-startup-form-brand);
      color: #0d192d;
    }
    button.btn-small {
      padding: 0.45em 1.1em;
      font-size: 0.85rem;
    }
    button.btn:disabled { opacity: 0.6; cursor: not-allowed; }
  `;

  private _renderError(field: string) {
    const msg = this._touched[field] ? this._errors[field] : '';
    return html`<div class="error-msg" part="error-msg">${msg ?? ''}</div>`;
  }

  private _fieldClass(field: string) {
    return this._touched[field] && this._errors[field] ? 'error' : '';
  }

  private _renderTextField(opts: {
    field: keyof StartupFormShape;
    label: string;
    type?: 'text' | 'url' | 'email';
    required?: boolean;
    disabled?: boolean;
    placeholder?: string;
    hint?: string;
    /** When true, parse input as an integer (or null when empty). */
    int?: boolean;
  }) {
    const { field, label, type = 'text', required, disabled, placeholder, hint, int } = opts;
    const id = `f-${String(field)}`;
    const rawVal = (this._values as Record<string, unknown>)[field as string];
    const value = rawVal === null || rawVal === undefined ? '' : String(rawVal);
    const errored = this._touched[field as string] && this._errors[field as string];
    const inputHandler = int
      ? (e: Event) => this._onIntInput(field, e)
      : (e: Event) => this._onTextInput(field, e);
    return html`
      <div class="field" data-field=${String(field)}>
        <label for=${id}>${label}${required ? html`<span class="required-star">*</span>` : nothing}</label>
        <input
          id=${id}
          type=${type}
          .value=${value}
          ?disabled=${!!disabled}
          placeholder=${placeholder ?? ''}
          autocomplete="off"
          class=${this._fieldClass(field as string)}
          ?data-error=${!!errored}
          @input=${inputHandler}
          @blur=${() => this._onBlur(field as string)}
        />
        ${hint ? html`<div class="hint">${hint}</div>` : nothing}
        ${this._renderError(field as string)}
      </div>
    `;
  }

  private _renderSelect(opts: {
    field: keyof StartupFormShape;
    label: string;
    options: readonly string[];
    placeholder: string;
    required?: boolean;
  }) {
    const { field, label, options, placeholder, required } = opts;
    const id = `f-${String(field)}`;
    const value = String((this._values as Record<string, unknown>)[field as string] ?? '');
    const errored = this._touched[field as string] && this._errors[field as string];
    return html`
      <div class="field" data-field=${String(field)}>
        <label for=${id}>${label}${required ? html`<span class="required-star">*</span>` : nothing}</label>
        <select
          id=${id}
          .value=${value}
          class=${this._fieldClass(field as string)}
          ?data-error=${!!errored}
          @change=${(e: Event) => this._onSelectChange(field, e)}
          @blur=${() => this._onBlur(field as string)}
        >
          <option value="">${placeholder}</option>
          ${options.map(opt => html`<option value=${opt} ?selected=${opt === value}>${opt}</option>`)}
        </select>
        ${this._renderError(field as string)}
      </div>
    `;
  }

  private _renderLogo() {
    const url = String(this._values.logo_url ?? '');
    return html`
      <div class="section">
        <div class="section-title">Logo</div>
        <div class="logo-row" data-field="logo_url">
          <div class="logo-preview">
            ${url
              ? html`<img src=${url} alt="Startup logo" />`
              : html`<span class="placeholder">No logo</span>`}
          </div>
          <div class="logo-actions">
            <label class="btn btn-outline btn-small" style="cursor: pointer;">
              ${this._logoUploading ? 'Uploading…' : (url ? 'Replace logo' : 'Upload logo')}
              <input
                type="file"
                accept="image/*"
                style="display: none;"
                ?disabled=${this._logoUploading}
                @change=${this._onLogoFile}
              />
            </label>
            ${url
              ? html`<button
                  type="button"
                  class="btn btn-outline btn-small"
                  ?disabled=${this._logoUploading}
                  @click=${this._onRemoveLogo}
                >Remove</button>`
              : nothing}
          </div>
        </div>
      </div>
    `;
  }

  private _renderPhotoGallery() {
    const gallery = this._values.photo_gallery ?? [];
    return html`
      <div class="section">
        <div class="section-title">Photo gallery</div>
        ${gallery.length > 0
          ? html`
              <div class="gallery">
                ${gallery.map(url => html`
                  <div class="gallery-item">
                    <img src=${url} alt="Startup photo" />
                    <button
                      type="button"
                      class="remove"
                      title="Remove photo"
                      @click=${() => this._removePhoto(url)}
                    >×</button>
                  </div>
                `)}
              </div>
            `
          : nothing}
        <label
          class="dropzone"
          @dragover=${this._onPhotoDragOver}
          @dragleave=${this._onPhotoDragLeave}
          @drop=${this._onPhotoDrop}
        >
          <strong>${this._photoUploading ? 'Uploading…' : 'Drop photos here or click to upload'}</strong>
          <span class="small">PNG, JPG, or WebP</span>
          <input
            type="file"
            accept="image/*"
            multiple
            ?disabled=${this._photoUploading}
            @change=${this._onPhotoFile}
          />
        </label>
      </div>
    `;
  }

  private _renderTagInput() {
    const tags = this._values.tags ?? [];
    return html`
      <div class="field" data-field="tags">
        <label for="f-tags">Tags</label>
        <div class="tag-input" @click=${() => {
          (this.shadowRoot?.getElementById('f-tags') as HTMLInputElement | null)?.focus();
        }}>
          ${tags.map(t => html`
            <span class="chip">
              ${t}
              <button type="button" aria-label="Remove tag" @click=${(e: Event) => {
                e.stopPropagation();
                this._removeTag(t);
              }}>×</button>
            </span>
          `)}
          <input
            id="f-tags"
            type="text"
            .value=${this._tagDraft}
            placeholder=${tags.length === 0 ? 'Type a tag and press Enter' : 'Add another…'}
            @input=${this._onTagDraftInput}
            @keydown=${this._onTagKeydown}
            @blur=${() => this._commitTagDraft()}
          />
        </div>
        <div class="hint">Press Enter or comma to add. Backspace removes the last tag.</div>
      </div>
    `;
  }

  render() {
    const isEdit = this.mode === 'edit';
    const v = this._values;

    return html`
      <form @submit=${this._onSubmit} novalidate part="form">

        <!-- Identity -->
        <div class="section">
          <div class="section-title">Company</div>
          <div class="row">
            ${this._renderTextField({
              field: 'name',
              label: 'Name',
              required: true,
              disabled: isEdit,
              placeholder: 'Acme Robotics',
              hint: isEdit ? 'Locked — name is the directory key.' : undefined,
            })}
            ${this._renderTextField({
              field: 'website',
              label: 'Website',
              type: 'url',
              required: true,
              disabled: isEdit,
              placeholder: 'https://example.com',
              hint: isEdit ? 'Locked — your claim is keyed to this domain.' : undefined,
            })}
          </div>
          <div class="row full" style="margin-top: var(--hackathon-startup-form-gap);">
            <div class="field" data-field="description">
              <label for="f-description">Description</label>
              <textarea
                id="f-description"
                .value=${String(v.description ?? '')}
                placeholder="What does the company do?"
                @input=${(e: Event) => this._onTextInput('description', e)}
                @blur=${() => this._onBlur('description')}
              ></textarea>
              ${this._renderError('description')}
            </div>
          </div>
          <div class="row" style="margin-top: var(--hackathon-startup-form-gap);">
            ${this._renderTextField({
              field: 'linkedin_url',
              label: 'LinkedIn URL',
              type: 'url',
              placeholder: 'https://www.linkedin.com/company/...',
            })}
            ${this._renderTextField({
              field: 'founded_year',
              label: 'Founded year',
              type: 'text',
              placeholder: 'e.g. 2018',
            })}
          </div>
        </div>

        <!-- Address -->
        <div class="section">
          <div class="section-title">Location</div>
          <div class="row full">
            ${this._renderTextField({
              field: 'street',
              label: 'Street address',
              placeholder: '250 E 200 S',
            })}
          </div>
          <div class="row three" style="margin-top: var(--hackathon-startup-form-gap);">
            ${this._renderTextField({
              field: 'city',
              label: 'City',
              placeholder: 'Salt Lake City',
            })}
            ${this._renderTextField({
              field: 'state',
              label: 'State',
              placeholder: 'UT',
            })}
            ${this._renderTextField({
              field: 'postal_code',
              label: 'Zip',
              placeholder: '84111',
            })}
          </div>
        </div>

        <!-- Classification -->
        <div class="section">
          <div class="section-title">Classification</div>
          <div class="row three">
            ${this._renderSelect({
              field: 'sector',
              label: 'Sector',
              options: SECTOR_OPTIONS,
              placeholder: 'Select sector…',
            })}
            ${this._renderSelect({
              field: 'stage',
              label: 'Stage',
              options: STAGE_OPTIONS,
              placeholder: 'Select stage…',
            })}
            ${this._renderSelect({
              field: 'employees',
              label: 'Employees',
              options: EMPLOYEES_OPTIONS,
              placeholder: 'Select range…',
            })}
          </div>
        </div>

        <!-- Hiring -->
        <div class="section">
          <div class="section-title">Hiring</div>
          <label class="toggle">
            <input
              type="checkbox"
              .checked=${!!v.is_hiring}
              @change=${this._onToggleHiring}
            />
            <span class="toggle-track">
              <span class="toggle-thumb"></span>
            </span>
            <span class="toggle-label">Currently hiring</span>
          </label>

          ${v.is_hiring
            ? html`
                <div class="row full" style="margin-top: var(--hackathon-startup-form-gap);">
                  ${this._renderTextField({
                    field: 'job_postings_url',
                    label: 'Job postings URL',
                    type: 'url',
                    placeholder: 'https://example.com/careers',
                  })}
                </div>
              `
            : nothing}

          ${isEdit
            ? html`
                <div class="row" style="margin-top: var(--hackathon-startup-form-gap);">
                  ${this._renderTextField({
                    field: 'open_positions_count',
                    label: 'Open positions',
                    type: 'text',
                    int: true,
                    placeholder: 'e.g. 4',
                    hint: 'Whole number. Independent of the toggle — set to 0 if no roles are open.',
                  })}
                </div>
              `
            : nothing}
        </div>

        <!-- Funding (edit-mode-only) -->
        ${isEdit
          ? html`
              <div class="section">
                <div class="section-title">Funding</div>
                <div class="row">
                  ${this._renderSelect({
                    field: 'funding_last_round_series',
                    label: 'Last round series',
                    options: FUNDING_LAST_ROUND_SERIES_OPTIONS,
                    placeholder: 'Select series…',
                  })}
                  ${this._renderTextField({
                    field: 'funding_last_round_year',
                    label: 'Last round year',
                    type: 'text',
                    int: true,
                    placeholder: 'e.g. 2023',
                    hint: 'Clear to remove.',
                  })}
                </div>
              </div>
            `
          : nothing}

        <!-- Tags -->
        <div class="section">
          <div class="section-title">Tags</div>
          ${this._renderTagInput()}
        </div>

        <!-- Edit-mode-only: Logo + Photo gallery -->
        ${isEdit ? this._renderLogo() : nothing}
        ${isEdit ? this._renderPhotoGallery() : nothing}

        <!-- Actions -->
        <div class="actions">
          ${this._renderInlineSaveStatus(isEdit)}
          <button
            type="button"
            class="btn btn-outline"
            ?disabled=${this.saveState === 'saving'}
            @click=${this._onCancel}
            part="cancel-button"
          >
            Cancel
          </button>
          <button
            type="submit"
            class="btn btn-primary"
            ?disabled=${this.saveState === 'saving'}
            part="submit-button"
          >
            ${this._submitLabel(isEdit)}
          </button>
        </div>

      </form>
    `;
  }

  private _submitLabel(isEdit: boolean): string {
    if (this.saveState === 'saving') return isEdit ? 'Saving…' : 'Creating…';
    return isEdit ? 'Save changes' : 'Create startup';
  }

  private _renderInlineSaveStatus(isEdit: boolean) {
    if (this.saveState === 'saved') {
      const label = isEdit ? 'Saved' : 'Created';
      return html`
        <span class="actions-status success" role="status" part="save-status">
          <span class="check" aria-hidden="true">✓</span>${label}
        </span>
      `;
    }
    if (this.saveState === 'error') {
      const msg = this.saveMessage || 'Something went wrong. Please try again.';
      return html`
        <span class="actions-status error" role="alert" part="save-status">${msg}</span>
      `;
    }
    return nothing;
  }
}

customElements.define('hackathon-startup-form', HackathonStartupForm);
