# browse-filter-rail

Filter rail for the Directory browse page. A vertical card on desktop;
collapses to a top **Filter** pill button + bottom sheet on mobile.

Filter shape mirrors a subset of `ListStartupsInput` from the
[`/hackathon/api/api`](../../../api/js-libs/api) lib. On every change the
component emits `filter-change` with `{ filter: object }` — the **full**
new filter object, not a delta.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/directory/browse-filter-rail.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<browse-filter-rail></browse-filter-rail>

<script>
  const rail = document.querySelector('browse-filter-rail');
  rail.value = { sector: ['fintech'], is_hiring: true };
  rail.addEventListener('filter-change', (e) => {
    const filter = e.detail.filter;
    // Pass straight through to the api lib, or hand to <browse-grid>.
    api.startups.list(filter).then(render);
  });
</script>
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `value` | *(property only)* | `object` | `{}` | Current filter state. Property-only — objects don't round-trip through HTML attributes. The component renders the rail as the source of truth — the host should reset `value` only when it wants to programmatically override (e.g. on a "Clear filters" CTA from `browse-grid`). |

### Filter shape

```ts
{
  sector?:           StartupSector[];           // 7 enum values
  stage?:            StartupStage[];            // 7 enum values
  employees?:        StartupEmployeesBucket[];  // 6 buckets
  funding_min_usd?:  number;                    // whole USD, >= 0
  funding_max_usd?:  number;                    // whole USD, >= 0
  is_hiring?:        true;                      // omitted when off
  has_photo?:        true;                      // omitted when off
  claimed_only?:     true;                      // omitted when off
  city?:             string;                    // exact case-insensitive match server-side
  company_status?:   ('active' | 'acquired' | 'shutdown')[];
}
```

Empty arrays, blank strings, and "off" toggles are **omitted** from the
emitted object — the api defaults take over. (Specifically, when
`company_status` is not provided, `list-startups` defaults to
active-only.)

## Filter sections

| Filter | Control |
|---|---|
| **Sector** | Multi-select chip group, 7 enum values. |
| **Stage** | Multi-select chip group, 7 enum values. |
| **Funding raised (USD)** | **Min / max numeric inputs** side by side. *(Sliders rejected because the value range spans $0 to $1B+ and a slider on a log-scale axis is awkward.)* |
| **Employees** | Multi-select bucket chips, 6 buckets. |
| **City** | Free-text input with a `<datalist>` autocomplete from the curated six-cluster allowlist: `Salt Lake City`, `Lehi`, `Provo`, `Park City`, `Ogden`, `St. George`. Free-typing is allowed; the value is passed verbatim to the api (case-insensitive equality match). |
| **Hiring** | Toggle — emits `is_hiring: true` when on. |
| **Has photo** | Toggle — emits `has_photo: true` when on. |
| **Claimed only** | Toggle — emits `claimed_only: true` when on. |
| **Company status** | Collapsed `<details>` section. Default omitted (api default = active only). When expanded, multi-select chips for `active`, `acquired`, `shutdown`. |

A "Clear all filters" link at the bottom of the rail (and the bottom
sheet) emits `filter-change` with `{}`.

## Mobile behavior

Below 768px the desktop rail is hidden and a `Filter` pill button takes
its place; tapping it opens a bottom sheet containing the same filter
controls. A small green badge on the trigger button shows the count of
active filter sections.

## Events

| Event | Detail | Description |
|---|---|---|
| `filter-change` | `{ filter: object }` | Fired on every commit-style filter change (chip toggle, toggle change, funding input commit, city commit, "Clear all"). The detail's `filter` is the **full** new filter object — empty arrays and falsy values stripped. Bubbles, composed. |

City input commits on **blur** or **Enter** (i.e. `change`), not on every
keystroke, so the host doesn't refetch on every letter typed.

## Slots

None.

## CSS Custom Properties

