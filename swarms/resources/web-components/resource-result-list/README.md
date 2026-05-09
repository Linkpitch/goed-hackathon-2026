# resource-result-list

Canonical, deterministic posture-driven result list for the **Resources
Navigator** (`/hackathon/resources`). Given an API-shaped `filter` object,
fetches `/hackathon/api list-resources` and renders one shared
`<hackathon-resource-card>` per match.

This is the production shape distilled from two variant explorations
(`/hackathon/variants/resources-posture/resource-result-list` and
`/hackathon/variants/resources-posture-chat/resource-result-list`). Both
variants inlined card markup. The canonical **delegates all card rendering to
`<hackathon-resource-card>`** from `/hackathon/ui-shared` so every product
surface that lists resources renders identical visuals.

## Installation

Auto-discovered, served at the component's swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/resources/resource-result-list.js"></script>

<!-- Or load via the parent swarm bundle -->
<script type="module" src="/hackathon/resources.js"></script>
```

## Usage

The host page owns the chip-filter state and is responsible for translating
chip selections into the API-shaped `filter` shape this component accepts. The
component just fetches and renders.

```html
<resource-result-list id="results"></resource-result-list>

<script type="module">
  const list = document.getElementById('results');

  // "Just Starting" posture chip → idea/pre-seed bundle
  list.filter = {
    target_stage: ['idea', 'pre-seed'],
  };

  // Refine via demographics
  list.filter = {
    target_stage: ['idea', 'pre-seed'],
    target_demographics: ['veteran'],
    regions_served: ['wasatch-front'],
  };

  // Just Exploring — empty filter is valid; the page can layer in
  // editorial constraints (e.g. limit) for the spread it wants.
  list.filter = {};

  // Listen for card taps — host owns navigation
  list.addEventListener('resource-select', (e) => {
    const { resource_id, slug } = e.detail;
    window.location.href = `/hackathon/resource/${slug}`;
  });
