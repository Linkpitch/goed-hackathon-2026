# browse-grid

Diligence-tool grid for the `/directory/browse` page. Self-fetches via
`api.startups.list` using the supplied `filter` and `sort`, and renders
results in either a card grid (default) or a denser horizontal row list,
controlled by the `density` prop.

Pagination uses **"Show more"** (offset-based, append). The list resets
to offset 0 whenever `filter`, `sort`, or `pageSize` change. The three
lifecycle states (loading, error, empty) use the corresponding shared
state components from `/hackathon/ui-shared`.

## Installation

```html
<!-- Individually — pulls in the four shared state/card components too -->
<script type="module" src="/hackathon/directory/browse-grid.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<browse-grid density="card" sort="name_asc"></browse-grid>

<script>
  const grid = document.querySelector('browse-grid');

  // Wire the filter rail to the grid:
  document.querySelector('browse-filter-rail')
    .addEventListener('filter-change', (e) => {
      grid.filter = e.detail.filter;
    });

  // Navigate when a card or row is selected:
  grid.addEventListener('startup-select', (e) => {
    location.href = `/directory/companies/${e.detail.slug}`;
  });

  // Empty-state CTA — reset filter state:
  grid.addEventListener('clear-filters', () => {
    document.querySelector('browse-filter-rail').value = {};
    grid.filter = {};
  });
</script>
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `filter` | *(property only)* | `object` | `{}` | Passed verbatim to `api.startups.list`. Object, not attribute. Reset to offset 0 when this changes (deep-compared via `JSON.stringify`). |
| `sort` | `sort` | `string` | `'name_asc'` | One of `StartupListSort`: `'name_asc'`, `'funding_year_desc'`, `'funding_total_desc'`, `'acquired_recency'`. |
| `density` | `density` (reflected) | `'card' \| 'row'` | `'card'` | Layout mode. |
| `pageSize` | `page-size` | `number` | `24` | Page size for `limit` and the "Show more" increment. |

## Layout per density

### `density="card"` (default)

CSS grid of `<hackathon-startup-card variant="default">` elements:

```
grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
gap: 20px;
```

The card emits `startup-select`, which bubbles up through the grid (the
event is already `bubbles: true, composed: true`).

### `density="row"`

Vertical list of denser horizontal rows rendered **inline** (not via
`hackathon-startup-card`). Each row shows: small logo (or monogram) +
name + sector chip + stage chip + city + funding line (when present) +
hiring count (when present) + acquired stamp (when present). Rows are
real `<a role="link" tabindex="0">` elements; click and Enter/Space both
emit `startup-select`.

The row variant is intentionally not a variant of `hackathon-startup-card`
— it's a one-off layout for the diligence list, and keeping it inline
here avoids polluting the shared card with browse-page-specific shapes.

## Pagination

**"Show more"** at the bottom of the list. Offset-based, append-style:
each click fetches the next `pageSize` rows and appends them to the
current list. The button shows "Loading…" while the request is in
flight; it disappears entirely once `loaded === total`.

Above the list, a live count line: *"Showing N of M companies"*.

Numbered pages were not chosen — the magazine spirit of the Directory
matches better with continuous scroll, and the cost of repeated paging
clicks at `pageSize=24` is acceptable.

## Lifecycle states

| State | Render |
|---|---|
| **Loading (initial)** | `<hackathon-loading-state variant="skeleton" lines="6">` while the first page fetches. |
| **Error (initial)** | `<hackathon-error-state title="Couldn't load startups" retryable>` with the error message. Clicking retry re-runs the initial fetch. |
| **Empty (zero results)** | `<hackathon-empty-state title="No matches" description="Try removing the most restrictive filter — for example, your city or funding range." icon="search">` with a slotted "Clear filters" button that emits `clear-filters`. |
| **Loaded** | Count line + grid (or rows) + "Show more" footer. |
| **Error (loading more)** | The already-loaded list stays put; an inline `<hackathon-error-state retryable>` renders below. Retry calls the initial fetch (safe — stale-response sequencing prevents racing). |

## Events

| Event | Detail | Description |
|---|---|---|
| `startup-select` | `{ slug: string }` | Bubbles up from `<hackathon-startup-card>` (card density) or fires from a row click / Enter / Space (row density). The host page navigates to `/directory/companies/{slug}`. Bubbles, composed. |
| `clear-filters` | `{}` | Fired when the empty-state CTA is clicked. The host resets its filter state (typically also resets `<browse-filter-rail value={}>`). Bubbles, composed. |
| `loaded` | `{ count: number, total: number }` | Fired after each successful initial fetch and each "Show more" fetch. Useful for the page header to show the live count. Bubbles, composed. |

## Slots

None.

## CSS Custom Properties

### Layout

| Property | Default | Description |
|---|---|---|
| `--browse-grid-gap` | `20px` | Gap between cards in card density. |
| `--browse-grid-card-min-width` | `280px` | Minimum card width — fills with `auto-fill` on wider viewports. |
| `--browse-grid-section-gap` | `24px` | Vertical gap between count line, list, and footer. |

### Row variant

| Property | Default | Description |
|---|---|---|
| `--browse-grid-row-bg` | `var(--bg-elevated, #2f3d5a)` | Row background. |
| `--browse-grid-row-border` | `1px solid var(--border, #374355)` | Row border. |
| `--browse-grid-row-radius` | `10px` | Row corner radius. |
| `--browse-grid-row-padding` | `14px 16px` | Row padding. |
| `--browse-grid-row-gap` | `16px` | Gap between logo and body. |
| `--browse-grid-row-hover-border` | `var(--brand-green, #11df81)` | Row hover/focus border color. |
| `--browse-grid-row-logo-size` | `40px` | Logo tile size. |
| `--browse-grid-row-logo-radius` | `6px` | Logo tile corner radius. |
| `--browse-grid-row-logo-bg` | `var(--bg, #0d192d)` | Logo tile background. |
| `--browse-grid-row-logo-border` | `1px solid var(--border, #374355)` | Logo tile border. |
| `--browse-grid-row-name-color` | `var(--text, #ffffff)` | Name color. |
| `--browse-grid-row-name-size` | `1rem` | Name font size. |
| `--browse-grid-row-name-weight` | `700` | Name weight. |
| `--browse-grid-row-meta-color` | `var(--text-muted, #a8b2d1)` | Default meta color. |
| `--browse-grid-row-meta-size` | `0.85rem` | Meta font size. |
| `--browse-grid-row-chip-bg` / `-border` / `-radius` / `-padding` / `-size` / `-weight` / `-tracking` | `…` | Chip styling (sector / stage). |
| `--browse-grid-row-chip-sector-color` | `var(--brand-green, #11df81)` | Sector chip color. |
| `--browse-grid-row-chip-stage-color` | `var(--text-muted, #a8b2d1)` | Stage chip color. |
| `--browse-grid-row-hiring-color` | `var(--brand-green, #11df81)` | Hiring count color. |
| `--browse-grid-row-acquired-color` | `var(--accent-amber, #E5A11A)` | Acquired stamp color. |

### Count + Show more

| Property | Default | Description |
|---|---|---|
| `--browse-grid-count-color` | `var(--text-muted, #a8b2d1)` | "Showing N of M" color. |
| `--browse-grid-count-size` | `0.85rem` | "Showing N of M" font size. |
| `--browse-grid-show-more-color` | `var(--brand-green, #11df81)` | Show more text + border color. |
| `--browse-grid-show-more-bg-hover` | `rgba(17, 223, 129, 0.12)` | Show more hover background. |
| `--browse-grid-show-more-border` | `2px solid var(--brand-green, #11df81)` | Show more border. |
| `--browse-grid-show-more-padding` | `10px 28px` | Show more padding. |
| `--browse-grid-show-more-radius` | `9999px` | Show more corner radius. |

## Stale-response handling

Every fetch increments an internal sequence counter; responses arriving
after a newer fetch has been issued are dropped. This means rapidly
changing the filter or sort doesn't produce flicker from out-of-order
results.

## Accessibility

- The grid is a `<div role="list">`; cards are `<hackathon-startup-card role="listitem">`.
- The row list is an `<ol role="list">`; each row is an `<a role="link"
  tabindex="0">` with a synthesized `aria-label` (name, sector, city).
- The count line uses `aria-live="polite"` so screen readers announce
  changes when "Show more" appends rows.
- The retry button on error states comes from `<hackathon-error-state>`
  (already accessible).
- The empty-state CTA is a real `<button>` slotted into
  `<hackathon-empty-state>`'s `cta` slot.

## Out of scope

- **No sort UI.** `sort` is a prop set by the host; the page is
  expected to provide its own sort dropdown next to the grid.
- **No saved filters / URL state.** The host page owns URL
  serialization of the filter and passes it as `filter`.
- **No bulk-select / compare.** v1.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon Theme** (`/hackathon/ui-shared/theme.js`)
- **Hackathon API lib** (`/hackathon/api/api.js`) — `api.startups.list`.
- **`<hackathon-startup-card>`** (`/hackathon/ui-shared/hackathon-startup-card.js`)
  — card-density list items.
- **`<hackathon-loading-state>`** (`/hackathon/ui-shared/hackathon-loading-state.js`)
  — skeleton during initial fetch.
- **`<hackathon-empty-state>`** (`/hackathon/ui-shared/hackathon-empty-state.js`)
  — zero-results state.
- **`<hackathon-error-state>`** (`/hackathon/ui-shared/hackathon-error-state.js`)
  — error states.
- **Startup data model** ([`/hackathon/startup`](../../../data-models/startup)).
