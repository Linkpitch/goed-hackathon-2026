# chip-chat-input

Sticky-bottom chat input for the **Resources — Posture & Chat** variant.

This component implements the input half of the [structured-state chat](../../brainstorming/) pattern: the user types a free-form message, the component emits a `chat-submit` event with the typed text and the page's current chip-filter state, and the page is responsible for resolving that into a new chip state and calling `showReceipt(...)` to display a one-line receipt of what changed.

The component does **not** call any LLM, does **not** call any API, and does **not** generate results. It is pure UI plumbing — the host page owns the wiring.

## Stubbable Seam

`/hackathon/api` does not (yet) expose a chat→chip-state routine. In v1, host pages handle `chat-submit` with a local stub that mutates chip state directly. When the API endpoint lands, the stub is replaced with an `apiFetch(...)` call — nothing in this component changes.

## Installation

The component is auto-discovered and served at its swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/variants/resources-posture-chat/chip-chat-input.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/variants/resources-posture-chat.js"></script>
```

The host page must apply the Startup State theme (typically by loading `/hackathon/ui-shared/theme.js` and calling `applyTheme()`) so design tokens resolve.

## Usage

```html
<chip-chat-input
  id="chat"
  placeholder="Tell us about you, or what you need…"
></chip-chat-input>
```

```js
const chat = document.querySelector('#chat');

// Page passes its current chip-filter state in.
chat.currentFilter = pageState.filter;

chat.addEventListener('chat-submit', async (e) => {
  const { text, currentFilter } = e.detail;

  chat.pending = true;
  try {
    // v1 stub. Replace with apiFetch('/hackathon/api/chat-to-chip-state', ...).
    const { newFilter, receipt } = stubResolveChipState(text, currentFilter);

    // Apply new filter and rerender.
    pageState.filter = newFilter;
    chat.currentFilter = newFilter;
    rerenderResults();

    // Pulse any newly-set chips on the posture grid.
    for (const chip of newlySetChipIds(currentFilter, newFilter)) {
      document.querySelector('posture-chip-grid').pulseChip(chip);
    }

    // One-line receipt of what changed.
    chat.showReceipt(receipt);
  } catch (err) {
    chat.showReceipt(err.message || 'Something went wrong.', 'error');
  } finally {
    chat.pending = false;
  }
});
```

The host page is responsible for reserving space at the bottom of its layout so the fixed strip does not overlap content (e.g. `padding-bottom: 96px` on the page body, or a spacer element after the result list).

## Properties & Attributes

| Property        | Attribute     | Type      | Default                                    | Description                                                                                                                                       |
|-----------------|---------------|-----------|--------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------|
| `placeholder`   | `placeholder` | `string`  | `"Tell us about you, or what you need…"`   | Placeholder text shown in the empty input.                                                                                                        |
| `currentFilter` | *(none)*      | `object`  | `{}`                                       | The page's current chip-filter state. The component does not interpret it — it just passes it through in the `chat-submit` event detail.          |
| `pending`       | `pending`     | `boolean` | `false`                                    | When true, the input is disabled, the Send button is disabled and shows a "Thinking" label with animated dots, and the host's reflected `[pending]` attribute lights up. The host page sets this true while it resolves a submit, then false when done. |

`currentFilter` is a property only (no attribute) — set it via JS, not HTML.

## Events

| Event         | Detail                                                | Description                                                                                                                                  |
|---------------|-------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------|
| `chat-submit` | `{ text: string, currentFilter: object }`             | Fired when the user presses Enter (without Shift) or clicks Send, on a non-empty trimmed message. The component clears the input immediately after dispatching. The host is responsible for setting `pending` and calling `showReceipt(...)`. |

The event bubbles and is composed (crosses shadow boundaries).

## Public Methods

| Method                                | Description                                                                                                                                                       |
|---------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `showReceipt(text, kind?)`            | Renders a one-line receipt (e.g. `"Set: Veteran, Manufacturing, Ogden"`) above the input row. `kind` is `'info'` (default) or `'error'`. Auto-dismisses after ~6 seconds. Calling again replaces the active receipt and resets the timer. The next `chat-submit` also clears the receipt. |
| `clear()`                             | Clears the input field.                                                                                                                                           |

## Slots

None.

## CSS Custom Properties

All properties are namespaced `--chip-chat-input-*` and most fall back to `/hackathon/ui-shared/theme` tokens.

| Property                                 | Default                                  | Description                                                            |
|------------------------------------------|------------------------------------------|------------------------------------------------------------------------|
| `--chip-chat-input-bg`                   | `#1a2740`                                | Strip background — slightly elevated above the page bg.                |
| `--chip-chat-input-border`               | `var(--border, #374355)`                 | 1px top border separating the strip from page content.                 |
| `--chip-chat-input-text`                 | `var(--text, #ffffff)`                   | Default text color.                                                    |
| `--chip-chat-input-text-muted`           | `var(--text-muted, #a8b2d1)`             | Placeholder color.                                                     |
| `--chip-chat-input-input-bg`             | `var(--input-bg, #242d3d)`               | Input field fill.                                                      |
| `--chip-chat-input-input-text`           | `var(--input-text-dark, #ffffff)`        | Input field text color.                                                |
| `--chip-chat-input-input-radius`         | `9999px`                                 | Input field corner radius.                                             |
| `--chip-chat-input-brand-green`          | `var(--brand-green, #11df81)`            | Send button fill and focus ring.                                       |
| `--chip-chat-input-brand-green-hover`    | `var(--brand-green-light, #a3f0ae)`      | Send button hover fill.                                                |
| `--chip-chat-input-font-family`          | `var(--font-family-base, system-ui …)`   | Strip font family.                                                     |
| `--chip-chat-input-font-size`            | `var(--font-size-base, 18px)`            | Base font size.                                                        |
| `--chip-chat-input-padding-y`            | `12px`                                   | Strip vertical padding.                                                |
| `--chip-chat-input-padding-x`            | `16px`                                   | Strip horizontal padding.                                              |
| `--chip-chat-input-gap`                  | `10px`                                   | Gap between input and Send button.                                     |
| `--chip-chat-input-z-index`              | `100`                                    | z-index of the fixed strip — override if it conflicts with page chrome.|
| `--chip-chat-input-error`                | `#ff6b6b`                                | Receipt color when `kind === 'error'`.                                 |
| `--chip-chat-input-receipt-text`         | `var(--text-muted, #a8b2d1)`             | Default receipt color.                                                 |

