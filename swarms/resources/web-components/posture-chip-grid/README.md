# posture-chip-grid

Canonical, chips-only identity-by-posture grid for the **Resources Navigator**
(`/hackathon/resources`). Renders five tall, breathable, single-select chips:
**Just Starting / Growing / Raising / Scaling**, an `──── or ────` divider, then
**Just Exploring** as a peer chip below.

This is the production shape distilled from two variant explorations
(`/hackathon/variants/resources-posture/posture-chip-grid` and
`/hackathon/variants/resources-posture-chat/posture-chip-grid`). It takes the
better visual treatment from each and **drops every chat-specific affordance** —
no `pulseChip()`, no LLM-driven mutation hooks, no `source` field on the event.
The page that hosts this component owns persistence; this component owns
selection.

## Installation

Auto-discovered, served at the component's swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/resources/posture-chip-grid.js"></script>

<!-- Or load via the parent swarm bundle (includes every Resources Navigator component) -->
<script type="module" src="/hackathon/resources.js"></script>
```

The component reads its theme tokens (`--brand-green`, `--bg`, `--text`,
`--text-muted`, `--brand-green-light`, `--border`) from `:root`, injected by
`/hackathon/ui-shared/theme.js`. Hex fallbacks match the Startup-State palette
so the component renders correctly even before the theme stylesheet loads.

## Usage

```html
<posture-chip-grid id="postures"></posture-chip-grid>

<script type="module">
  const grid = document.getElementById('postures');

  // Restore a prior selection from localStorage / URL state, if any.
  const saved = localStorage.getItem('posture');
  if (saved) grid.value = saved;        // does NOT dispatch posture-change

  grid.addEventListener('posture-change', (e) => {
    const posture = e.detail.posture;   // 'just-starting' | 'growing' | 'raising' | 'scaling' | 'just-exploring'
    localStorage.setItem('posture', posture);
    // Re-render the result list against the bundle for `posture`...
  });
</script>
```

## Selection model

- **Single-select.** Tapping a chip selects it.
- **Tapping the currently selected chip is a no-op.** No event, no deselect.
  To "go back to default", tap **Just Exploring** — that's the design intent of
  the peer chip.
- **`value === null` is the implicit default.** No chip shows the active fill.
  The page treats null as "Just Exploring" for result rendering, but the chip
  stays unfilled until the user explicitly confirms it.
- **Setting `value` programmatically does NOT dispatch `posture-change`.**
  This is what enables loss-less restoration from `localStorage`, URL state,
  or an external store.

## Properties & Attributes

| Property | Attribute | Type                | Default | Description |
|----------|-----------|---------------------|---------|-------------|
| `value`  | `value`   | `PostureKey \| null`| `null`  | Currently-selected posture key. One of `'just-starting'`, `'growing'`, `'raising'`, `'scaling'`, `'just-exploring'`, or `null`. Reflected to the attribute. |

`PostureKey` is the string union: `'just-starting' \| 'growing' \| 'raising' \| 'scaling' \| 'just-exploring'`.

## Events

| Event             | Detail                  | Bubbles | Composed | When |
|-------------------|-------------------------|---------|----------|------|
| `posture-change`  | `{ posture: PostureKey }` | yes   | yes      | The user selects a different chip — by tap, by Enter/Space, or by arrow-key navigation (per ARIA radiogroup semantics, arrow navigation moves selection). Never fires for programmatic `value` writes, never fires for re-tap of the active chip, never fires on initial render. |

`detail.posture` is always one of the five `PostureKey` values; it is never
`null` on this event (the user must select a real chip to fire it).

## Slots

None — the chip set is the editorial contract of the page, not a customization
point.

## CSS Custom Properties

Every visual decision is exposed on `:host` and namespaced
`--posture-chip-grid-*`. Defaults pull from the global theme tokens injected by
`/hackathon/ui-shared/theme.js` with hex fallbacks so the component renders
correctly without the theme stylesheet.

### Layout

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-grid-gap` | `16px` | Vertical gap between chips and between sections. |
| `--posture-chip-grid-max-width` | `640px` (mobile), `720px` (≥768px) | Max width of the chip group; centered. |
| `--posture-chip-grid-divider-margin` | `8px 0` | Vertical margin on the "or" divider. |
| `--posture-chip-grid-divider-color` | `var(--posture-chip-grid-text-muted)` | Color of the "or" text and rule fallback. |
| `--posture-chip-grid-divider-size` | `0.78rem` | Font size of the "or" label. |
| `--posture-chip-grid-divider-tracking` | `0.16em` | Letter-spacing on the "or" label. |
| `--posture-chip-grid-border-color` | `var(--border, #374355)` | Color of the divider rules. |

