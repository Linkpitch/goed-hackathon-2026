# hackathon-startup-form

Reusable startup-data form used by both the create page and the edit page in the Utah Startup State directory. Renders Startup State-styled inputs for the brief's required fields (name, website, description, address parts, founded year, closed-enum sector / stage / employees, hiring toggle, tags). In edit mode it also exposes a logo upload affordance, a photo-gallery grid + drop zone, an open-positions count, and a funding-panel block (last round series + year).

The form is a **dumb-but-opinionated** component: it knows the field shapes, the closed enums, and how to compute a field-level diff. It does **not** call any API. On submit it emits a `submit` event with `{ patch }` and lets the host page decide whether to send it to `api.startups.create()` or `api.startups.update()`. Asset uploads are delegated to host-supplied async handler functions for the same reason.

## Installation

The component is auto-discovered and served at its swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/ui-shared/hackathon-startup-form.js"></script>

<!-- Or load via the parent swarm bundle (includes all hackathon ui-shared components) -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

## Usage

### Create mode

```html
<hackathon-startup-form mode="create"></hackathon-startup-form>

<script type="module">
  const form = document.querySelector('hackathon-startup-form');
  form.addEventListener('submit', async (e) => {
    const { patch } = e.detail;
    await api.startups.create(patch);
    location.assign('/startups/' + patch.name);
  });
  form.addEventListener('cancel', () => history.back());
</script>
```

### Edit mode

