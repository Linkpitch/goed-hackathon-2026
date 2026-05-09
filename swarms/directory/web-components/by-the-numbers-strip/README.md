# by-the-numbers-strip

Four-cell editorial chyron for the Directory homepage and section pages — companies, funding raised, acquisitions, cities represented. Pure spectacle: live aggregates from `list-startup-stats`, formatted as a marketing line.

The strip is **decorative** and never blocks the page on errors. If the stats request fails, the cells render `—` placeholders so the strip stays visible and the page layout doesn't shift.

## Installation

```html
<script type="module" src="/hackathon/directory/by-the-numbers-strip.js"></script>
<!-- Or via the swarm bundle -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

Global (homepage):

```html
<by-the-numbers-strip></by-the-numbers-strip>
```

Sector-scoped (sector page):

```html
<by-the-numbers-strip></by-the-numbers-strip>
<script type="module">
  document.querySelector('by-the-numbers-strip').scope = { sector: 'fintech' };
</script>
```

City-scoped or program-scoped:

```js
strip.scope = { city: 'Salt Lake City' };
strip.scope = { program_id: '2611' };
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `scope` | *(property only)* | `{ sector?: string, city?: string, program_id?: string } \| null` | `null` | Optional aggregate scope passed to `list-startup-stats`. Each field is independently optional. Empty object `{}` is treated as no scope. |

`scope` is property-only because objects don't round-trip through HTML attributes.

## Events

None. The strip is pure data display.

## Slots

None.

## Render

| Cell | Format | Notes |
|---|---|---|
| companies | `Intl.NumberFormat('en-US')` (e.g. `847`, `1,234`) | `totalCompanies` |
| funding raised | Compact USD (`$1.2B`, `$640M`, `$750K`, `$42`) | `fundingRaisedUsd` — trailing `.0` trimmed |
| acquisitions | `Intl.NumberFormat('en-US')` | `acquisitionsCount` |
| cities represented | `Intl.NumberFormat('en-US')` | `citiesRepresented` |

Zero values render as `0` — never elided. Layout integrity > eliding zero.

### USD formatting

This component owns its own compact formatter (`$1.2B` / `$640M`) because it sums across the whole ecosystem. The per-startup formatter on `<hackathon-startup-card>` only goes up to `$N.NM`; the two are intentionally distinct.

## CSS Custom Properties

| Property | Default | Description |
|---|---|---|
| `--by-the-numbers-strip-text` | `var(--text, #ffffff)` | Foreground color |
| `--by-the-numbers-strip-text-muted` | `var(--text-muted, #a8b2d1)` | Caption color |
| `--by-the-numbers-strip-brand` | `var(--brand-green, #11df81)` | Reserved for future variants |
| `--by-the-numbers-strip-border` | `var(--border, #374355)` | Divider color |
| `--by-the-numbers-strip-number-size` | `clamp(2.5rem, 6vw, 4.5rem)` | Big-number font-size |
| `--by-the-numbers-strip-number-weight` | `700` | Big-number weight |
| `--by-the-numbers-strip-number-color` | `var(--text, #ffffff)` | Big-number color |
| `--by-the-numbers-strip-number-line-height` | `1` | Big-number line height |
| `--by-the-numbers-strip-label-size` | `0.75rem` | Caption font-size |
| `--by-the-numbers-strip-label-weight` | `700` | Caption weight |
| `--by-the-numbers-strip-label-tracking` | `0.15em` | Caption letter-spacing (matches `.eyebrow` utility) |
| `--by-the-numbers-strip-label-color` | `var(--text-muted, #a8b2d1)` | Caption color |
| `--by-the-numbers-strip-gap-x` | `32px` | Horizontal gap between cells |
| `--by-the-numbers-strip-gap-y` | `14px` | Vertical gap between number and label |
| `--by-the-numbers-strip-cell-gap` | `8px` | Gap between number and label inside a cell |
| `--by-the-numbers-strip-divider` | `1px solid var(--border)` | Divider between cells |

## States

- **Loading / error** — every cell renders `—`. The strip is never absent from the layout once mounted.
- **Loaded** — four numbers with their captions.
- **Mobile (≤ 720px)** — collapses to a 2×2 grid; vertical dividers become horizontal between rows.

## Accessibility

- Wrapper is `role="group"` with `aria-label="Directory by the numbers"`.
- Numbers are real text (not background images) and read by screen readers.
- Captions stay in the DOM as plain text under each number.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon API** (`/hackathon/api/api.js`) — `api.startups.stats`