</script>
```

To trigger a refetch, **assign a fresh `filter` object** — the component
compares by reactive-property identity, not by deep equality. Mutating the
existing object in place will not refetch.

## Properties & Attributes

| Property   | Attribute   | Type                  | Default | Description |
|------------|-------------|-----------------------|---------|-------------|
| `filter`   | —           | `ListResourcesInput`  | `{}`    | API-shaped filter object passed straight through to `api.resources.list()`. Keys mirror the `list-resources` routine: `q`, `service_type[]`, `target_stage[]`, `target_demographics[]`, `industry_focus[]`, `geographic_scope`, `regions_served[]`, `application_type`, `funding_type[]`, `is_free`, `limit`, `offset`. The page is responsible for translating posture-chip state into this shape. **Empty object `{}` is valid** — that's the Just Exploring case (returns the unfiltered set, modulo any editorial constraints the page layers in). |
| `pageSize` | `page-size` | `number`              | `60`    | Default `limit` per fetch when the filter doesn't specify one. Also the increment used by "Show more". |

### Filter sanitization

Before each request, the component:

- Drops empty arrays.
- Strips the `'any'` sentinel from `target_stage`, `target_demographics`, and
  `industry_focus` (the data model uses `'any'` as a resource-side value, not
  a filter-side one — sending it would filter to only resources that literally
  list `'any'`).
- Drops empty strings on scalar fields.

This means the page can hand over chip-derived filter state directly without
worrying about the resource-side `'any'` semantics.

## Events

| Event             | Detail                                | Bubbles | Composed | Description |
|-------------------|---------------------------------------|---------|----------|-------------|
| `resource-select` | `{ resource_id: string, slug: string }` | yes   | yes      | Fired when a card is activated (click or keyboard). The host page decides what to do (navigate to a detail route, open `application_url` in a new tab, etc.). |

### Event translation

The shared `<hackathon-resource-card>` emits its own `resource-select` with
detail `{ slug, id }`. This component intercepts that event at the grid
boundary (events bubble), calls `stopPropagation()` so the card's event
doesn't escape the list, and re-emits its own `resource-select` with detail
`{ resource_id, slug }` — translating `id` to `resource_id` for clarity at
the page boundary.

A page that listens at the document level only ever sees this list's event.

## Slots

None. The component is self-contained; loading / empty / error states use the
shared state components internally.

## States

| State    | Treatment |
|----------|-----------|
| Loading  | `<hackathon-loading-state variant="skeleton" lines="6">`. |
| Error (no prior results) | `<hackathon-error-state title="Couldn't load resources" retryable>` with the API error message. The retry button re-fires the fetch. |
| Empty    | `<hackathon-empty-state title="NO RESOURCES MATCH" description="No resources match this posture yet — try Just Exploring" icon="search">`. |
| Loaded   | Result-count summary line + responsive card grid. "Show more" button appears when more results are available. |

## Pagination — "Show more" (not infinite scroll)

The component paginates with an explicit **"Show more"** button rather than
infinite scroll. The button only renders when `_resources.length < _total`.
Tapping it issues a follow-up fetch at the current `offset + pageSize` and
appends the new results to the list.

**Why not infinite scroll:**

- **Predictable scroll position.** Founders see a stable position they can
  share, screenshot, or come back to. Infinite scroll moves the floor under
  them.
- **Accessible.** Doesn't auto-load above a screen reader's current position;
  doesn't break "Tab to footer" expectations.
- **Demoable.** The bottom of the list always reveals itself. No
  infinite-scroll trap during a screencast.

The button label is "Show more (N left)" where N is `total - currentlyShown`,
so the founder always knows how much more is on offer.

## Layout

| Viewport     | Columns |
|--------------|---------|
| < 600px      | 1       |
| 600–959px    | 2       |
| ≥ 960px      | 3       |

Cards are **equal-height**: the grid uses `align-items: stretch` (default) and
the shared `<hackathon-resource-card>` sets `height: 100%` on its host with
its trailing pill row pinned to the bottom. So sparse and dense cards line up
cleanly without per-card height tweaking.

## CSS Custom Properties

All visual styling is driven by CSS custom properties on `:host`. Defaults
pull from the global hackathon theme tokens (`--text`, `--text-muted`,
`--brand-green`, `--brand-green-light`) with hex fallbacks matching the
Startup-State palette.

The card visuals themselves are owned by `<hackathon-resource-card>`; theme
those by setting `--hackathon-resource-card-*` tokens on the page.

### Layout

| Property | Default | Description |
|----------|---------|-------------|
| `--resource-result-list-gap` | `20px` | Gap between cards in the grid. |

### Summary line

| Property | Default | Description |
|----------|---------|-------------|
| `--resource-result-list-summary-color` | `var(--text-muted, #a8b2d1)` | Color of the "N resources" line. |
| `--resource-result-list-summary-size` | `0.85rem` | Font size of the summary line. |
| `--resource-result-list-summary-tracking` | `0.04em` | Letter-spacing on the summary line. |

### Theme palette (used for "Show more")

| Property | Default | Description |
|----------|---------|-------------|
| `--resource-result-list-text` | `var(--text, #ffffff)` | Default text color. |
| `--resource-result-list-text-muted` | `var(--text-muted, #a8b2d1)` | Muted text color. |
| `--resource-result-list-brand` | `var(--brand-green, #11df81)` | Brand accent (button border, hover). |
| `--resource-result-list-brand-light` | `var(--brand-green-light, #a3f0ae)` | Reserved for future hover/focus tweaks. |

### "Show more" button

| Property | Default | Description |
|----------|---------|-------------|
| `--resource-result-list-more-margin-top` | `32px` | Vertical spacing above the button. |
| `--resource-result-list-more-bg` | `transparent` | Button background (idle). |
| `--resource-result-list-more-bg-hover` | `rgba(17, 223, 129, 0.10)` | Button background (hover). |
| `--resource-result-list-more-border` | `2px solid var(--resource-result-list-brand)` | Border. |
| `--resource-result-list-more-color` | `var(--resource-result-list-brand)` | Text color. |
| `--resource-result-list-more-radius` | `9999px` | Pill border radius. |
| `--resource-result-list-more-padding` | `12px 28px` | Internal padding. |
| `--resource-result-list-more-font-size` | `0.92rem` | Font size. |
| `--resource-result-list-more-font-weight` | `700` | Font weight. |
| `--resource-result-list-more-tracking` | `0.04em` | Letter-spacing. |
| `--resource-result-list-more-focus-ring` | `3px solid rgba(17, 223, 129, 0.45)` | `:focus-visible` ring. |

## Re-fetch behavior

- Fetches on `connectedCallback` so the component renders results immediately
  even when the host doesn't set `filter` before mount.
- Re-fetches whenever `filter` changes by reference (Lit's default change
  detection). **Reassign a fresh object to trigger a refetch** — mutating in
  place will not.
- 250ms debounce on filter changes — chip taps and any other rapid mutations
  are coalesced.
- Aborts the previous in-flight request via `AbortController` on a new fetch
  or on disconnect.
- Late responses are also discarded via a fetch-sequence token (network
  reorder, no-AbortSignal API path).
- Filter changes **reset `_offset` to 0**. "Show more" appends within the
  current filter; a filter change is a new query.

## Accessibility

- Cards inherit accessibility from `<hackathon-resource-card>`: each card is
  `role="button"`, `tabindex="0"`, with an `aria-label` of the resource title.
  Enter and Space activate the card.
- The "Show more" button is a real `<button type="button">` with a visible
  3px brand-green focus ring on `:focus-visible`. Disabled while a fetch is
  in flight.
- Loading state inherits `role="status"` + `aria-live="polite"` from
  `<hackathon-loading-state>`.
- Error state inherits `role="alert"` + `aria-live="assertive"` from
  `<hackathon-error-state>`.
- Empty state inherits `role="status"` from `<hackathon-empty-state>`.
- The summary line ("N resources") is plain prose; assistive tech reads it
  before the grid.
- All transitions honor `prefers-reduced-motion: reduce`.

## Just Exploring rules

When the page passes the Just Exploring filter (typically minimal `{}` plus
small editorial constraints), this component does **NOT** do additional
curation. The page resolves what "spread across demographics/regions" means
— for example by pre-shuffling a curated set, by passing a small
`limit`, or by issuing several scoped fetches and merging. This component
just renders what it's given.

## Out of scope

Per the canonical spec — explicitly cut from the variants:

- **No "Why matched" pills.** Posture chips are not a quiz.
- **No inline filtering UI.** Chips own that.
- **No editorial curation logic for Just Exploring.** Page-side responsibility.
- **No infinite scroll.** Pagination is the explicit "Show more" button — see
  the [Pagination](#pagination--show-more-not-infinite-scroll) section for the
  rationale.

## Dependencies

- **Lit** — `/alera/shared-js/lit.js`
- **Theme tokens** — `/hackathon/ui-shared/theme.js`
- **API client** — `/hackathon/api/api.js` (calls `api.resources.list`)
- **Shared resource card** — `/hackathon/ui-shared/hackathon-resource-card.js`
- **Loading / empty / error** — `/hackathon/ui-shared/hackathon-loading-state.js`, `hackathon-empty-state.js`, `hackathon-error-state.js`
- **Resource data model** — `/hackathon/resource` (the wire shape `api.resources.list()` returns)