```html
<hackathon-startup-form mode="edit" id="form"></hackathon-startup-form>

<script type="module">
  const form = document.getElementById('form');
  form.startup = await api.startups.get('altitude-ai');

  // Wire up upload handlers — the form does not own these.
  form.logoUploadHandler  = (file) => api.startups.uploadAsset(form.startup.id, 'logo',  file);
  form.photoUploadHandler = (file) => api.startups.uploadAsset(form.startup.id, 'photo', file);

  form.addEventListener('submit', async (e) => {
    const { patch } = e.detail;
    if (Object.keys(patch).length === 0) return; // nothing changed
    await api.startups.update(form.startup.id, patch);
  });

  form.addEventListener('photo-remove', (e) => {
    api.startups.removeAsset(form.startup.id, e.detail.url);
  });
</script>
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|----------|-----------|------|---------|-------------|
| `mode` | `mode` | `'create' \| 'edit'` | `'create'` | Form mode. In `edit` mode, `name` and `website` are disabled (PKs) and the logo + photo-gallery sections are shown. **Required** to set explicitly for edit mode. Reflects to attribute. |
| `startup` | — (property only) | `StartupFormShape \| null` | `null` | Pre-fills fields. Shape matches the `Startup` JSON returned by `/hackathon/api/get-startup`. Re-assigning re-hydrates the form and resets the diff baseline. |
| `logoUploadHandler` | — (property only) | `(file: File) => Promise<string>` | `null` | Async function the form calls when a user picks a logo file. Must return the served URL of the uploaded asset. Only used in edit mode. |
| `photoUploadHandler` | — (property only) | `(file: File) => Promise<string>` | `null` | Async function the form calls when a user adds a photo (via picker or drop zone). Must return the served URL. Only used in edit mode. |

## Events

All events bubble and are composed (cross shadow boundaries).

| Event | Detail | When |
|-------|--------|------|
| `submit` | `{ patch: Record<string, unknown> }` | Form passes validation. In **create mode** `patch` is every populated field. In **edit mode** `patch` is the field-level diff against the `startup` value as it was last assigned. PK fields (`name`, `website`) are never included in an edit-mode patch. |
| `cancel` | `{}` | User clicked the Cancel button. |
| `logo-change` | `{ url: string }` | Logo URL changed (set after upload, or `''` after Remove). Edit mode only. |
| `photo-add` | `{ url: string }` | A photo was successfully uploaded and added to the gallery. Edit mode only. |
| `photo-remove` | `{ url: string }` | The user clicked the × on a gallery photo. Host is responsible for deleting the underlying asset. Edit mode only. |
| `error` | `{ message: string }` | An asset upload failed, or an upload was attempted with no handler configured. |

## Slots

None. The form's structure is fixed.

## CSS Custom Properties

All properties default to the `/hackathon/ui-shared/theme` design tokens with safe hard-coded fallbacks.

| Property | Default | Description |
|----------|---------|-------------|
| `--hackathon-startup-form-bg` | `var(--bg-elevated, #2f3d5a)` | Surface color (currently unused at the form level — kept for theming hooks). |
| `--hackathon-startup-form-card-bg` | `rgba(255, 255, 255, 0.02)` | Subtle card background over the page surface. |
| `--hackathon-startup-form-border` | `var(--border, #374355)` | Border color for the card, inputs, and dividers. |
| `--hackathon-startup-form-text` | `var(--text, #ffffff)` | Default text color (labels, body). |
| `--hackathon-startup-form-text-muted` | `var(--text-muted, #a8b2d1)` | Hints, placeholder text, drop-zone copy. |
| `--hackathon-startup-form-brand` | `var(--brand-green, #11df81)` | Primary action color — section titles, focus rings, primary button, chip border. |
| `--hackathon-startup-form-brand-light` | `var(--brand-green-light, #A3F0AE)` | Hover state for the primary button. |
| `--hackathon-startup-form-brand-dark` | `var(--brand-green-dark, #04813e)` | Reserved for darker hover variants. |
| `--hackathon-startup-form-input-bg` | `var(--input-bg, #242d3d)` | Dark navy input field background. |
| `--hackathon-startup-form-input-text` | `var(--input-text-dark, #ffffff)` | Text color inside dark input fields. |
| `--hackathon-startup-form-select-text` | `#474747` | Per style guide §5: selects must use gray text on the OS-native dropdown. |
| `--hackathon-startup-form-error` | `#ff6b6b` | Inline error color — required-star is a separate vivid red. |
| `--hackathon-startup-form-radius` | `12px` | Card border-radius. |
| `--hackathon-startup-form-input-radius` | `8px` | Input/select/textarea border-radius. |
| `--hackathon-startup-form-padding` | `32px` | Card internal padding. |
| `--hackathon-startup-form-gap` | `18px` | Gap between fields within a row. |
| `--hackathon-startup-form-section-gap` | `32px` | Gap between sections (Identity, Location, etc.). |
| `--hackathon-startup-form-max-width` | `760px` | Maximum form width. |
| `--hackathon-startup-form-font-size` | `var(--font-size-base, 18px)` | Base font size. |
| `--hackathon-startup-form-font-family` | `var(--font-family-base, system-ui, ...)` | Base font family. |

## Closed Enums

The component re-exports the canonical Startup vocabularies for hosts that want to render filter chips, sort, etc.:

```ts
import {
  SECTOR_OPTIONS,                     // ['b2b-software', 'bio-medtech', 'consumer', 'energy', 'fintech', 'marketplaces', 'security']
  STAGE_OPTIONS,                      // ['bootstrapped', 'pre-seed', 'seed', 'series-a' .. 'series-d-plus']
  EMPLOYEES_OPTIONS,                  // ['2-10', '11-50', '51-200', '201-500', '501-1000', '1000-5000']
  FUNDING_LAST_ROUND_SERIES_OPTIONS,  // ['Bootstrapped', 'Pre-seed', 'Seed', 'Series A' .. 'Series E+', 'Acquired']
  type Sector, type Stage, type Employees, type FundingLastRoundSeries,
  type StartupFormShape, type FormMode, type UploadHandler,
} from 'hackathon--ui-shared--hackathon-startup-form';
```

These mirror the vocabularies in `/hackathon/data-models/startup`. If you also have the `/hackathon/api/api` lib loaded, prefer importing them from there — both places must stay in sync with the data model. Note that `FUNDING_LAST_ROUND_SERIES_OPTIONS` uses mixed-case display strings (e.g. `'Series A'`), distinct from the lowercased-hyphenated `STAGE_OPTIONS` vocabulary.

## Validation

| Field | Rule |
|-------|------|
| `name` | Required (create mode only — disabled in edit mode). |
| `website` | Required (create mode only). Must parse via `new URL(...)`. Must be `http:` or `https:`. |
| `linkedin_url`, `job_postings_url` | If present, must be a valid `http(s)://` URL. |
| `founded_year` | If present, integer between `1900` and the current year + 1. |
| `funding_last_round_year` | If present, integer between `1900` and the current year + 1. Edit-mode only. Server-side cap is 2030. |
| `open_positions_count` | If present, whole number `≥ 0`. Edit-mode only. |
| `funding_last_round_series` | If present, must be one of the 9 closed-enum values in `FUNDING_LAST_ROUND_SERIES_OPTIONS`. Edit-mode only. |
| `sector`, `stage`, `employees` | If present, must be one of the closed-enum values. |
| `job_postings_url` | Only validated when `is_hiring` is true. The field is hidden when off. |

### Mode-aware field visibility

The form's create and edit modes don't render the same surface area. Three groups of fields are intentionally edit-mode only:

| Group | Fields | Why |
|-------|--------|-----|
| Assets | `logo_url`, `photo_gallery` | Owners curate these after the row exists. |
| Hiring enrichment | `open_positions_count` | Enrichment field; not founder-set on creation. |
| Funding panel | `funding_last_round_series`, `funding_last_round_year` | Enrichment fields; not founder-set on creation. |

The `name` and `website` fields are shown in both modes but disabled in edit mode — they're the directory PKs and the claim domain respectively.

### Edit-mode patch whitelist

In edit mode the form computes a field-level diff against the hydrated `startup` value, but only fields on an explicit whitelist can leak into the patch. Anything outside the whitelist (`id`, `slug`, `created_at`, `updated_at`, `verification_status`, `source`, `programs_attended`, `company_status`, `status_note`, `name`, `website`) is dropped, even if it differs from the hydrated value. This mirrors the `update-startup` routine's accept list and protects against accidental submission of admin- or system-managed columns.

Errors render inline below each field, and only after the field is blurred or the user attempts submit. On submit failure, the form scrolls to the first invalid field and focuses it.

## States

- **Idle** — fields show their current values; errors only after blur.
- **Editing** — typing clears any prior error on that field as soon as it's resolved.
- **Submit-blocked** — failed validation; first invalid field receives focus.
- **Uploading (logo)** — logo button shows "Uploading…" and is disabled.
- **Uploading (photos)** — drop zone shows "Uploading…" and is disabled.

The form does not render its own success / API-error states — those belong to the host page.

## Accessibility

- Every input has a `<label for>` association.
- Required fields are marked with a vivid-red asterisk (`.required-star`).
- Error messages live in a sibling `.error-msg` block; the input gets a red border.
- The hiring toggle is a real `<input type="checkbox">` wrapped in a styled track / thumb — keyboard and screen-reader accessible by default.
- Drop zone is a `<label>` wrapping a hidden `<input type="file">` so it's keyboard-activatable.
- On submit failure, the first invalid field is scrolled into view and focused.

## Dependencies

- **`/alera/shared-js/lit.js`** — Lit (open shadow DOM, html / css tagged templates, no decorators).
- **`/hackathon/ui-shared/theme.js`** — design tokens consumed via CSS custom properties. The theme lib provides the `--bg`, `--brand-green`, `--input-bg`, etc. that this component falls back through.
- **Data model:** mirrors `/hackathon/data-models/startup` for closed-enum vocabularies and field names. The data model is the canonical source — keep this component in sync when the model evolves.

The component does not call any routine. Hosts wire `submit` to `api.startups.create` / `api.startups.update`, and `logoUploadHandler` / `photoUploadHandler` to `api.startups.uploadAsset`.
