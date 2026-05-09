# hackathon-error-state

Error card sharing card chrome with `hackathon-empty-state` but using `--accent-amber` for the border and title — a warning treatment, not an alarming red. When `retryable` is set, renders an outline-pill amber retry button that emits `retry-click`.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/ui-shared/hackathon-error-state.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

## Usage

```html
<hackathon-error-state
  title="Couldn't load resources"
  message="We hit a snag fetching the resource list. Check your connection and try again."
  retryable
></hackathon-error-state>

<script type="module">
  document
    .querySelector('hackathon-error-state')
    .addEventListener('retry-click', () => location.reload());
</script>
```

## Properties & Attributes

| Property    | Attribute   | Type      | Default | Description |
|-------------|-------------|-----------|---------|-------------|
| `title`     | `title`     | `string`  | `""`    | **Required.** Warning-colored card title (all-caps, letter-spaced). |
| `message`   | `message`   | `string`  | `""`    | **Required.** Body copy in muted text. |
| `retryable` | `retryable` | `boolean` | `false` | When true, renders a retry button. Reflected to the attribute. |

## Events

| Event         | Detail | Bubbles | Composed | Description |
|---------------|--------|---------|----------|-------------|
| `retry-click` | `{}`   | yes     | yes      | Fired when the retry button is clicked. Only emitted when `retryable` is true. |

## Slots

None.

## CSS Custom Properties

| Property | Default | Description |
|----------|---------|-------------|
| `--hackathon-error-state-bg` | `var(--bg-elevated, #1a2540)` | Card background. |
| `--hackathon-error-state-border-color` | `var(--accent-amber, #e5a11a)` | Warning border color. |
| `--hackathon-error-state-border` | `1px solid var(--hackathon-error-state-border-color)` | Full border shorthand. |
| `--hackathon-error-state-radius` | `12px` | Card corner radius. |
| `--hackathon-error-state-padding` | `32px` | Internal padding. |
| `--hackathon-error-state-title-color` | `var(--accent-amber, #e5a11a)` | Title color. |
| `--hackathon-error-state-text-color` | `var(--text-muted, #a8b2d1)` | Message color. |
| `--hackathon-error-state-title-size` | `1rem` | Title font size. |
| `--hackathon-error-state-title-tracking` | `0.12em` | Title letter-spacing. |
| `--hackathon-error-state-gap` | `16px` | Vertical gap between title, message, and retry button. |
| `--hackathon-error-state-button-color` | `var(--accent-amber, #e5a11a)` | Retry button text + border color. |
| `--hackathon-error-state-button-border` | `2px solid var(--...-button-color)` | Retry button border shorthand. |
| `--hackathon-error-state-button-radius` | `999px` | Retry button corner radius (pill). |
| `--hackathon-error-state-button-padding` | `10px 24px` | Retry button padding. |
| `--hackathon-error-state-button-bg-hover` | `rgba(229, 161, 26, 0.12)` | Retry button hover/focus background. |
| `--hackathon-error-state-button-font-weight` | `600` | Retry button font weight. |
| `--hackathon-error-state-button-tracking` | `0.04em` | Retry button letter-spacing. |

## States

- **Non-retryable** — title + message only.
- **Retryable** — title + message + outline-pill amber "Try again" button.

## Accessibility

- The card uses `role="alert"` and `aria-live="assertive"` so assistive tech announces error content immediately when it appears.
- The retry button is a real `<button type="button">` with a visible focus ring (3px amber halo on `:focus-visible`).
- Activating the retry button emits `retry-click`; consumers handle the actual recovery (reload, refetch, navigate, etc.).

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Theme** (`/hackathon/ui-shared/theme.js`) — provides `--bg-elevated`, `--accent-amber`, `--text-muted` tokens.
