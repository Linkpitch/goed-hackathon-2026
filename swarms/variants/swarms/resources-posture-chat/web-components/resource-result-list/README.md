# resource-result-list

Card-grid result list for the **Resources — Posture & Chat** variant. Given an API-shaped `filter` object, fetches `/hackathon/api list-resources` and renders one card per match. Loading, empty, and error states use the shared `hackathon-loading-state`, `hackathon-empty-state`, and `hackathon-error-state` components from `/hackathon/ui-shared`.

This component is **variant-private** to `/hackathon/variants/resources-posture-chat`. The sibling `resources-posture` and `resources-quiz` variants have their own copies. Variant isolation is the point — copies diverge as variants explore different visual treatments.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/variants/resources-posture-chat/resource-result-list.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/variants/resources-posture-chat.js"></script>
```

## Usage

The host page owns the chip-filter state and is responsible for translating chip taps (and chat-driven mutations) into the API-shaped `filter` shape this component accepts. The component just fetches and renders.

```html
<resource-result-list id="results"></resource-result-list>

<script type="module">
  const list = document.getElementById('results');

  // "Just Starting" posture chip → idea/pre-seed bundle
  list.filter = {
    target_stage: ['idea', 'pre-seed'],
  };

  // Refine via demographics chip
  list.filter = {
    target_stage: ['idea', 'pre-seed'],
    target_demographics: ['veteran'],
    regions_served: ['wasatch-front'],
  };

  // Listen for card taps — the page owns navigation
  list.addEventListener('resource-select', (e) => {
    const { resource } = e.detail;
    if (resource.application_url) {
      window.open(resource.application_url, '_blank', 'noopener');
    } else {
      window.location.href = `/hackathon/resource/${resource.slug}`;
    }
  });
