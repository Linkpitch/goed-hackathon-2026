# posture-chip-grid

Identity-by-posture chip grid for the Resources Navigator's **posture + chat** variant. Renders five tall, breathable, single-select chips that map a founder's self-described posture to a hand-curated resource bundle:

- **Just Starting** — Idea-stage, entity formation, business basics
- **Growing** — Customers, hiring, working capital
- **Raising** — Equity, investors, accelerators
- **Scaling** — Late-stage, exports, growth capital
- **Just Exploring** — Show me what's out there *(rendered as a peer chip below an "or" divider, the implicit default)*

In this variant, the chips also serve as a **visible record of what the chat LLM just decided**. Active state animates over 300ms, and a public `pulseChip(key)` method triggers a brief scale + green-ring pulse to flag chips the LLM just touched. This makes LLM mistakes one-tap-correctable and the chip-mutation pattern demo-resilient.

Belongs to the `/hackathon/variants/resources-posture-chat` variant only — explicitly **not** shared with the sibling `resources-posture` variant. Each variant owns its own copy.

## Installation

Auto-discovered, served at the component's swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/variants/resources-posture-chat/posture-chip-grid.js"></script>

<!-- Or load via the variant's bundled JS -->
<script type="module" src="/hackathon/variants/resources-posture-chat.js"></script>
```

The component reads its theme tokens (`--brand-green`, `--bg`, `--text`, `--text-muted`) from `:root`, which are injected by `applyTheme()` from `/hackathon/ui-shared/theme.js`. The page shell handles that — no per-component setup needed.

## Usage

```html
<posture-chip-grid id="postures"></posture-chip-grid>
<script type="module">
  const grid = document.getElementById('postures');

  // User-driven changes arrive as events.
  grid.addEventListener('posture-change', (e) => {
    console.log('user picked', e.detail.value, '(source =', e.detail.source, ')');
    // → applyFilterState(e.detail.value)
  });

  // LLM-driven changes are property writes + an optional pulse.
  function applyLlmDecision(key) {
    grid.value = key;          // no event fires
    grid.pulseChip(key);       // briefly highlight the just-changed chip
  }
</script>
```

## Properties & Attributes

| Property  | Attribute | Type             | Default | Description |
|-----------|-----------|------------------|---------|-------------|
| `value`   | `value`   | `PostureKey \| null` | `null`  | The currently selected posture key. One of `just-starting`, `growing`, `raising`, `scaling`, `just-exploring`, or `null` (no selection — the implicit default). Reflected to the `value` attribute. |

`PostureKey` is a string union: `'just-starting' \| 'growing' \| 'raising' \| 'scaling' \| 'just-exploring'`.

## Methods

| Method | Signature | Description |
|--------|-----------|-------------|
| `pulseChip(key)` | `(key: PostureKey) => void` | Briefly pulses the named chip — a 600ms scale + green ring — to flag a just-changed state. Designed for LLM-driven `value` writes; the page calls this after setting `value` so the user can see what changed. Re-calling with the same key restarts the animation. Calling with a non-matching key is a no-op (the animation will run on whichever chip carries that key, even if it's not currently selected — useful when the LLM clears or switches `value`). |

## Events

| Event | Detail | When |
|-------|--------|------|
| `posture-change` | `{ value: PostureKey, source: 'user' }` | Fired when the user taps a chip whose key is **not** the current `value`. Bubbles and composed. The `source: 'user'` field exists so the page can distinguish user-driven changes from LLM-driven ones — the LLM path mutates `value` via property and never dispatches this event. |

Tapping the **currently selected** chip is a deliberate no-op: no event, no deselect. Single-select with no clear-by-tap.

## Slots

This component has no slots. The five postures and their subheads are baked in — they're the editorial contract of the variant, not customization points.

## CSS Custom Properties

Every visual decision is exposed as a CSS custom property on `:host`. Theme defaults come from the global tokens injected by `/hackathon/ui-shared/theme.js`.

### Layout

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-grid-gap` | `16px` | Vertical gap between chips and between the chip block and the "or" divider. |
| `--posture-chip-grid-max-width` | `560px` (mobile) / `720px` (≥768px) | Max width of the chip group; centered horizontally. |
| `--posture-chip-grid-divider-margin` | `8px 0` | Vertical margin on the "──── or ────" divider. |
| `--posture-chip-grid-divider-color` | `var(--text-muted, #a8b2d1)` | Color of the "or" text and rules. |
| `--posture-chip-grid-divider-size` | `0.85rem` | Font size of the "or" label. |
| `--posture-chip-grid-divider-tracking` | `0.12em` | Letter-spacing on the "or" label. |

