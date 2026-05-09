# hackathon-site-footer

Site-wide footer for every founder-facing page. Mirrors the Startup State look from the live startup.utah.gov site — a thin "Let's connect" bar with social icons, a main attribution block with the inverted-triangle brand mark and GOEO address, a "Journey" link list pointing to the two product pages (`/hackathon/resources` and `/hackathon/directory`), and a Utah.gov bar with statutory links.

The newsletter card from the reference screenshot is intentionally omitted — per the hackathon plan, this site augments startup.utah.gov rather than replicating it.

## Installation

The component is auto-discovered and served at its swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/ui-shared/hackathon-site-footer.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

The host page must apply the Startup State theme (typically by loading `/hackathon/ui-shared/theme.js`) so design tokens resolve.

## Usage

```html
<hackathon-site-footer></hackathon-site-footer>
```

Typically placed once at the bottom of the page (or inside `<hackathon-page-shell>`, which embeds it for you).

## Properties & Attributes

None.

## Events

None.

## Slots

None — the footer's content is fixed by the spec to keep visual consistency across products and variants.

## CSS Custom Properties

| Property                                  | Default                              | Description                          |
|-------------------------------------------|--------------------------------------|--------------------------------------|
| `--hackathon-site-footer-bg`              | `var(--bg, #0d192d)`                 | Top-level footer background.         |
| `--hackathon-site-footer-bg-deep`         | `#07101f`                            | Main attribution block background.   |
| `--hackathon-site-footer-bg-utah`         | `#2a2a2a`                            | Utah.gov bottom bar background.      |
| `--hackathon-site-footer-connect-bg`      | `#182438`                            | "Let's connect" thin bar background. |
| `--hackathon-site-footer-text`            | `var(--text, #ffffff)`               | Default text color.                  |
| `--hackathon-site-footer-text-muted`      | `var(--text-muted, #a8b2d1)`         | Muted text color.                    |
| `--hackathon-site-footer-brand-green`     | `var(--brand-green, #11df81)`        | Brand green for hover states & accents. |
| `--hackathon-site-footer-border`          | `var(--border, #374355)`             | Border color (Utah.gov bar top).     |
| `--hackathon-site-footer-padding-x`       | `32px`                               | Horizontal padding inside bars.      |
| `--hackathon-site-footer-max-width`       | `1200px`                             | Max width of the inner content rows. |
| `--hackathon-site-footer-font-size`       | `var(--font-size-base, 18px)`        | Base font size.                      |

## States

The footer is purely static — no loading, error, or empty states.

## Accessibility

- Social icons are real `<a>` elements with `aria-label` for each network.
- Statutory links open in a new tab with `rel="noreferrer"`.

## Dependencies

- **JS lib** — `/hackathon/ui-shared/theme` (runtime CSS-vars only).
- **JS lib** — `/alera/shared-js/lit`.
