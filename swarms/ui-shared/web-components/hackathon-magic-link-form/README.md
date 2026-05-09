# hackathon-magic-link-form

Centered card with an email input and a brand-green pill button labeled "Send magic link". On submit, calls `webapp-core`'s `send-magic-link` routine and swaps to an inline "Check your inbox" success state. Errors render inline.

Used wherever the user needs to log in — in a modal, on a dedicated `/login` page, or inline on a "you must be signed in" empty state.

## Installation

The component is auto-discovered and served at its swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/ui-shared/hackathon-magic-link-form.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

The host page must apply the Startup State theme (typically by loading `/hackathon/ui-shared/theme.js`) so design tokens resolve.

## Usage

```html
<hackathon-magic-link-form
  redirect-uri="/hackathon/my-startups"
></hackathon-magic-link-form>
```

```js
const form = document.querySelector('hackathon-magic-link-form');
form.addEventListener('magic-link-sent', (e) => {
  console.log('sent to', e.detail.email);
});
form.addEventListener('magic-link-error', (e) => {
  console.error('send failed:', e.detail.message);
});
```

## Properties & Attributes

| Property      | Attribute      | Type     | Default | Description                                                                       |
|---------------|----------------|----------|---------|-----------------------------------------------------------------------------------|
| `redirectUri` | `redirect-uri` | `string` | `""`    | Passed to `send-magic-link` as `redirectTo` so the verify link returns the user to the right page. If empty, webapp-core's default (`/`) is used. |

## Events

| Event               | Detail                | Description                                                          |
|---------------------|-----------------------|----------------------------------------------------------------------|
| `magic-link-sent`   | `{ email: string }`   | Fired after a successful POST to `/webapp-core/auth/send-magic-link`. The form has already swapped to the success state. |
| `magic-link-error`  | `{ message: string }` | Fired when the send fails. The error is also rendered inline in the form. |

Both events bubble and are composed (cross shadow boundaries).

## Slots

None.

## CSS Custom Properties

| Property                                            | Default                                  | Description                              |
|-----------------------------------------------------|------------------------------------------|------------------------------------------|
| `--hackathon-magic-link-form-bg`                    | `var(--bg-elevated, #182438)`            | Card background.                         |
| `--hackathon-magic-link-form-border`                | `var(--border, #374355)`                 | Card and input border color.             |
| `--hackathon-magic-link-form-text`                  | `var(--text, #ffffff)`                   | Default text color.                      |
| `--hackathon-magic-link-form-text-muted`            | `var(--text-muted, #a8b2d1)`             | Muted body and lead-paragraph color.     |
| `--hackathon-magic-link-form-brand-green`           | `var(--brand-green, #11df81)`            | Submit button, focus ring, success icon. |
| `--hackathon-magic-link-form-brand-green-dark`      | `var(--brand-green-dark, #04813e)`       | Submit hover state.                      |
| `--hackathon-magic-link-form-input-bg`              | `var(--input-bg, #242d3d)`               | Email input background.                  |
| `--hackathon-magic-link-form-input-text`            | `var(--input-text-light, #ffffff)`       | Email input text color.                  |
| `--hackathon-magic-link-form-error`                 | `#ff6b6b`                                | Inline error text color.                 |
| `--hackathon-magic-link-form-radius`                | `12px`                                   | Card border radius.                      |
| `--hackathon-magic-link-form-padding`               | `32px`                                   | Card internal padding.                   |
| `--hackathon-magic-link-form-max-width`             | `440px`                                  | Card max width.                          |
| `--hackathon-magic-link-form-font-size`             | `var(--font-size-base, 18px)`            | Base font size.                          |

## States

- **Idle** — email input + "Send magic link" button.
- **Loading** — input and button are disabled; button label becomes "Sending…".
- **Sent** — replaces the form with a centered success block: green envelope icon, "Check your inbox" heading, the user's email called out, and a "Use a different email" button that returns to the idle form.
- **Error** — stays in idle state with an inline error message above the form. The user can retry without losing their typed email.

## Accessibility

- Email input has an explicit `<label>` and `autocomplete="email"`.
- The error message has `role="alert"` so screen readers announce it.
- The submit button is disabled while a send is in flight to prevent double-submission.

## Dependencies

- **JS lib** — `/webapp-core/webapp-core` (calls `apiFetch('/webapp-core/auth/send-magic-link', …)`).
- **JS lib** — `/hackathon/ui-shared/theme` (runtime CSS-vars only).
- **JS lib** — `/alera/shared-js/lit`.
- **Routine** — `/webapp-core/auth/send-magic-link`.
