# hackathon-site-header

Top bar shown on every founder-facing page across both products (Resources Navigator, Startup Directory) and across all design variants. Renders the Startup State brand mark, the two product nav links, and the auth-state-aware right side: a "Login" pill for logged-out users, or a user menu (with "My Startups" and "Logout") for logged-in users.

Auth state is read from `webapp-core` via `init({ autoCheckAuth: true })` and `getUser()`. The component re-renders when `webapp-core:auth-changed` is dispatched on `document`, and also when a `auth-state-changed` event is dispatched on `window`.

## Installation

The component is auto-discovered and served at its swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/ui-shared/hackathon-site-header.js"></script>

<!-- Or via the parent swarm bundle (includes the header, footer, page-shell, magic-link form, and theme lib) -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

The host page must also apply the Startup State theme so design tokens (`--bg`, `--brand-green`, etc.) resolve. Typically this is done by loading the `theme` JS lib from `/hackathon/ui-shared/theme.js`.

## Usage

```html
<hackathon-site-header current-page="resources"></hackathon-site-header>
```

Place once at the top of the page (or inside `<hackathon-page-shell>`, which embeds it for you).

## Properties & Attributes

| Property      | Attribute      | Type     | Default | Description                                                                              |
|---------------|----------------|----------|---------|------------------------------------------------------------------------------------------|
| `currentPage` | `current-page` | `string` | `""`    | `"resources"` or `"directory"` to highlight the corresponding product nav link.          |

## Events

| Event                | Detail | Description                                                                       |
|----------------------|--------|-----------------------------------------------------------------------------------|
| `header-login-click` | `{}`   | Fired when an unauthenticated user clicks the "Login" pill button. Bubbles & composed. The host page typically opens a magic-link modal or navigates to a login route in response. |

## Slots

| Slot      | Description                                                                              |
|-----------|------------------------------------------------------------------------------------------|
| *(default)* | Variant-specific contextual nav items (e.g. an extra "Resources for X" link). Rendered between the product nav and the auth area. |

## CSS Custom Properties

| Property                                              | Default                          | Description                                |
|-------------------------------------------------------|----------------------------------|--------------------------------------------|
| `--hackathon-site-header-bg`                          | `var(--bg, #0d192d)`             | Background of the header bar.              |
| `--hackathon-site-header-border`                      | `var(--border, #374355)`         | Bottom-border color.                       |
| `--hackathon-site-header-text`                        | `var(--text, #ffffff)`           | Default text/link color.                   |
| `--hackathon-site-header-text-muted`                  | `var(--text-muted, #a8b2d1)`     | Muted text color (chevron, menu email).    |
| `--hackathon-site-header-brand-green`                 | `var(--brand-green, #11df81)`    | Active link, login pill, hover states.     |
| `--hackathon-site-header-brand-green-dark`            | `var(--brand-green-dark, #04813e)` | Login pill hover.                       |
| `--hackathon-site-header-elevated`                    | `var(--bg-elevated, #1a2740)`    | User menu background.                      |
| `--hackathon-site-header-active-underline`            | `var(--brand-green, #11df81)`    | Color of the underline on the active product nav link. |
| `--hackathon-site-header-font-size`                   | `var(--font-size-base, 18px)`    | Base font size.                            |
| `--hackathon-site-header-padding-y`                   | `18px`                           | Vertical padding inside the bar.           |
| `--hackathon-site-header-padding-x`                   | `32px`                           | Horizontal padding inside the bar.         |
| `--hackathon-site-header-max-width`                   | `1200px`                         | Max width of the inner content row.        |

## States

- **Initial / loading** — renders the Login pill until the `webapp-core:auth-changed` event arrives. The `webapp-core` `init()` call uses `autoCheckAuth: true`, so the user is fetched automatically and the menu populates as soon as the call resolves.
- **Logged-in** — replaces the Login pill with a subdued pill button showing the user's email; clicking it opens a dropdown with "My Startups" (links to `/hackathon/my-startups`) and "Logout".
- **Logged-out** — Login pill, which dispatches `header-login-click`.

## Accessibility

- The user menu trigger is a real `<button>` with `aria-haspopup="menu"` and `aria-expanded` reflecting state.
- The active product nav link sets `aria-current="page"`.
- Outside-click and component disconnection close the menu.

## Dependencies

- **JS lib** — `/hackathon/ui-shared/theme` (runtime CSS-vars only; no build-time JS dependency).
- **JS lib** — `/webapp-core/webapp-core` (calls `init({ autoCheckAuth: true })`, reads `getUser()`, calls `logout()`, listens for `webapp-core:auth-changed`).
- **JS lib** — `/alera/shared-js/lit`.