### Chip — base / inactive

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-padding` | `22px 28px` | Inner padding — controls how tall and breathable a chip feels. |
| `--posture-chip-radius` | `9999px` | Border radius (pill). |
| `--posture-chip-border-width` | `2px` | Border thickness. |
| `--posture-chip-border-color` | `var(--brand-green, #11DF81)` | Border color when inactive. |
| `--posture-chip-bg` | `transparent` | Background when inactive. |
| `--posture-chip-bg-hover` | `rgba(17, 223, 129, 0.08)` | Background on hover when inactive. |
| `--posture-chip-label-color` | `var(--text, #ffffff)` | Label color when inactive. |
| `--posture-chip-subhead-color` | `var(--text-muted, #a8b2d1)` | Subhead color when inactive. |

### Chip — active

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-active-bg` | `var(--brand-green, #11DF81)` | Filled background when selected. |
| `--posture-chip-active-bg-hover` | `var(--brand-green-light, #A3F0AE)` | Active hover background. |
| `--posture-chip-active-border-color` | `var(--brand-green, #11DF81)` | Border color when active. |
| `--posture-chip-active-label-color` | `var(--bg, #0D192D)` | Label color when active (dark navy on green for contrast). |
| `--posture-chip-active-subhead-color` | `rgba(13, 25, 45, 0.78)` | Subhead color when active (muted navy on green). |

### Typography

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-label-size` | `1.125rem` | Label font size. |
| `--posture-chip-label-weight` | `700` | Label font weight. |
| `--posture-chip-label-tracking` | `0.01em` | Label letter-spacing. |
| `--posture-chip-subhead-size` | `0.95rem` | Subhead font size. |
| `--posture-chip-subhead-weight` | `400` | Subhead font weight. |

### Animation

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-transition-duration` | `300ms` | Duration for active-state color transitions on the chip. |
| `--posture-chip-transition-easing` | `cubic-bezier(0.4, 0.0, 0.2, 1)` | Easing for active-state transitions. |
| `--posture-chip-pulse-color` | `rgba(17, 223, 129, 0.55)` | Color of the box-shadow ring during a `pulseChip()` call. |
| `--posture-chip-pulse-scale` | `1.025` | Peak scale during the pulse. |

### Focus

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-focus-ring-color` | `var(--brand-green-light, #A3F0AE)` | Focus ring color (visible only via `:focus-visible`). |
| `--posture-chip-focus-ring-width` | `3px` | Focus ring thickness. |

## States

- **Default (no selection).** `value === null`. All chips are outline-only. This is the "Just Exploring" implicit default — the page should render the exploring-bundle results when `value` is null.
- **Active.** Exactly one chip is filled brand green with dark-navy text. 300ms transition into and out of this state on background-color, border-color, and color.
- **Hover.** Inactive chips get a subtle green-tinted background. Active chips lighten toward `--brand-green-light`.
- **Focus.** Keyboard focus ring (3px `--brand-green-light`) only via `:focus-visible` — mouse clicks do not trigger it.
- **Pulse.** Driven by `pulseChip(key)`. 600ms scale + ring animation; layered on top of whatever state the chip is in. Disabled under `prefers-reduced-motion: reduce`.

## Accessibility

- The five chips are wrapped in a `role="radiogroup"` with `aria-label="Where are you?"` — screen readers announce them as a single-select group.
- Each chip is a real `<button type="button">` with `role="radio"` and `aria-checked` reflecting selection. `aria-pressed` is also set so generic toggle-style assistive tech reads it correctly.
- The "──── or ────" divider is decorative, marked `aria-hidden="true"`.
- Tab order follows DOM order: the four primary postures, then "Just Exploring".
- All transitions and the pulse animation honor `prefers-reduced-motion: reduce` (transitions become instant; the pulse animation is suppressed).

## Dependencies

- `/alera/shared-js/lit.js` — Lit (`alera--shared-js--lit`).
- `/hackathon/ui-shared/theme.js` — provides the `:root` design tokens (`--brand-green`, `--bg`, `--text`, `--text-muted`, `--brand-green-light`) referenced as fallbacks. The component still renders correctly without theme.js loaded — the literal-hex fallbacks match the Startup State palette.