### Theme palette

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-grid-bg-deep` | `var(--bg, #0d192d)` | Deep navy used for active chip label color. |
| `--posture-chip-grid-text` | `var(--text, #ffffff)` | Default chip label color. |
| `--posture-chip-grid-text-muted` | `var(--text-muted, #a8b2d1)` | Subhead color (inactive) and divider color. |
| `--posture-chip-grid-brand` | `var(--brand-green, #11df81)` | Chip border (inactive) and active chip fill. |
| `--posture-chip-grid-brand-light` | `var(--brand-green-light, #a3f0ae)` | Hover border color and focus ring. |

### Chip — base / inactive

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-grid-chip-min-height` | `120px` | Minimum chip height (per spec). |
| `--posture-chip-grid-chip-padding` | `clamp(20px, 3.2vw, 28px) clamp(20px, 3.6vw, 32px)` | Inner padding. |
| `--posture-chip-grid-chip-radius` | `9999px` | Pill border radius. |
| `--posture-chip-grid-chip-border-width` | `2px` | Border thickness. |
| `--posture-chip-grid-chip-border-color` | `var(--posture-chip-grid-brand)` | Border color (inactive). |
| `--posture-chip-grid-chip-bg` | `transparent` | Background (inactive). |
| `--posture-chip-grid-chip-bg-hover` | `rgba(17, 223, 129, 0.08)` | Hover background (inactive). |
| `--posture-chip-grid-chip-gap` | `6px` | Gap between label and subhead. |

### Chip — active

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-grid-chip-active-bg` | `var(--posture-chip-grid-brand)` | Filled background when selected. |
| `--posture-chip-grid-chip-active-bg-hover` | `var(--posture-chip-grid-brand-light)` | Active hover background. |
| `--posture-chip-grid-chip-active-border` | `var(--posture-chip-grid-brand)` | Border color when active. |
| `--posture-chip-grid-chip-active-label` | `var(--posture-chip-grid-bg-deep)` | Label color when active (dark navy on green). |
| `--posture-chip-grid-chip-active-subhead` | `rgba(13, 25, 45, 0.78)` | Subhead color when active. |

### Typography

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-grid-label-color` | `var(--posture-chip-grid-text)` | Inactive label color. |
| `--posture-chip-grid-label-size` | `clamp(1.125rem, 2.6vw, 1.375rem)` | Label font size. |
| `--posture-chip-grid-label-weight` | `700` | Label weight. |
| `--posture-chip-grid-label-tracking` | `-0.005em` | Label letter-spacing. |
| `--posture-chip-grid-subhead-color` | `var(--posture-chip-grid-text-muted)` | Inactive subhead color. |
| `--posture-chip-grid-subhead-size` | `0.95rem` | Subhead font size. |
| `--posture-chip-grid-subhead-weight` | `400` | Subhead weight. |

### Focus & motion

| Property | Default | Description |
|----------|---------|-------------|
| `--posture-chip-grid-focus-ring-color` | `var(--posture-chip-grid-brand-light)` | Focus ring color. |
| `--posture-chip-grid-focus-ring-width` | `3px` | Focus ring thickness. |
| `--posture-chip-grid-transition-duration` | `200ms` | Duration for color, transform, and shadow transitions. |
| `--posture-chip-grid-transition-easing` | `cubic-bezier(0.4, 0, 0.2, 1)` | Easing for transitions. |

## States

- **Default (`value === null`)** — no chip shows the active fill. Outline-style
  pills: transparent fill, brand-green border, white label, muted subhead.
- **Selected** — the matching chip flips to filled brand green with deep-navy
  label. All other chips remain outline.
- **Hover (inactive)** — chip lifts 1px, border lightens to brand-green-light,
  faint green shadow.
- **Hover (active)** — no lift (avoids jitter on re-tap); shadow deepens
  slightly and the fill lightens.
- **Focus** — `:focus-visible` only. 3px brand-green-light box-shadow ring.
  Mouse clicks do not show the ring.
- **Reduced motion** — under `prefers-reduced-motion: reduce`, all transitions
  and the hover lift are suppressed.

## Layout breakpoints

| Viewport | Layout |
|----------|--------|
| < 768px  | Vertical stack of all five chips, with the "or" divider between Scaling and Just Exploring. |
| ≥ 768px  | Four primary postures in a 2×2 grid. The "or" divider runs full-width across the group; Just Exploring sits below as a single full-width peer chip. |

## Accessibility

Full ARIA radiogroup pattern.

- **Container** — `role="radiogroup"` with `aria-label="Where are you in your journey?"`.
- **Each chip** — native `<button type="button">` with `role="radio"` and
  `aria-checked` reflecting selection. `aria-label` is the chip's label
  combined with its subhead via the visible text.
- **Single tab stop.** Only the active chip is `tabindex="0"`; others are
  `tabindex="-1"`. When `value === null`, the first chip (Just Starting) is
  the tab stop. Tab and Shift+Tab move out of the group.
- **Arrow-key navigation.** Within the group:
  - **ArrowDown** / **ArrowRight** — move to the next chip (wraps from the
    last chip to the first).
  - **ArrowUp** / **ArrowLeft** — move to the previous chip (wraps).
  - **Home** — jump to the first chip (Just Starting).
  - **End** — jump to the last chip (Just Exploring).
  - **Enter** / **Space** — commit the focused chip.
  
  Per standard radio semantics, arrow navigation **moves selection** (not just
  focus) — i.e. arrowing down auto-selects as you go. This matches what
  screen-reader users expect from a radiogroup.
- **Visible focus ring.** `:focus-visible` adds a 3px brand-green-light
  box-shadow halo. Mouse clicks do not show the ring.
- **The "or" divider is `aria-hidden="true"`.** It's purely decorative — screen
  readers encounter Just Exploring as a peer of the four primary postures,
  which is the intended editorial framing.

## Dependencies

- **Lit** — `/alera/shared-js/lit.js` (singleton across the page).
- **Theme tokens** — `/hackathon/ui-shared/theme.js` (`--bg`, `--text`,
  `--text-muted`, `--brand-green`, `--brand-green-light`, `--border`).
  Consumed via CSS custom properties; the component ships hex fallbacks.

No routine calls, no data-model dependencies. This is a pure presentational
component — bundle resolution and result rendering belong to the page and to
the sibling `<resource-result-list>` component.

## Out of scope

Per the canonical spec — explicitly cut from the variants:

- **No `pulseChip()` public method.** That's a chat-driven affordance.
  The canonical Resources Navigator has no chat.
- **No multi-select.** One posture at a time.
- **No persistence.** The host page owns localStorage / URL state.
- **No `source` field on the event.** No chat means no need to distinguish
  user-driven vs. LLM-driven changes.
