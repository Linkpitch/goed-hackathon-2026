# resources-result-list

Personalized result cards for the Resources Quiz variant. Calls
`api.resources.list(filters)` and renders one card per match with title,
short description, top-3 key offerings, application-type badge, and a
**"Why matched"** pill row that explains which filter dimensions hit.

Variant-private to `/hackathon/variants/resources-quiz`. The page passes
in a filter object derived from the quiz answers; this component owns
the fetch, the loading/empty/error states, and the visual layout.

## Installation

```html
<script type="module" src="/hackathon/variants/resources-quiz/resources-result-list.js"></script>
```

(Or load the parent swarm bundle: `/hackathon/variants/resources-quiz.js`.)

## Usage

```html
<resources-result-list></resources-result-list>

<script type="module">
  const list = document.querySelector('resources-result-list');
  list.filters = {
    target_stage: ['pre-seed'],
    service_type: ['mentorship', 'accelerator'],
    industry_focus: ['software-it'],
    target_demographics: [],
  };
</script>
```

The component fetches on mount and again whenever the `filters`
property is reassigned. Callers should always reassign a fresh object
(rather than mutate the existing one) to trigger a re-fetch — Lit's
change detection compares by reference.

## Properties & Attributes

| Property  | Attribute | Type                      | Default | Description                                                                                                |
|-----------|-----------|---------------------------|---------|------------------------------------------------------------------------------------------------------------|
| `filters` | —         | `ListResourcesInput`-like | `{}`    | Filter object passed to `api.resources.list()`. JS-only — set as a property. Re-assign to trigger refetch. |

The filter shape mirrors `ListResourcesInput` from the hackathon API
lib; only fields the page needs to populate are read:
`target_stage[]`, `service_type[]`, `industry_focus[]`,
`target_demographics[]`, `application_type`, `funding_type[]`, `is_free`,
`q`, `limit`, `offset`.

Empty arrays and the `'any'` sentinel are stripped before the request —
the API treats absent and empty identically, and `'any'` is a
resource-side value, not a filter-side one.

## Events

None. The component is a pure read view.

## Slots

None.

## CSS Custom Properties

| Property                                          | Default                                    | Description                       |
|---------------------------------------------------|--------------------------------------------|-----------------------------------|
| `--resources-result-list-gap`                     | `20px`                                     | Gap between cards in the grid     |
| `--resources-result-list-text`                    | `var(--text, #ffffff)`                     | Primary text color                |
| `--resources-result-list-text-muted`              | `var(--text-muted, #a8b2d1)`               | Muted text                        |
| `--resources-result-list-brand`                   | `var(--brand-green, #11df81)`              | Brand accent                      |
| `--resources-result-list-brand-light`             | `var(--brand-green-light, #a3f0ae)`        | Brand hover                       |
| `--resources-result-list-brand-dark`              | `var(--brand-green-dark, #04813e)`         | Reserved                          |
| `--resources-result-list-accent-amber`            | `var(--accent-amber, #e5a11a)`             | Application-type badge accent     |
| `--resources-result-list-card-bg`                 | `var(--bg-elevated, #2f3d5a)`              | Card background                   |
| `--resources-result-list-card-border-color`       | `var(--border, #374355)`                   | Card border color                 |
| `--resources-result-list-card-border`             | `1px solid <border-color>`                 | Card border shorthand             |
| `--resources-result-list-card-radius`             | `14px`                                     | Card corner radius                |
| `--resources-result-list-card-padding`            | `24px`                                     | Card padding                      |
| `--resources-result-list-card-gap`                | `14px`                                     | Vertical gap inside the card      |
| `--resources-result-list-pill-bg`                 | `var(--bg, #0d192d)`                       | Generic pill background           |
| `--resources-result-list-pill-border-color`       | `var(--border, #374355)`                   | Pill border color                 |
| `--resources-result-list-pill-border`             | `1px solid <border-color>`                 | Pill border shorthand             |
| `--resources-result-list-pill-radius`             | `9999px`                                   | Pill radius                       |
| `--resources-result-list-pill-padding`            | `4px 12px`                                 | Pill padding                      |
| `--resources-result-list-pill-size`               | `0.78rem`                                  | Pill font size                    |
| `--resources-result-list-match-bg`                | `rgba(17,223,129,0.12)`                    | "Why matched" pill background     |
| `--resources-result-list-match-border`            | `1px solid rgba(17,223,129,0.35)`          | "Why matched" pill border         |
| `--resources-result-list-match-color`             | `var(--brand-green, #11df81)`              | "Why matched" pill text color     |
| `--resources-result-list-summary-color`           | `var(--text-muted, #a8b2d1)`               | Match-count summary line color    |
| `--resources-result-list-summary-size`            | `0.85rem`                                  | Match-count summary line size     |

## States

- **Loading** — full-width card with a brand-green spinner and a
  "Finding your matches…" headline. Marked `role="status"` and
  `aria-live="polite"`.
- **Error** — same shape, amber title, error message in muted text.
  Marked `role="alert"`.
- **Empty** — same shape, friendly "No matches yet" with a hint to
  widen the answers.
- **Loaded** — match-count summary line ("12 matches for your answers")
  plus a responsive auto-fill grid of cards. Each card shows title,
  application-type badge, short description, up to 3 key offerings as
  pills, and a "Why this matched" block listing every filter dimension
  the resource intersected.

## "Why matched" logic

The component computes match reasons client-side from the resource
record + the active filters. For each dimension:

| Filter dimension      | Pill label | Match rule                                                                                                            |
|-----------------------|------------|-----------------------------------------------------------------------------------------------------------------------|
| `target_stage`        | "Stage"    | Resource's `target_stage[]` contains the filter value, OR contains `'any'`/is empty (treated as a permissive match).  |
| `service_type`        | "Need"     | Intersection between resource's `service_type[]` and the filter array; the first 1–2 hits are shown explicitly.       |
| `industry_focus`      | "Industry" | Same shape as stage — exact match preferred, `'any'`/empty falls back to "(cross-industry)".                          |
| `target_demographics` | "For"      | Same shape as service_type — explicit hits first; otherwise "(open to all)" if the resource lists `'any'` or nothing. |

This logic is intentionally generous on `'any'` / empty arrays — a
resource that doesn't restrict its audience should still surface as a
match for narrower founder filters, with the pill making the looseness
explicit.

## Accessibility

- Cards are `<article>` elements with an `<h3>` title, so the page
  retains a sensible heading hierarchy.
- The loading state is `role="status"` + `aria-live="polite"`; the
  error state is `role="alert"`.
- Each card link opens in a new tab with `rel="noopener noreferrer"`.

## Dependencies

- **Lit** — `/alera/shared-js/lit.js`
- **Theme tokens** — `/hackathon/ui-shared/theme.js` (CSS custom
  properties only; the component ships hex fallbacks)
- **API client** — `/hackathon/api/api.js` (calls `api.resources.list`)
- **Resource data model** — `/hackathon/resource` (informs the closed-enum
  pretty-printer maps and the match-derivation logic)
