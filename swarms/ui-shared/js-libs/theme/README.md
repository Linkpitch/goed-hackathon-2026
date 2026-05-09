# Hackathon Theme

Design tokens and base styles for the Startup State design system. Consumed by every component and page in the hackathon build.

**Served at:** `/hackathon/ui-shared/js-libs/theme.js`  
**Raw CSS at:** `/hackathon/ui-shared/js-libs/theme/theme.css`

---

## Consumption patterns

### Pattern A — JS import (components, libs)

```typescript
import { applyTheme, theme, COLOR_BRAND_GREEN } from 'hackathon--ui-shared--theme';

// Inject all tokens + utility classes into :root (idempotent)
applyTheme();

// Use the CSS string directly in a shadow-DOM component
const styles = new CSSStyleSheet();
styles.replaceSync(theme);
```

### Pattern B — raw `<link>` (HTML pages)

```html
<link rel="stylesheet" href="/hackathon/ui-shared/js-libs/theme/theme.css">
```

No JS required. All CSS custom properties, utility classes, and animations are available immediately.

---

## API reference

### `applyTheme(): void`

Injects the full theme CSS into `document.head` as a `<style>` element. Idempotent — a `data-hackathon-theme="applied"` attribute on `<html>` prevents double-injection. Safe to call in any component's `connectedCallback` or page init script.

```typescript
import { applyTheme } from 'hackathon--ui-shared--theme';
applyTheme(); // call once; subsequent calls are no-ops
```

### `theme: string`

The full CSS as a string. Use this to adopt styles into a shadow DOM via `CSSStyleSheet` or a `<style>` element.

```typescript
import { theme } from 'hackathon--ui-shared--theme';

// Constructable stylesheet (preferred for shadow DOM)
const sheet = new CSSStyleSheet();
sheet.replaceSync(theme);
this.shadowRoot.adoptedStyleSheets = [sheet];
```

---

## Token constants

All constants are exported as plain strings for use in JS-controlled inline styles, `matchMedia` calls, or animation logic.

### Colors

| Export | Value | Role |
|---|---|---|
| `COLOR_BG` | `#0D192D` | Primary page background (deep navy) |
| `COLOR_BG_ELEVATED` | `#2f3d5a` | Hover/secondary surfaces |
| `COLOR_BORDER` | `#374355` | Default border |
| `COLOR_TEXT` | `#ffffff` | Default body text |
| `COLOR_TEXT_MUTED` | `#a8b2d1` | De-emphasized supporting text |
| `COLOR_BRAND_GREEN` | `#11DF81` | Primary action color |
| `COLOR_BRAND_GREEN_LIGHT` | `#A3F0AE` | Lighter mint variant |
| `COLOR_BRAND_GREEN_DARK` | `#04813e` | Deep green (header context) |
| `COLOR_ACCENT_AMBER` | `#E5A11A` | Newsletter/CTA emphasis |
| `COLOR_INPUT_BG` | `#242d3d` | Dark input field background |
| `COLOR_INPUT_TEXT_LIGHT` | `#2f3d5a` | Navy text in light inputs |
| `COLOR_INPUT_TEXT_DARK` | `#ffffff` | White text in dark inputs |

### Typography

| Export | Value |
|---|---|
| `FONT_SIZE_BASE` | `'18px'` |
| `LINE_HEIGHT_BASE` | `'1.6'` |
| `FONT_SIZE_H1` | `'clamp(2.5rem, 6vw, 4.5rem)'` |
| `FONT_SIZE_H2` | `'clamp(1.75rem, 4vw, 2.5rem)'` |
| `FONT_SIZE_H3` | `'clamp(1.25rem, 2.5vw, 1.75rem)'` |

### Layout

| Export | Value |
|---|---|
| `CONTAINER_MAX` | `'1200px'` |
| `SECTION_PADDING` | `'65px'` |

### Animation durations

| Export | Value |
|---|---|
| `ANIM_GRADIENT_DURATION` | `'14s'` |
| `ANIM_PULSE_DURATION` | `'2s'` |

### Breakpoints

| Export | Value |
|---|---|
| `BREAKPOINT_MD` | `'(min-width: 768px)'` |
| `BREAKPOINT_LG` | `'(min-width: 1024px)'` |
| `BREAKPOINT_XL` | `'(min-width: 1200px)'` |

---

## CSS custom properties

All tokens are set on `:root` and available everywhere via `var(--token-name)`.

| Property | Value |
|---|---|
| `--bg` | `#0D192D` |
| `--bg-elevated` | `#2f3d5a` |
| `--border` | `#374355` |
| `--text` | `#ffffff` |
| `--text-muted` | `#a8b2d1` |
| `--brand-green` | `#11DF81` |
| `--brand-green-light` | `#A3F0AE` |
| `--brand-green-dark` | `#04813e` |
| `--accent-amber` | `#E5A11A` |
| `--input-bg` | `#242d3d` |
| `--input-text-light` | `#2f3d5a` |
| `--input-text-dark` | `#ffffff` |
| `--font-size-base` | `18px` |
| `--line-height-base` | `1.6` |
| `--font-size-h1` | `clamp(2.5rem, 6vw, 4.5rem)` |
| `--font-size-h2` | `clamp(1.75rem, 4vw, 2.5rem)` |
| `--font-size-h3` | `clamp(1.25rem, 2.5vw, 1.75rem)` |
| `--container-max` | `1200px` |
| `--section-padding` | `65px` |

---

## Utility classes

| Class | Purpose |
|---|---|
| `.eyebrow` | All-caps, letter-spaced kicker text |
| `.container` | Max-width centered layout wrapper |
| `.section` | 65px top/bottom section padding |
| `.btn-pill` | Primary filled green pill button |
| `.btn-pill-outline` | Secondary outline green pill button |
| `.link-inline` | Bold, 3px-underline inline link |
| `.no-underline` | Removes underlines from child/self links |
| `.animated-v-gradient` | 14s amber→purple→green gradient scroll |
| `.animated-logo-icon` | 2s drop-shadow pulse (logo motif) |
| `.color-inherit` | Forces all descendants to inherit color |

---

## Dependencies

None. Pure CSS + TS constants, no runtime imports.
