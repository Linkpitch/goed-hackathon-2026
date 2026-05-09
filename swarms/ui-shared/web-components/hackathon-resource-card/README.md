# hackathon-resource-card

The shared resource card — the single source of truth for resource visuals across the site. Used by the canonical Resources Navigator and any future product surface that lists resources. Renders a single `resource` record (full or partial) as an equal-height clickable card with title, truncated description, and a row of closed-vocabulary chips (primary service, stage, geography, free/fee, funding range, application type).

Click or press Enter / Space to activate — the card fires a `resource-select` event with `{ slug, id }`. Host pages own navigation; the card itself never links out.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/ui-shared/hackathon-resource-card.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

## Usage

The `resource` field is set as a JS property — there's no attribute form because resource records are objects, not strings.

```html
<hackathon-resource-card id="card"></hackathon-resource-card>

<script>
  const card = document.getElementById('card');

  card.resource = {
    id: '2543',
    slug: 'utah-dws',
    title: 'Utah Department of Workforce Services',
    short_description: 'Free job posting, candidate search, and workforce training resources for Utah employers.',
    primary_service: 'gov-agency',
    target_stage: ['any'],
    geographic_scope: 'statewide',
    regions_served: ['statewide'],
    is_free: true,
    application_type: 'self-serve',
  };

  card.addEventListener('resource-select', (e) => {
    const { slug, id } = e.detail;
    window.location.href = `/resources/${slug}`;
  });
</script>
```

In a list, the card is designed to fill its grid cell. The host grid sets the cells; the card sets `height: 100%` and pins its trailing pill row to the bottom so sparse and full cards align cleanly:

```html
<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 20px;
  }
</style>

<div class="grid">
  <hackathon-resource-card></hackathon-resource-card>
  <hackathon-resource-card></hackathon-resource-card>
  <!-- ... -->
</div>
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `resource` | *(property only)* | `Resource \| null` | `null` | Full or partial resource record. When `null` or not an object, the component renders nothing. |

The `Resource` shape mirrors the `/hackathon/resource` data model. `id` and `slug` are required for the `resource-select` payload to fire; every other field is optional and the card renders only the chips it has data for.

| Resource field | Used for |
|---|---|
| `id` | `resource-select` detail. **Required** for the event to fire. |
| `slug` | `resource-select` detail. **Required** for the event to fire. |
| `title` | Card heading. Omitted when empty. |
| `short_description` | Body copy under the title (2-line CSS clamp). |
| `primary_service` | Primary-service chip (brand-green tint). Closed vocabulary. |
| `target_stage` | Stage chips. `"any"` is filtered out. Up to 3 shown; rest collapsed to a `+N` chip. |
| `regions_served` | Geography chip — first entry, with `+N` overflow when multiple. |
| `geographic_scope` | Geography chip — fallback when `regions_served` is empty. |
| `is_free` | `✓ Free` chip (brand-green tint) when `=== true`. |
| `fee_summary` | Fee chip — fallback when `is_free !== true` and the field is non-empty. |
| `funding_amount_range` | Funding chip (amber tint) when non-empty. Prettified: `"5000-50000"` → `"$5K–$50K"`, `"1000000"` → `"$1M"`. Falls back to the raw string when it doesn't parse. |
| `application_type` | Application-type chip with friendly label (`application` → "Apply", etc.). |

## Events

| Event | Detail | Description |
|---|---|---|
| `resource-select` | `{ slug: string, id: string }` | Fired when the card is clicked or activated via Enter / Space. Bubbles and crosses shadow boundaries. The host page is expected to route to the resource detail using `slug`. The event does **not** fire when `resource.id` or `resource.slug` is missing. |

## Slots

None. The card composition is fixed — every product surface that lists resources should render the same visuals.

## CSS Custom Properties

All visual decisions are exposed as `--hackathon-resource-card-*` tokens. The defaults pull from the `/hackathon/ui-shared/theme` design tokens (`--bg`, `--bg-elevated`, `--border`, `--text`, `--text-muted`, `--brand-green`, `--accent-amber`).

### Card chrome

| Property | Default | Description |
|---|---|---|
| `--hackathon-resource-card-bg` | `var(--bg-elevated, #2f3d5a)` | Card background. |
| `--hackathon-resource-card-border-color` | `var(--border, #374355)` | Card border color. |
| `--hackathon-resource-card-border` | `1px solid var(--hackathon-resource-card-border-color)` | Full border shorthand. |
| `--hackathon-resource-card-radius` | `14px` | Corner radius. |
| `--hackathon-resource-card-padding` | `24px` | Internal padding. |
| `--hackathon-resource-card-gap` | `14px` | Vertical gap between blocks (title / desc / pill rows). |
| `--hackathon-resource-card-hover-shadow` | `0 12px 32px -16px rgba(17, 223, 129, 0.35)` | Hover/focus shadow — soft brand-green glow. |
| `--hackathon-resource-card-focus-ring` | `0 0 0 3px rgba(17, 223, 129, 0.4)` | `:focus-visible` ring (added on top of the hover shadow). |
| `--hackathon-resource-card-transition` | `border-color 160ms ease, transform 160ms ease, box-shadow 160ms ease` | Hover/focus transition shorthand. |

### Typography

| Property | Default | Description |
|---|---|---|
| `--hackathon-resource-card-font-family` | `system-ui, -apple-system, sans-serif` | Base font family. |
| `--hackathon-resource-card-text` | `var(--text, #ffffff)` | Title and default text color. |
| `--hackathon-resource-card-text-muted` | `var(--text-muted, #a8b2d1)` | Description and de-emphasized text. |
| `--hackathon-resource-card-brand` | `var(--brand-green, #11df81)` | Brand green — hover border, primary/free pill accent. |
| `--hackathon-resource-card-accent-amber` | `var(--accent-amber, #e5a11a)` | Amber accent — funding-range pill. |
| `--hackathon-resource-card-title-size` | `1.1rem` | Title font size. |
| `--hackathon-resource-card-title-weight` | `700` | Title font weight. |
| `--hackathon-resource-card-title-line` | `1.25` | Title line-height. |
| `--hackathon-resource-card-desc-size` | `0.92rem` | Description font size. |
| `--hackathon-resource-card-desc-line` | `1.5` | Description line-height. |
| `--hackathon-resource-card-desc-clamp` | `2` | Number of lines before truncation. |

### Pill base

| Property | Default | Description |
|---|---|---|
| `--hackathon-resource-card-pill-bg` | `var(--bg, #0d192d)` | Default pill background. |
| `--hackathon-resource-card-pill-border-color` | `var(--border, #374355)` | Default pill border color. |
| `--hackathon-resource-card-pill-border` | `1px solid var(--hackathon-resource-card-pill-border-color)` | Default pill border shorthand. |
| `--hackathon-resource-card-pill-color` | `var(--text, #ffffff)` | Default pill text color. |
| `--hackathon-resource-card-pill-radius` | `9999px` | Pill corner radius. |
| `--hackathon-resource-card-pill-padding` | `4px 12px` | Pill padding. |
| `--hackathon-resource-card-pill-size` | `0.78rem` | Pill font size. |
| `--hackathon-resource-card-pill-gap` | `6px` | Gap between pills in a row. |

### Pill variants

| Property | Default | Description |
|---|---|---|
| `--hackathon-resource-card-primary-pill-bg` | `rgba(17, 223, 129, 0.12)` | Primary-service pill background. |
| `--hackathon-resource-card-primary-pill-border` | `1px solid rgba(17, 223, 129, 0.35)` | Primary-service pill border. |
| `--hackathon-resource-card-primary-pill-color` | `var(--brand-green, #11df81)` | Primary-service pill text color. |
| `--hackathon-resource-card-free-pill-bg` | `rgba(17, 223, 129, 0.10)` | "✓ Free" pill background. |
| `--hackathon-resource-card-free-pill-border` | `1px solid rgba(17, 223, 129, 0.45)` | "✓ Free" pill border. |
| `--hackathon-resource-card-free-pill-color` | `var(--brand-green, #11df81)` | "✓ Free" pill text color. |
| `--hackathon-resource-card-funding-pill-bg` | `rgba(229, 161, 26, 0.10)` | Funding-range pill background. |
| `--hackathon-resource-card-funding-pill-border` | `1px solid rgba(229, 161, 26, 0.40)` | Funding-range pill border. |
| `--hackathon-resource-card-funding-pill-color` | `var(--accent-amber, #e5a11a)` | Funding-range pill text color. |

## States

- **No resource** (`resource` is `null` or not an object) — the component renders nothing. Safe to drop in unconditionally while data is loading.
- **Minimal record** — only required fields (`id`, `slug`) plus `title` will render a card with title and empty pill rows. Pill rows render as empty `<ul>` elements but take no visible chrome (no chips, no padding fill).
- **Full record** — title + description + service+stage row + geography/cost/funding/application row, all chips populated.
- **Hover / focus** — the card lifts 2px, the border turns brand-green, and a soft glow shadow appears. `:focus-visible` adds a ring on top of the glow for keyboard users.

## Accessibility

- The card root is `<article role="button" tabindex="0">` with `aria-label` set to the resource title (or `"Resource"` when title is missing). Screen readers announce it as a button.
- Keyboard activation: Enter and Space both fire `resource-select`. Space's default scroll is suppressed.
- Pill rows are wrapped in `<ul>` with `aria-label` describing their content; chips are `<li>` elements with their text content.
- Color is never the only signal — `is_free`, funding range, and stage are all rendered as readable text.
- The funding pill's amber accent + `✓` glyph for free resources both work in monochrome.

## Out of Scope

Per the spec:
- **No "Why matched" pills.** Those are quiz-variant-only and don't belong on the canonical card.
- **No inline apply button.** The card itself is the click target; host pages link out from the detail page.
- **No funding-type chip.** The funding range chip is the only funding-shaped surface; `funding_type` (grant/loan/equity/...) is detail-page material.

## Dependencies

- **Lit** — `/alera/shared-js/lit.js`
- **Theme** — `/hackathon/ui-shared/theme.js` (provides `--bg`, `--bg-elevated`, `--border`, `--text`, `--text-muted`, `--brand-green`, `--accent-amber`)
- **Data model** — `/hackathon/resource` (the wire shape mirrored by the inline `Resource` interface)
