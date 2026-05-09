# posture-chip-grid

Five tall, breathable, single-select identity-by-posture chips for the
**Resources Navigator — Posture Variant** (`/hackathon/variants/resources-posture`).

Renders Just Starting / Growing / Raising / Scaling as a vertical stack, then
an `──── or ────` divider, then "Just Exploring" as a peer chip. Each chip pairs
a bold title-case label (the vibe) with a one-line subhead (the contract —
what that posture means). Tapping a chip emits a `posture-change` event; the
parent page is responsible for persisting the selection and re-rendering the
result list against the matching curated bundle.

Variant-private. Don't import this component from another variant.

## Installation

The component is auto-discovered and served at its swarm URI:

```html
<!-- Load individually -->
<script type="module"
  src="/hackathon/variants/resources-posture/posture-chip-grid.js"></script>

<!-- Or load via the parent swarm bundle (includes all components in this variant) -->
<script type="module" src="/hackathon/variants/resources-posture.js"></script>
```

## Usage

```html
<posture-chip-grid></posture-chip-grid>

<script type="module">
  const grid = document.querySelector('posture-chip-grid');

  // Restore prior selection from localStorage, if any.
  const saved = localStorage.getItem('posture');
  if (saved) grid.value = saved;

  grid.addEventListener('posture-change', (e) => {
    const value = e.detail.value;        // 'just-starting' | 'growing' | 'raising' | 'scaling' | 'just-exploring'
    localStorage.setItem('posture', value);
    // Re-render the result list against the bundle for `value`...
  });
</script>
```

### Selection model

- **Single-select.** Tapping a chip selects it.
- **Tapping the same chip is a no-op.** It does not deselect; `value` only
  changes when the user picks a different chip.
- **`value === null` is the honest default.** The component renders no chip
  in the active fill while `value` is null. The page treats null as the
  implicit "Just Exploring" default for result rendering, but the chip stays
  unfilled until the user explicitly taps it. Setting `value` from JavaScript
  (e.g. when restoring from `localStorage`) does **not** dispatch
  `posture-change`.

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|----------|-----------|------|---------|-------------|
| `value` | `value` | `string \| null` | `null` | Currently-selected posture key. One of `'just-starting'`, `'growing'`, `'raising'`, `'scaling'`, `'just-exploring'`, or `null` for no explicit selection. Reflected to the attribute. |

## Events

| Event | Detail | Description |
|-------|--------|-------------|
| `posture-change` | `{ value: string }` | Fires when the user taps a chip whose key differs from the current `value`. Bubbles + composed. Does **not** fire when `value` is set programmatically, when the user re-taps the active chip, or when the component is initialized. |

The `detail.value` is always one of the five posture keys; it is never `null`
on this event (the user must tap a real chip to fire it).

## Slots

None — the chip set is the design, not configurable. The five postures are
fixed in source.

## CSS Custom Properties

All values are namespaced `--posture-chip-grid-*` and resolve from
`/hackathon/ui-shared/theme.js` tokens with hex fallbacks, so the component
works even if the theme stylesheet hasn't loaded.

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-grid-bg-deep` | `var(--bg, #0d192d)` | Deep navy used for active chip label color. |
| `--posture-chip-grid-text` | `var(--text, #ffffff)` | Default chip label color. |
| `--posture-chip-grid-text-muted` | `var(--text-muted, #a8b2d1)` | Subhead color (inactive) and divider rule color. |
| `--posture-chip-grid-brand` | `var(--brand-green, #11df81)` | Chip border (inactive) and active chip fill. |
| `--posture-chip-grid-brand-light` | `var(--brand-green-light, #a3f0ae)` | Hover border color. |
| `--posture-chip-grid-brand-dark` | `var(--brand-green-dark, #04813e)` | Active-state subhead color (sits on the green fill). |
| `--posture-chip-grid-border-color` | `var(--border, #374355)` | "or" divider rule color. |
| `--posture-chip-grid-max-width` | `640px` | Max width of the chip stack. Centered in its parent. |
| `--posture-chip-grid-gap` | `16px` (mobile), `20px` (≥720px) | Vertical gap between chips. |
| `--posture-chip-grid-chip-radius` | `24px` | Chip border-radius (pill shape on the short axis). |
| `--posture-chip-grid-chip-border` | `2px solid var(--posture-chip-grid-brand)` | Chip border (inactive). |
| `--posture-chip-grid-chip-padding` | `clamp(20px, 3.2vw, 28px) clamp(20px, 3.6vw, 32px)` (mobile), `32px 36px` (≥720px) | Chip internal padding. |
| `--posture-chip-grid-chip-gap` | `6px` | Gap between label and subhead inside a chip. |
| `--posture-chip-grid-label-size` | `clamp(1.25rem, 3vw, 1.5rem)` (mobile), `1.5rem` (≥720px) | Chip label font size. |
| `--posture-chip-grid-subhead-size` | `1rem` | Chip subhead font size. |
| `--posture-chip-grid-chip-active-bg` | `var(--posture-chip-grid-brand)` | Active chip background fill. |
| `--posture-chip-grid-chip-active-label` | `var(--posture-chip-grid-bg-deep)` | Active chip label color. |
| `--posture-chip-grid-chip-active-subhead` | `var(--posture-chip-grid-brand-dark)` | Active chip subhead color. |
| `--posture-chip-grid-focus-ring` | `3px solid rgba(17, 223, 129, 0.45)` | Keyboard focus ring. |
| `--posture-chip-grid-focus-offset` | `2px` | Focus ring offset from the chip. |

## States

- **Default (`value === null`)** — no chip shows the active fill. All chips
  are outline-style: transparent fill, brand-green border, white label,
  muted subhead.
- **Selected** — the matching chip flips to filled brand green, deep-navy
  label, and brand-green-dark subhead. All other chips remain outline.
- **Hover (inactive chip)** — border lightens to `--brand-green-light`, chip
  lifts 1px with a subtle green shadow.
- **Hover (active chip)** — no lift; shadow deepens slightly.
- **Keyboard focus** — visible outline ring (`focus-visible` only — mouse
  clicks don't get the ring).

## Accessibility

- The chip stack is a `role="radiogroup"` with `aria-label="Where are you in
  your journey?"`.
- Each chip is a `role="radio"` with `aria-checked` reflecting selection.
- Native `<button>` elements provide keyboard activation (Enter / Space) and
  focus management automatically. Tab moves between chips; arrow-key
  navigation is **not** implemented (each chip is independently tabbable —
  this is the simpler and more discoverable pattern for five large chips).
- The `or` divider is `aria-hidden="true"` — it's decorative; a screen reader
  encounters Just Exploring as a peer of the other four chips, which is what
  the brief intends.

## Dependencies

- `/alera/shared-js/lit.js` — Lit (singleton, shared across the page).
- `/hackathon/ui-shared/theme.js` — design tokens (`--bg`, `--text`,
  `--brand-green`, etc.). Consumed via CSS custom properties; the component
  has hex fallbacks so it renders correctly even before the theme loads.

No routine calls, no data-model dependencies — this is a pure presentational
component. Curated-bundle resolution and result rendering belong to the page
and to the sibling `resource-result-list` component (scaffolded separately).
