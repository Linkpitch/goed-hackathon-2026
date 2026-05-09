# hackathon-empty-state

Bordered "nothing here yet" card for hackathon pages. A required title, optional description, optional brand icon, and a `cta` slot for a button or link.

Card chrome matches style-guide §6: `--bg-elevated` background, 1px `--border`, 12px corner radius, generous internal padding, centered content.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/ui-shared/hackathon-empty-state.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

## Usage

```html
<hackathon-empty-state
  title="No results yet"
  description="Try adjusting your filters or search terms."
  icon="search"
>
  <a slot="cta" href="/resources">Browse all resources</a>
</hackathon-empty-state>
```

## Properties & Attributes

| Property      | Attribute     | Type      | Default | Description |
|---------------|---------------|-----------|---------|-------------|
| `title`       | `title`       | `string`  | `""`    | **Required.** Section-heading-styled card title (all-caps, letter-spaced, brand green per style guide). |
| `description` | `description` | `string`  | `""`    | Optional muted body copy below the title. |
| `icon`        | `icon`        | `string`  | `""`    | Optional inline icon. Reflected to the attribute. Recognized values: `search`, `inbox`, `star`, `compass`. Unknown values render no icon (forward-compatible). |

## Events

None.

## Slots

| Slot    | Description |
|---------|-------------|
| `cta`   | A button or link to project below the description. The slot wrapper is hidden entirely when no nodes are slotted, so spacing stays tight in the no-CTA case. |

## CSS Custom Properties

| Property | Default | Description |
|----------|---------|-------------|
| `--hackathon-empty-state-bg` | `var(--bg-elevated, #1a2540)` | Card background. |
| `--hackathon-empty-state-border-color` | `var(--border, #374355)` | Card border color. |
| `--hackathon-empty-state-border` | `1px solid var(--hackathon-empty-state-border-color)` | Full border shorthand (override to change weight/style). |
| `--hackathon-empty-state-radius` | `12px` | Card corner radius. |
| `--hackathon-empty-state-padding` | `32px` | Internal padding. |
| `--hackathon-empty-state-title-color` | `var(--brand-green, #11df81)` | Title text color. |
| `--hackathon-empty-state-text-color` | `var(--text-muted, #a8b2d1)` | Description color. |
| `--hackathon-empty-state-icon-color` | `var(--text-muted, #a8b2d1)` | Icon stroke color. |
| `--hackathon-empty-state-icon-size` | `48px` | Icon box size. |
| `--hackathon-empty-state-title-size` | `1rem` | Title font size. |
| `--hackathon-empty-state-title-tracking` | `0.12em` | Title letter-spacing. |
| `--hackathon-empty-state-gap` | `16px` | Vertical gap between icon, title, description, and slot. |

## States

- **Title only** — only the title renders.
- **Title + description** — the description sits below the title in muted body color.
- **With icon** — the icon renders above the title at `--hackathon-empty-state-icon-size`.
- **With CTA** — slotted content appears below the description; the wrapper auto-hides when the slot is empty.

## Accessibility

- The card is rendered with `role="status"` so assistive tech announces it as a status region.
- The icon is decorative (`aria-hidden="true"`); the title carries the meaning.
- Add `tabindex="0"` to slotted CTAs as appropriate — focus management is left to the caller.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Theme** (`/hackathon/ui-shared/theme.js`) — provides `--bg-elevated`, `--border`, `--brand-green`, `--text-muted` tokens.
