# map-share-controls

A small button row for the Directory full-map page. Three actions: **Share** (copy URL to clipboard), **QR** (modal with inline-SVG QR code of the URL), and **Presenter** (emit a toggle intent for the host to act on).

The component is **purely presentational** — it does not call `pushState`, does not own URL state, does not call any backend routine. The host page maintains the canonical URL, passes it in via `currentUrl`, listens for `presenter-toggle`, and updates URL state itself before re-passing `presenter` and an updated `currentUrl` back in.

## Library choices

- **`qrcode-svg`** for the QR. ~6KB, MIT, zero deps. Renders an SVG string we drop into the modal. Declared as `npm:qrcode-svg` in `dependencies.external` and inlined by bun.
- No clipboard library. `navigator.clipboard.writeText` is available everywhere we care about. On secure-context-only failure, the component falls back to a readonly input the user can ⌘C from.

## Installation

```html
<!-- Individual -->
<script type="module" src="/hackathon/directory/map-share-controls.js"></script>

<!-- Or via the parent swarm bundle (shares MapLibre with full-map and mini-map-embed) -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<map-share-controls
  current-url="https://hackathon.example.com/directory/map?center=40.39,-111.85&zoom=11&sector=fintech"
></map-share-controls>
```

The host wires up listeners and re-passes state:

```js
const ctrl = document.querySelector('map-share-controls');
const map = document.querySelector('full-map');

map.addEventListener('view-change', () => {
  ctrl.currentUrl = window.location.href;  // host has already pushState'd
});

ctrl.addEventListener('presenter-toggle', (e) => {
  const next = e.detail.presenter;
  // Update URL state
  const u = new URL(window.location.href);
  if (next) u.searchParams.set('mode', 'presenter'); else u.searchParams.delete('mode');
  window.history.replaceState({}, '', u.toString());
  // Re-pass to children
  ctrl.presenter = next;
  map.presenter = next;
  ctrl.currentUrl = window.location.href;
});

ctrl.addEventListener('share-copy', (e) => {
  console.log('User copied', e.detail.url);
});
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|----------|-----------|------|---------|-------------|
| `currentUrl` | `current-url` | `string` | `""` | The URL to copy / encode in the QR. Required for any of the actions to do something useful. |
| `presenter` | `presenter` (reflected) | `boolean` | `false` | Current presenter state. Drives the toggle button's pressed appearance. The component does NOT mutate this value itself — the host re-passes it after handling `presenter-toggle`. |
| `label` | `label` | `string` | `"Share this view"` | Optional label rendered to the left of the buttons. Set to empty string to hide. |

## Events

| Event | Detail | When fired |
|-------|--------|------------|
| `share-copy` | `{ url: string }` | After a successful clipboard write. Hosts can log analytics. Bubbles, composed. |
| `share-error` | `{ message: string }` | When clipboard write fails (insecure context, permission denied, no API). Component shows an inline fallback URL the user can ⌘C from. |
| `presenter-toggle` | `{ presenter: boolean }` | When the user taps the Presenter button. Detail is the **intended next state**. The component does not mutate its own `presenter` prop — the host owns that. |

## Slots

None. (Earlier draft considered a default slot for a custom label preamble; the `label` attribute covers that case more cleanly.)

## CSS Custom Properties

All theming via `--map-share-controls-*` custom properties. Defaults pull from the hackathon-theme tokens (`--bg-elevated`, `--brand-green`, etc.).

### Layout

| Property | Default | Description |
|---|---|---|
| `--map-share-controls-gap` | `10px` | Gap between buttons |
| `--map-share-controls-bg` | `var(--bg-elevated, #2f3d5a)` | Row background |
| `--map-share-controls-color` | `var(--text, #ffffff)` | Default text color |
| `--map-share-controls-radius` | `9999px` | Row corner radius (pill) |
| `--map-share-controls-padding` | `10px 14px` | Row padding |

### Buttons

| Property | Default | Description |
|---|---|---|
| `--map-share-controls-btn-bg` | `transparent` | Button bg |
| `--map-share-controls-btn-bg-hover` | `rgba(17, 223, 129, 0.12)` | Button bg on hover |
| `--map-share-controls-btn-color` | `var(--text, #ffffff)` | Button text |
| `--map-share-controls-btn-border` | `1px solid var(--border, #374355)` | Button border |
| `--map-share-controls-btn-radius` | `9999px` | Button radius |
| `--map-share-controls-btn-padding` | `8px 14px` | Button padding |
| `--map-share-controls-btn-size` | `0.85rem` | Button font size |
| `--map-share-controls-btn-weight` | `700` | Button font weight |
| `--map-share-controls-btn-tracking` | `0.06em` | Button letter-spacing |
| `--map-share-controls-btn-active-bg` | `var(--brand-green, #11df81)` | Pressed/active bg |
| `--map-share-controls-btn-active-color` | `var(--bg, #0d192d)` | Pressed/active text |
| `--map-share-controls-btn-active-border` | `1px solid var(--brand-green, #11df81)` | Pressed/active border |

### Toast

| Property | Default | Description |
|---|---|---|
| `--map-share-controls-toast-bg` | `var(--brand-green, #11df81)` | Toast bg (success) |
| `--map-share-controls-toast-color` | `var(--bg, #0d192d)` | Toast text (success) |
| `--map-share-controls-toast-error-bg` | `#c0394a` | Toast bg (error) |
| `--map-share-controls-toast-error-color` | `#ffffff` | Toast text (error) |
| `--map-share-controls-toast-radius` | `8px` | Toast radius |
| `--map-share-controls-toast-padding` | `8px 14px` | Toast padding |
| `--map-share-controls-toast-shadow` | `0 8px 18px rgba(0, 0, 0, 0.35)` | Toast elevation |

### Modal

| Property | Default | Description |
|---|---|---|
| `--map-share-controls-overlay` | `rgba(13, 25, 45, 0.85)` | Modal backdrop |
| `--map-share-controls-modal-bg` | `var(--bg-elevated, #2f3d5a)` | Modal background |
| `--map-share-controls-modal-color` | `var(--text, #ffffff)` | Modal text |
| `--map-share-controls-modal-radius` | `16px` | Modal radius |
| `--map-share-controls-modal-padding` | `28px` | Modal padding |
| `--map-share-controls-modal-shadow` | `0 24px 60px rgba(0, 0, 0, 0.55)` | Modal elevation |

### QR

| Property | Default | Description |
|---|---|---|
| `--map-share-controls-qr-fg` | `#0d192d` | QR module color |
| `--map-share-controls-qr-bg` | `#ffffff` | QR background |
| `--map-share-controls-qr-size` | `240px` | Rendered QR size |
| `--map-share-controls-qr-padding` | `18px` | White-space border around the QR |

## States

- **Idle** — three buttons, no toast, no modal. Presenter button shows pressed if `presenter` is `true`.
- **Toast (success)** — brand-green toast above the row for ~2s after a successful copy. `aria-live="polite"`.
- **Toast (error) + fallback** — red toast for ~2s, plus an inline readonly `<input>` showing the URL so the user can manually select-and-copy.
- **QR open** — full-screen overlay with a centered modal containing the QR SVG and the URL underneath. Click outside the modal or press Escape to close.

## Accessibility

- The row is `role="group"` with the configured `label` as `aria-label`.
- Each button has a clear `aria-label`. The Presenter button uses `aria-pressed` to communicate its on/off state.
- The QR modal has `role="dialog" aria-modal="true"`. Escape closes it. Click outside the modal closes it.
- Toast uses `role="status" aria-live="polite"` so success/failure is announced without stealing focus.
- All buttons have a visible `:focus-visible` outline.

## Out of scope

- **Native share-sheet (`navigator.share()`).** Cut for v1 per spec — clipboard copy only.
- **Save-to-favorites.** Cut for v1.
- **URL state ownership.** The component never mutates its own `presenter` prop or the URL. Host owns both.
- **Multiple URL formats.** The Share and QR buttons act on the same `currentUrl`. If your host needs distinct "share" vs "deep-link" URLs, swap `currentUrl` before opening the modal.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon Theme** (`/hackathon/ui-shared/theme.js`) — for the design tokens that back the CSS custom property defaults
- **qrcode-svg** (`npm:qrcode-svg`) — inlined into the bundle by bun