| Property | Default | Description |
|---|---|---|
| `--browse-filter-rail-bg` | `var(--bg-elevated, #2f3d5a)` | Desktop rail card background. |
| `--browse-filter-rail-border` | `1px solid var(--border, #374355)` | Desktop rail card border. |
| `--browse-filter-rail-radius` | `12px` | Desktop rail card corner radius. |
| `--browse-filter-rail-padding` | `20px` | Desktop rail card padding. |
| `--browse-filter-rail-section-gap` | `24px` | Vertical gap between sections. |
| `--browse-filter-rail-text-color` | `var(--text, #ffffff)` | Default text color. |
| `--browse-filter-rail-label-color` | `var(--text-muted, #a8b2d1)` | Section label color. |
| `--browse-filter-rail-label-size` | `0.7rem` | Section label font size. |
| `--browse-filter-rail-label-tracking` | `0.15em` | Section label letter-spacing. |
| `--browse-filter-rail-chip-bg` | `var(--bg, #0d192d)` | Inactive chip background. |
| `--browse-filter-rail-chip-color` | `var(--text, #ffffff)` | Inactive chip text color. |
| `--browse-filter-rail-chip-border` | `1px solid var(--border, #374355)` | Inactive chip border. |
| `--browse-filter-rail-chip-radius` | `9999px` | Chip corner radius. |
| `--browse-filter-rail-chip-padding` | `6px 12px` | Chip padding. |
| `--browse-filter-rail-chip-size` | `0.78rem` | Chip font size. |
| `--browse-filter-rail-chip-weight` | `600` | Chip font weight. |
| `--browse-filter-rail-chip-tracking` | `0.05em` | Chip letter-spacing. |
| `--browse-filter-rail-chip-gap` | `6px` | Gap between chips. |
| `--browse-filter-rail-chip-active-bg` | `var(--brand-green, #11df81)` | Active chip background. |
| `--browse-filter-rail-chip-active-color` | `var(--bg, #0d192d)` | Active chip text color. |
| `--browse-filter-rail-chip-active-border` | `1px solid var(--brand-green, #11df81)` | Active chip border. |
| `--browse-filter-rail-input-bg` | `var(--input-bg, #242d3d)` | Input background. |
| `--browse-filter-rail-input-color` | `var(--text, #ffffff)` | Input text color. |
| `--browse-filter-rail-input-border` | `1px solid var(--border, #374355)` | Input border. |
| `--browse-filter-rail-input-radius` | `8px` | Input corner radius. |
| `--browse-filter-rail-input-padding` | `8px 12px` | Input padding. |
| `--browse-filter-rail-input-size` | `0.9rem` | Input font size. |
| `--browse-filter-rail-toggle-track-bg` | `var(--bg, #0d192d)` | Toggle track (off) background. |
| `--browse-filter-rail-toggle-track-on-bg` | `var(--brand-green, #11df81)` | Toggle track (on) background. |
| `--browse-filter-rail-toggle-knob-bg` | `#ffffff` | Toggle knob color. |
| `--browse-filter-rail-clear-color` | `var(--text-muted, #a8b2d1)` | "Clear all filters" link color. |
| `--browse-filter-rail-clear-hover-color` | `var(--accent-amber, #E5A11A)` | "Clear all filters" hover color. |
| `--browse-filter-rail-sheet-bg` | `var(--bg, #0d192d)` | Bottom-sheet background. |
| `--browse-filter-rail-sheet-handle-bg` | `var(--border, #374355)` | Bottom-sheet drag handle color. |

## States

- **Desktop (≥768px)** — full vertical rail card.
- **Mobile (<768px)** — `Filter` pill button with active-count badge.
  Tap to open a bottom sheet with the same controls. Tap the scrim or
  the "Done" button to close.
- **Status section** — collapsed by default. Auto-opens when
  `value.company_status` is non-empty so the user can see the active
  state.

## Accessibility

- The desktop rail is wrapped in `<aside aria-label="Browse filters">`.
- The mobile sheet is `role="dialog" aria-modal="true"` and the trigger
  carries `aria-haspopup="dialog"` + `aria-expanded`.
- Every chip is a real `<button role="checkbox" aria-pressed="…"
  aria-checked="…">`.
- Toggles use real `<input type="checkbox">` elements with the visible
  switch as styling — keyboard space-bar toggles work natively.
- City input is connected to its label via `for`/`id`.

## Out of scope

- **Free-text `q` search.** The browse page owns the search input as a
  separate header control, not the rail.
- **Sort.** Sort lives on `<browse-grid>` (or as a sibling control on
  the page) — not in the rail.
- **Funding slider.** Min/max numeric inputs were chosen explicitly for
  range-spread reasons; the slider variant is not implemented.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon Theme** (`/hackathon/ui-shared/theme.js`) — provides
  `--bg`, `--bg-elevated`, `--border`, `--brand-green`,
  `--brand-green-dark`, `--text`, `--text-muted`, `--input-bg`,
  `--accent-amber` tokens.
- **Startup data model** ([`/hackathon/startup`](../../../data-models/startup))
  — closed-enum vocabularies (sector / stage / employees / company_status)
  re-declared locally to match the model.
