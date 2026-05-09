# hackathon-loading-state

Branded loading indicator for hackathon pages. Two visual variants: a brand-green animated logo motif (`spinner`) or a shimmering skeleton paragraph (`skeleton`).

Both variants honor `prefers-reduced-motion` and expose `role="status"` + `aria-live="polite"` so screen readers announce the loading affordance.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/ui-shared/hackathon-loading-state.js"></script>

<!-- Or via the parent swarm bundle (includes every ui-shared component) -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

## Usage

```html
<!-- Default spinner -->
<hackathon-loading-state></hackathon-loading-state>

<!-- Skeleton paragraph -->
<hackathon-loading-state variant="skeleton" lines="4"></hackathon-loading-state>
```

## Properties & Attributes

| Property  | Attribute | Type                       | Default     | Description |
|-----------|-----------|----------------------------|-------------|-------------|
| `variant` | `variant` | `'spinner' \| 'skeleton'`  | `'spinner'` | Which visual to render. Reflected to the attribute. |
| `lines`   | `lines`   | `number`                   | `3`         | Number of skeleton lines (only used when `variant="skeleton"`). Coerced to a positive integer; values `< 1` render a single line. |

## Events

None.

## Slots

None.

## CSS Custom Properties

| Property | Default | Description |
|----------|---------|-------------|
| `--hackathon-loading-state-color` | `var(--brand-green, #11df81)` | Spinner stroke + fill color. |
| `--hackathon-loading-state-skeleton-bg` | `var(--bg-elevated, #1a2540)` | Skeleton base color. |
| `--hackathon-loading-state-skeleton-shimmer` | `var(--border, #374355)` | Skeleton shimmer highlight color. |
| `--hackathon-loading-state-size` | `48px` | Spinner SVG size. |
| `--hackathon-loading-state-line-height` | `14px` | Height of each skeleton line. |
| `--hackathon-loading-state-line-gap` | `12px` | Vertical gap between skeleton lines. |
| `--hackathon-loading-state-line-radius` | `4px` | Skeleton line corner radius. |
| `--hackathon-loading-state-padding` | `24px` | Outer padding around the indicator. |

The defaults pull from the global theme tokens set by [`/hackathon/ui-shared/theme`](../../js-libs/theme/) with hard-coded fallbacks matching the Startup-State palette in the style guide.

## States

- **Spinner** — a brand-green inverted-triangle logo motif animated with the style guide's logo-pulse keyframes (2s ease-in-out, scale + opacity + drop-shadow).
- **Skeleton** — `lines` rounded rectangles with a shimmer animation. Line widths are staggered (100% / 92% / 78%) so the shape reads as a paragraph; the last line is always shortened to 60%.

## Accessibility

- Both variants render with `role="status"` and `aria-live="polite"`, plus `aria-label="Loading"`.
- Animations are suppressed under `prefers-reduced-motion: reduce`.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Theme** (`/hackathon/ui-shared/theme.js`) — provides the `--brand-green`, `--bg-elevated`, `--border` tokens consumed via CSS custom properties.
