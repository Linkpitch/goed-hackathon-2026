# startup-card-row

Horizontal-scrolling row of `<hackathon-startup-card>` instances for the Directory homepage. Fetches via `list-startups`, passes the `variant` prop straight through to the cards, and **hides itself entirely** when the result count is below `minCount` so a host page can drop it in unconditionally without conditionals.

Used to build all the editorial shelves on the homepage:

- *Recently funded* — `variant="funding"`, `sort="funding_year_desc"`, filter on `min_funding_year`
- *Now hiring* — `variant="hiring"`, filter on `is_hiring: true`
- *Recent outcomes* — `variant="outcome"`, `sort="acquired_recency"`, filter on `company_status: ['acquired']`
- ...and any sector / city / program-scoped slice on a section page.

## Installation

```html
<script type="module" src="/hackathon/directory/startup-card-row.js"></script>
<!-- Or via the swarm bundle (also pulls in hackathon-startup-card) -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<startup-card-row
  variant="funding"
  sort="funding_year_desc"
  title="Recently funded"
  see-all-href="/directory/browse?has_funding=true"
></startup-card-row>

<script type="module">
  document.querySelector('startup-card-row').filter = {
    has_funding: true,
    min_funding_year: new Date().getFullYear() - 1,
    company_status: ['active', 'acquired'],
  };
</script>
```

```html
<!-- Now hiring shelf -->
<startup-card-row
  variant="hiring"
  title="Now hiring"
></startup-card-row>
<script type="module">
  document.querySelector('startup-card-row').filter = { is_hiring: true };
</script>
```

```html
<!-- Recent outcomes shelf, suppressed when fewer than 4 entries -->
<startup-card-row
  variant="outcome"
  sort="acquired_recency"
  title="Recent outcomes"
  min-count="4"
></startup-card-row>
<script type="module">
  document.querySelector('startup-card-row').filter = {
    company_status: ['acquired'],
  };
</script>
```

## Behavior

- **Fetch** — `api.startups.list({ ...filter, sort, limit: 12 })` on mount and whenever `filter`, `sort`, or `variant` changes.
- **First-fetch hide** — during the very first request the row renders nothing. This avoids the appear-then-vanish pop when the response count comes in below `minCount`.
- **Render gate** — after the first fetch resolves, if `_startups.length < minCount`, the row renders nothing. The host page can drop the row in unconditionally.
- **Self-navigation** — the row listens for `startup-select` from the cards and navigates `window.location.href = '/directory/companies/{slug}'`. Self-contained.
- **Scroll affordances** — desktop shows left/right arrow buttons that scroll by ~one card width. They auto-disable when the row is at the start / end. Mobile and touch devices hide the arrows in favor of native momentum scrolling.

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `filter` | *(property only)* | `ListStartupsInput` | `{}` | Forwarded to `api.startups.list`. Reassign a fresh object to trigger a refetch. |
| `sort` | `sort` | `'name_asc' \| 'funding_year_desc' \| 'funding_total_desc' \| 'acquired_recency' \| ''` | `''` | Forwarded to `api.startups.list`. Empty string omits the sort. |
| `variant` | `variant` | `'default' \| 'funding' \| 'hiring' \| 'outcome'` | `'default'` | Passed through to every `<hackathon-startup-card>`. |
| `title` | `title` | `string` | `''` | Section title above the row. Rendered all-caps, letter-spaced. |
| `seeAllHref` | `see-all-href` | `string` | `''` | Optional href for the "See all →" link in the row's header. Hidden when empty. |
| `minCount` | `min-count` | `number` | `4` | Minimum result count required to render anything. Below this, the row renders nothing. |

## Events

The row does **not** emit any events of its own. It captures `startup-select` from its child cards and self-navigates.

If a host page wants to intercept selection itself, it should not attach a `startup-select` listener to the row's parent — the row consumes the event during its own bubble pass. Instead, the host should use a different component or build its own row.

## Slots

None.

## CSS Custom Properties

| Property | Default | Description |
|---|---|---|
| `--startup-card-row-text` | `var(--text, #ffffff)` | Foreground text |
| `--startup-card-row-text-muted` | `var(--text-muted, #a8b2d1)` | Muted text |
| `--startup-card-row-brand` | `var(--brand-green, #11df81)` | Focus / accent color |
| `--startup-card-row-border` | `var(--border, #374355)` | Border color |
| `--startup-card-row-bg-elevated` | `var(--bg-elevated, #2f3d5a)` | Arrow background |
| `--startup-card-row-title-size` | `1.4rem` | Section title size |
| `--startup-card-row-title-weight` | `700` | Section title weight |
| `--startup-card-row-title-tracking` | `0.08em` | Section title letter-spacing |
| `--startup-card-row-title-color` | `var(--text, #ffffff)` | Section title color |
| `--startup-card-row-see-all-color` | `var(--brand-green, #11df81)` | "See all →" color |
| `--startup-card-row-see-all-size` | `0.85rem` | "See all →" font size |
| `--startup-card-row-see-all-tracking` | `0.08em` | "See all →" letter-spacing |
| `--startup-card-row-card-width` | `320px` desktop, `280px` mobile | Card column width |
| `--startup-card-row-gap` | `16px` | Gap between cards |
| `--startup-card-row-header-gap` | `12px` | Gap between title and see-all link |
| `--startup-card-row-header-margin-bottom` | `16px` | Space between header and row |
| `--startup-card-row-arrow-size` | `40px` | Arrow button diameter |
| `--startup-card-row-arrow-bg` | `var(--bg-elevated)` | Arrow button background |
| `--startup-card-row-arrow-border` | `1px solid var(--border)` | Arrow button border |
| `--startup-card-row-arrow-color` | `var(--text)` | Arrow icon color |
| `--startup-card-row-arrow-hover-color` | `var(--brand-green)` | Arrow icon hover color |
| `--startup-card-row-arrow-shadow` | dark drop shadow | Arrow elevation |

## States

- **First fetch in flight** — renders nothing.
- **`_startups.length < minCount`** — renders nothing.
- **Loaded with `>= minCount` startups** — title (if set), optional "See all →" link, horizontal-scroll row with cards, and (desktop) arrow buttons.

## Accessibility

- The row is a `role="list"` with each card cell as a `role="listitem"`.
- Arrow buttons are real `<button>` elements with `aria-label` and auto-`disabled` at the scroll extents.
- Each card carries its own a11y semantics (the card is a single tab stop with a synthesized `aria-label`).

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon API** (`/hackathon/api/api.js`) — `api.startups.list`
- **hackathon-startup-card** (`/hackathon/ui-shared/hackathon-startup-card.js`) — the card the row contains
- **Startup data model** (`/hackathon/startup`)
