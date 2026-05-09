# resource-result-list

Deterministic, posture-driven result cards for the **Resources Posture** variant.
Calls `api.resources.list(filter)` and renders one card per match with title,
short description, primary-service chip, stage chips, a geography chip, a
free/fee chip, and an optional funding-range chip.

Variant-private to `/hackathon/variants/resources-posture`. The sibling
`resources-quiz` variant has its own `resources-result-list` (plural) and
`resources-posture-chat` will get its own copy too — variant isolation is the
point. Don't reach across.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/variants/resources-posture/resource-result-list.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/variants/resources-posture.js"></script>
```

## Usage

```html
<resource-result-list></resource-result-list>

<script type="module">
  const list = document.querySelector('resource-result-list');

  // The PAGE owns the posture-chip → API-filter translation.
  // Pass the API shape directly.
  list.filter = {
    target_stage: ['idea', 'pre-seed'],
    service_type: ['mentorship', 'training', 'education', 'incubator'],
  };

  // Default ("Just Exploring") = empty filter — shows the full curated browse.
  // list.filter = {};

  list.addEventListener('resource-select', (e) => {
    console.log('selected', e.detail.resource);
  });
</script>
```

The component fetches on mount and again whenever the `filter` property is
**reassigned**. Mutating the existing object will not trigger a refetch — Lit
compares by reference. Always assign a fresh object.

## Posture → filter translation

The five posture chips (Just Starting / Growing / Raising / Scaling / Just
Exploring) map to hand-curated bundles. **The page owns this translation, not
the component.** The component accepts the API-shaped filter only. A typical
mapping (illustrative — the editor decides the actual bundles):

| Posture          | Suggested filter shape                                                                                |
|------------------|-------------------------------------------------------------------------------------------------------|
| Just Starting    | `{ target_stage: ['idea', 'pre-seed'], service_type: ['mentorship', 'training', 'education', 'incubator'] }` |
| Growing          | `{ target_stage: ['seed', 'early'], service_type: ['mentorship', 'marketing-sales', 'talent', 'training'] }` |
| Raising          | `{ funding_type: ['equity', 'convertible', 'safe', 'prize'], service_type: ['accelerator', 'funding-equity'] }` |
| Scaling          | `{ target_stage: ['growth', 'late'], service_type: ['export-trade', 'real-estate', 'gov-agency'] }`   |
| Just Exploring   | `{}` (no filter — the full curated browse)                                                            |

## Properties & Attributes

| Property  | Attribute | Type                         | Default | Description |
|-----------|-----------|------------------------------|---------|-------------|
| `filter`  | —         | `ListResourcesInput`-shaped  | `{}`    | API-shaped filter passed to `api.resources.list()`. JS-only — set as a property. **Reassign to trigger refetch.** |

The accepted filter shape:

```ts
{
  q?:                   string;
  service_type?:        string[];
  target_stage?:        string[];
  target_demographics?: string[];
  industry_focus?:      string[];
  regions_served?:      string[];
  application_type?:    string;
  funding_type?:        string[];
  is_free?:             boolean;
  limit?:               number;   // default 60
  offset?:              number;
}
```

Empty arrays and the `'any'` sentinel are stripped before the request.

## Events

| Event              | Detail               | Bubbles | Composed | Description |
|--------------------|----------------------|---------|----------|-------------|
| `resource-select`  | `{ resource }`       | yes     | yes      | Fired when a card is clicked or activated via keyboard (Enter / Space). The `resource` is the full record returned by the API. |

## Slots

None.

## CSS Custom Properties

All visual values are tokenized. The defaults consume the Hackathon theme
tokens with hard-coded fallbacks matching the Startup-State style guide.

| Property                                              | Default                                              | Description                          |
|-------------------------------------------------------|------------------------------------------------------|--------------------------------------|
| `--resource-result-list-gap`                          | `20px`                                               | Gap between cards in the grid.       |
| `--resource-result-list-text`                         | `var(--text, #ffffff)`                               | Primary text color.                  |
| `--resource-result-list-text-muted`                   | `var(--text-muted, #a8b2d1)`                         | Muted body text.                     |
| `--resource-result-list-brand`                        | `var(--brand-green, #11df81)`                        | Brand accent (hover, focus).         |
| `--resource-result-list-accent-amber`                 | `var(--accent-amber, #e5a11a)`                       | Funding-range chip accent.           |
| `--resource-result-list-card-bg`                      | `var(--bg-elevated, #1a2540)`                        | Card background.                     |
| `--resource-result-list-card-border-color`            | `var(--border, #374355)`                             | Card border color.                   |
| `--resource-result-list-card-border`                  | `1px solid <border-color>`                           | Full border shorthand.               |
| `--resource-result-list-card-radius`                  | `14px`                                               | Card corner radius.                  |
| `--resource-result-list-card-padding`                 | `24px`                                               | Card padding.                        |
| `--resource-result-list-card-gap`                     | `14px`                                               | Vertical gap inside the card.        |
| `--resource-result-list-card-hover-shadow`            | `0 12px 32px -16px rgba(17,223,129,0.35)`            | Hover/focus shadow.                  |
| `--resource-result-list-pill-bg`                      | `var(--bg, #0d192d)`                                 | Generic pill background.             |
| `--resource-result-list-pill-border-color`            | `var(--border, #374355)`                             | Pill border color.                   |
| `--resource-result-list-pill-border`                  | `1px solid <border-color>`                           | Pill border shorthand.               |
| `--resource-result-list-pill-radius`                  | `9999px`                                             | Pill radius.                         |
| `--resource-result-list-pill-padding`                 | `4px 12px`                                           | Pill padding.                        |
| `--resource-result-list-pill-size`                    | `0.78rem`                                            | Pill font size.                      |
| `--resource-result-list-primary-pill-bg`              | `rgba(17,223,129,0.12)`                              | Primary-service chip background.     |
| `--resource-result-list-primary-pill-border`          | `1px solid rgba(17,223,129,0.35)`                    | Primary-service chip border.         |
| `--resource-result-list-primary-pill-color`           | `var(--brand-green, #11df81)`                        | Primary-service chip text.           |
| `--resource-result-list-free-pill-bg`                 | `rgba(17,223,129,0.10)`                              | Free chip background.                |
| `--resource-result-list-free-pill-border`             | `1px solid rgba(17,223,129,0.45)`                    | Free chip border.                    |
| `--resource-result-list-free-pill-color`              | `var(--brand-green, #11df81)`                        | Free chip text.                      |
| `--resource-result-list-funding-pill-bg`              | `rgba(229,161,26,0.10)`                              | Funding-range chip background.       |
| `--resource-result-list-funding-pill-border`          | `1px solid rgba(229,161,26,0.40)`                    | Funding-range chip border.           |
| `--resource-result-list-funding-pill-color`           | `var(--accent-amber, #e5a11a)`                       | Funding-range chip text.             |
| `--resource-result-list-summary-color`                | `var(--text-muted, #a8b2d1)`                         | Result-count summary line color.     |
| `--resource-result-list-summary-size`                 | `0.85rem`                                            | Result-count summary line size.      |
| `--resource-result-list-summary-tracking`             | `0.04em`                                             | Result-count summary letter-spacing. |

## States

| State    | Treatment |
|----------|-----------|
| Loading  | `<hackathon-loading-state variant="skeleton" lines="6">`. |
| Error    | `<hackathon-error-state retryable>` with the server's error message. The retry button re-fires the fetch. |
| Empty    | `<hackathon-empty-state>` titled "No matches yet" with the hint "Try a different posture or tap Just Exploring." (Not expected to fire under normal data given 220+ seeded resources, but handled.) |
| Loaded   | Result-count summary line + responsive auto-fill grid of cards. |

## Card markup

Each card shows, in order:

1. **Title** — bold white, `<h3>`.
2. **Short description** — muted, clamped to 2 lines.
3. **Service & stage row** — a primary-service chip (brand-green tint) plus up to 3 stage chips (neutral, `'any'` filtered out).
4. **Geography & cost row** — first `regions_served` (with `+N` if more) or `geographic_scope` fallback; free / fee summary; funding-amount range (amber tint, only when present).

Cards are `<article role="button" tabindex="0">` so they're keyboard-activatable. `Enter` and `Space` both fire `resource-select`; mouse click fires the same event with no key qualifier.

## Fetch behaviour

- Fetches on `connectedCallback`, and again whenever `filter` changes by reference.
- A sequence token discards stale resolutions when filters change rapidly.
- An `AbortController` cancels in-flight requests when superseded or when the component disconnects.
- Default `limit` is 60 if the caller hasn't set one.

## Accessibility

- Loading state inherits `role="status"` + `aria-live="polite"` from `<hackathon-loading-state>`.
- Error state inherits `role="alert"` + `aria-live="assertive"` from `<hackathon-error-state>`.
- Cards expose `role="button"`, `tabindex="0"`, and `aria-label` matching the title.
- Focus styling: 3px brand-green halo on `:focus-visible`.

## Dependencies

- **Lit** — `/alera/shared-js/lit.js`
- **Theme tokens** — `/hackathon/ui-shared/theme.js` (CSS custom properties; component ships hex fallbacks)
- **API client** — `/hackathon/api/api.js` (calls `api.resources.list`)
- **Loading / empty / error** — `/hackathon/ui-shared/hackathon-loading-state.js`, `hackathon-empty-state.js`, `hackathon-error-state.js`
- **Resource data model** — `/hackathon/resource` (informs the closed-enum pretty-printer maps and the wire-shape mirror)