</script>
```

To trigger a refetch, **assign a fresh `filter` object** — the component compares by reactive-property identity, not by deep equality. Mutating the existing object in place will not refetch.

## Properties & Attributes

| Property   | Attribute   | Type                  | Default | Description |
|------------|-------------|-----------------------|---------|-------------|
| `filter`   | —           | `ListResourcesInput`  | `{}`    | API-shaped filter object passed straight through to `api.resources.list()`. Keys mirror the `list-resources` routine: `q`, `service_type[]`, `target_stage[]`, `target_demographics[]`, `industry_focus[]`, `geographic_scope`, `regions_served[]`, `application_type`, `funding_type[]`, `is_free`, `limit`, `offset`. The page is responsible for translating chip state into this shape. |
| `pageSize` | `page-size` | `number`              | `60`    | Default `limit` value when the filter doesn't specify one. |

### Filter sanitization

Before each request, the component:

- Drops empty arrays.
- Strips the `'any'` sentinel from `target_stage`, `target_demographics`, and `industry_focus` (the data model uses `'any'` as a resource-side value, not a filter-side one — sending it would filter to only resources that literally list `'any'`).
- Drops empty strings on scalar fields.

This means the page can hand over chip state directly without worrying about the resource-side `'any'` semantics.

### Re-fetch behavior

- Re-fetches whenever `filter` changes (assign a new object reference to trigger).
- 250 ms debounce — chip taps and chat-driven updates often fire in bursts.
- Aborts the previous in-flight request on a new fetch.
- Late responses (network reorder) are discarded via a fetch-sequence token.
- Initial fetch happens in `connectedCallback()` so the component renders results immediately even when the host doesn't set `filter` before mount.

## Events

| Event             | Detail                  | Bubbles | Composed | Description |
|-------------------|-------------------------|---------|----------|-------------|
| `resource-select` | `{ resource: Resource }`| yes     | yes      | Fired when a card is clicked or activated via Enter/Space. The page decides what to do (navigate, open `application_url`, open a detail modal, etc.). |

The `Resource` type matches the `/hackathon/resource` data model — the same shape `api.resources.list()` returns.

## Slots

None. The component is self-contained; loading / empty / error states use the shared state components internally.

## CSS Custom Properties

All visual styling is driven by CSS custom properties. Defaults pull from the global hackathon theme tokens (`--bg`, `--bg-elevated`, `--border`, `--text`, `--text-muted`, `--brand-green`, `--brand-green-light`, `--accent-amber`) with hard-coded fallbacks matching the Startup-State palette in the style guide.

### Layout

| Property | Default | Description |
|----------|---------|-------------|
| `--resource-result-list-gap` | `20px` | Gap between cards in the grid. |
| `--resource-result-list-summary-color` | `var(--text-muted, #a8b2d1)` | Color of the "N resources" summary line above the grid. |
| `--resource-result-list-summary-size` | `0.85rem` | Font size of the summary line. |

### Card chrome

| Property | Default | Description |
|----------|---------|-------------|
| `--resource-result-list-card-bg` | `var(--bg-elevated, #2f3d5a)` | Card background. |
| `--resource-result-list-card-border-color` | `var(--border, #374355)` | Card border color. |
| `--resource-result-list-card-border` | `1px solid var(--resource-result-list-card-border-color)` | Full border shorthand. |
| `--resource-result-list-card-radius` | `14px` | Card corner radius. |
| `--resource-result-list-card-padding` | `24px` | Card internal padding. |
| `--resource-result-list-card-gap` | `14px` | Vertical gap between card sections. |
| `--resource-result-list-card-hover-shadow` | `0 12px 32px -16px rgba(17, 223, 129, 0.35)` | Hover-state box-shadow. |

### Typography

| Property | Default | Description |
|----------|---------|-------------|
| `--resource-result-list-text` | `var(--text, #ffffff)` | Primary text color (titles, chips). |
| `--resource-result-list-text-muted` | `var(--text-muted, #a8b2d1)` | Description text color. |
| `--resource-result-list-title-size` | `1.1rem` | Card title font size. |
| `--resource-result-list-title-weight` | `700` | Card title weight. |
| `--resource-result-list-desc-size` | `0.92rem` | Description font size. |
| `--resource-result-list-desc-line-height` | `1.5` | Description line height. |
| `--resource-result-list-desc-clamp` | `2` | Number of lines before the description is truncated with an ellipsis. |

### Chips

| Property | Default | Description |
|----------|---------|-------------|
| `--resource-result-list-chip-bg` | `var(--bg, #0d192d)` | Default chip background. |
| `--resource-result-list-chip-border-color` | `var(--border, #374355)` | Default chip border color. |
| `--resource-result-list-chip-border` | `1px solid var(--resource-result-list-chip-border-color)` | Full border shorthand. |
| `--resource-result-list-chip-radius` | `9999px` | Chip corner radius (pill). |
| `--resource-result-list-chip-padding` | `4px 12px` | Chip padding. |
| `--resource-result-list-chip-size` | `0.78rem` | Chip font size. |
| `--resource-result-list-chip-color` | `var(--text, #ffffff)` | Default chip text color. |
| `--resource-result-list-chip-primary-bg` | `rgba(17, 223, 129, 0.14)` | Primary-service / Free chip background. |
| `--resource-result-list-chip-primary-border` | `1px solid rgba(17, 223, 129, 0.45)` | Primary chip border. |
| `--resource-result-list-chip-primary-color` | `var(--brand-green, #11df81)` | Primary chip text color. |
| `--resource-result-list-chip-funding-bg` | `rgba(229, 161, 26, 0.14)` | Funding-amount chip background. |
| `--resource-result-list-chip-funding-border` | `1px solid rgba(229, 161, 26, 0.45)` | Funding chip border. |
| `--resource-result-list-chip-funding-color` | `var(--accent-amber, #e5a11a)` | Funding chip text color. |
| `--resource-result-list-brand` | `var(--brand-green, #11df81)` | Hover border / focus accent color. |
| `--resource-result-list-brand-light` | `var(--brand-green-light, #a3f0ae)` | Reserved (currently unused). |
| `--resource-result-list-accent-amber` | `var(--accent-amber, #e5a11a)` | Reserved (currently unused). |

## Card markup

Each card displays:

- **Title** — bold, white, prominent.
- **Short description** — 1–2 line clamp, muted color.
- **Primary service chip** — brand-green tinted (e.g. "Accelerator", "Grants").
- **Up to 3 stage chips** — small neutral pills (e.g. "Pre-seed", "Seed").
- **Geography chip** — first `regions_served` entry with a `+N` overflow indicator if present, otherwise `geographic_scope`.
- **Cost chip** — green "Free" pill when `is_free === true`, otherwise a truncated `fee_summary` if present.
- **Funding amount chip** — amber-tinted, only rendered when `funding_amount_range` is non-empty.

The whole card is the click target. Card content is informational; the host page decides where a tap leads via the `resource-select` event.

## States

- **Loading** — `<hackathon-loading-state variant="skeleton" lines="6">`. Shimmering paragraph skeleton.
- **Empty** — `<hackathon-empty-state title="NO MATCHES YET" description="No matches yet — try a different posture, ask in the chat below, or tap Just Exploring." icon="search">`. The "chat below" cue is variant-specific — this variant has chat, the sibling `resources-posture` variant does not.
- **Error** — `<hackathon-error-state title="Couldn't load resources" retryable>` with the API error message. The retry button calls `_fetch()` immediately.

## Accessibility

- Each card is `role="button"`, `tabindex="0"`, with an `aria-label` of "{title} — view details".
- Enter and Space activate the card and emit `resource-select`.
- Visible focus ring (3px brand-green halo) on `:focus-visible`.
- The summary line ("N resources") is plain prose; assistive tech reads it before the grid.
- Loading, empty, and error states inherit the accessibility behavior of the shared `hackathon-*-state` components (`role="status"` / `role="alert"` as appropriate).

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Theme** (`/hackathon/ui-shared/theme.js`) — global token defaults.
- **API** (`/hackathon/api/api.js`) — `api.resources.list()` and the `Resource` / `ListResourcesInput` types.
- **`<hackathon-loading-state>`** (`/hackathon/ui-shared/hackathon-loading-state.js`)
- **`<hackathon-empty-state>`** (`/hackathon/ui-shared/hackathon-empty-state.js`)
- **`<hackathon-error-state>`** (`/hackathon/ui-shared/hackathon-error-state.js`)

## Related

- **`posture-chip-grid`** (sibling, scaffolded separately) — owns chip selection, emits chip-state changes that the page maps into `filter`.
- **`chip-chat-input`** (sibling, scaffolded separately) — sticky-bottom chat input that mutates chip state via LLM.