## Shadow Parts

| Part            | Description                                                  |
|-----------------|--------------------------------------------------------------|
| `strip`         | The outer strip wrapper.                                     |
| `row`           | The input + send-button row.                                 |
| `input`         | The text input.                                              |
| `send-button`   | The Send button.                                             |
| `receipt`       | The receipt line above the input row.                        |

## States

- **Idle** — input + Send button. Send is disabled until the trimmed input is non-empty.
- **Pending** — `pending=true`. Input is disabled, Send is disabled and shows "Thinking" with animated trailing dots. The host owns when to set/unset this.
- **Receipt visible** — a one-line receipt sits above the input row. Auto-dismisses after ~6s, or on next submit, or when `showReceipt` is called again. Errors render in `--chip-chat-input-error`.

## Positioning

The host element is `position: fixed; bottom: 0; left: 0; right: 0;` with `padding-bottom: env(safe-area-inset-bottom)` for iOS. The host page is responsible for reserving space at the bottom of its layout so the fixed strip does not overlap content. Override `--chip-chat-input-z-index` if the strip needs to sit below page chrome (e.g. a modal).

## Accessibility

- The input has an `aria-label` of "Chat with the resources finder".
- The receipt uses `role="status"` and `aria-live="polite"` so screen readers announce changes.
- Enter (without Shift) submits; Shift+Enter does not (single-line input — Shift is reserved for assistive users navigating focus).
- The Send button is disabled — and its disabled state is real, not just visual — when the input is empty or `pending` is true, preventing double-submission.

## Dependencies

- **JS lib** — `/alera/shared-js/lit`.
- **JS lib** — `/hackathon/ui-shared/theme` (runtime CSS-vars only — the theme must be applied on the host page).

This component does **not** depend on `/hackathon/api` — the host page owns all API/LLM wiring.
