# hackathon-page-shell

Top-level wrapper for every founder-facing page. Composes:

1. `<hackathon-site-header>` (with `current-page` forwarded).
2. A `<main>` content area with a max-width container, base typography, and 65px section-rhythm vertical padding.
3. `<hackathon-site-footer>`.

Use this as the root element of every page in the Resources Navigator and Startup Directory products. It enforces consistent chrome and spacing without each page having to re-implement the brand background, font, header, or footer.

## Installation

The component is auto-discovered and served at its swarm URI. Loading the page-shell automatically pulls in the header and footer (they're registered as side-effect imports):

```html
<!-- Load individually — also loads header & footer -->
<script type="module" src="/hackathon/ui-shared/hackathon-page-shell.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

The host page must apply the Startup State theme (typically by loading `/hackathon/ui-shared/theme.js`) so design tokens resolve.

## Usage

```html
<hackathon-page-shell current-page="resources">
  <h1>Resources</h1>
  <p>Find the right help for your startup.</p>
  <!-- … rest of page … -->
</hackathon-page-shell>
```

## Properties & Attributes

| Property      | Attribute      | Type     | Default | Description                                                                |
|---------------|----------------|----------|---------|----------------------------------------------------------------------------|
| `currentPage` | `current-page` | `string` | `""`    | Forwarded to `<hackathon-site-header>` as its `current-page`. `"resources"` or `"directory"`. |

## Events

The shell itself emits no events. Events from the embedded header (e.g. `header-login-click`) bubble through the shell's shadow DOM (composed) and are caught by the host page as expected.

## Slots

| Slot        | Description                       |
|-------------|-----------------------------------|
| *(default)* | The page content. Rendered inside the main content container with the brand max-width and section-rhythm padding applied. |

## CSS Custom Properties

| Property                                       | Default                                       | Description                                     |
|------------------------------------------------|-----------------------------------------------|-------------------------------------------------|
| `--hackathon-page-shell-bg`                    | `var(--bg, #0d192d)`                          | Page background.                                |
| `--hackathon-page-shell-text`                  | `var(--text, #ffffff)`                        | Default text color.                             |
| `--hackathon-page-shell-font-size`             | `var(--font-size-base, 18px)`                 | Base font size.                                 |
| `--hackathon-page-shell-line-height`           | `var(--line-height-base, 1.55)`               | Base line height.                               |
| `--hackathon-page-shell-font-family`           | `var(--font-family-base, system-ui, …)`       | Base font family.                               |
| `--hackathon-page-shell-max-width`             | `1200px`                                      | Max width of the inner content container.       |
| `--hackathon-page-shell-padding-x`             | `32px`                                        | Horizontal padding inside the content container. |
| `--hackathon-page-shell-section-rhythm`        | `65px`                                        | Vertical padding above and below the content.   |

The shell's CSS does not style the embedded header/footer — those are themed independently via their own custom properties (and shared theme tokens).

## States

The shell has no internal state. Min-height is set to `100vh` so the footer sticks to the bottom on short pages.

## Accessibility

- The content area is a semantic `<main>`.
- The header (`<header>` semantics on the bar) and footer (`<footer>` semantics) are provided by their respective components.

## Dependencies

- **Web component** — `/hackathon/ui-shared/hackathon-site-header` (rendered as the page header).
- **Web component** — `/hackathon/ui-shared/hackathon-site-footer` (rendered as the page footer).
- **JS lib** — `/hackathon/ui-shared/theme` (runtime CSS-vars only).
- **JS lib** — `/alera/shared-js/lit`.
