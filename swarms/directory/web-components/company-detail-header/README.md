# company-detail-header

Magazine cover-feel header for a startup detail page. Large logo (or
sector-colored monogram fallback), the company name as `<h1>`, sector
chip, optional stage chip, city, optional verified badge, optional
hiring badge — and a thin divider underneath. The page composes the
funding panel, photo gallery, and other panels as siblings.

Visual conventions follow
[`hackathon-funding-panel`](../../../ui-shared/web-components/hackathon-funding-panel)
and [`hackathon-startup-card`](../../../ui-shared/web-components/hackathon-startup-card).
The sector-color palette is re-declared as constants here rather than
imported, so the component stays self-contained; both surfaces stay in
sync via the `/hackathon/startup` data model.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/directory/company-detail-header.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<company-detail-header></company-detail-header>
<script>
  document.querySelector('company-detail-header').startup = {
    slug: 'altitude-ai',
    name: 'Altitude AI',
    logo_url: 'https://logo.clearbit.com/altitude.ai',
    sector: 'b2b-software',
    stage: 'series-a',
    city: 'Salt Lake City',
    is_hiring: true,
    open_positions_count: 23,
    verification_status: 'verified',
  };
</script>
```

Or via Lit binding from the page:

```html
<company-detail-header .startup=${startup}></company-detail-header>
```

## Properties & Attributes

| Property  | Attribute | Type | Default | Description |
|-----------|-----------|------|---------|-------------|
| `startup` | *(property only)* | `object \| null` | `null` | A startup record matching the [`/hackathon/startup`](../../../data-models/startup) data model — typically the full `startup` returned by `api.startups.get()`. **`name` is required**; without it, the component renders nothing. All other fields are optional and rendered only when present. |

`startup` is property-only because objects don't round-trip cleanly
through HTML attributes.

### Startup record fields used

`name`, `logo_url`, `sector`, `stage`, `city`, `is_hiring`,
`open_positions_count`, `verification_status`. Unknown fields are
ignored.

### Display labels for closed enums

Same labels as [`hackathon-startup-card`](../../../ui-shared/web-components/hackathon-startup-card):

| Sector value | Display |
|---|---|
| `b2b-software` | `B2B Software` |
| `bio-medtech` | `Bio-Medtech` |
| `consumer` | `Consumer` |
| `energy` | `Energy` |
| `fintech` | `Fintech` |
| `marketplaces` | `Marketplaces` |
| `security` | `Security` |

| Stage value | Display |
|---|---|
| `bootstrapped` | `Bootstrapped` |
| `pre-seed` | `Pre-seed` |
| `seed` | `Seed` |
| `series-a` | `Series A` |
| `series-b` | `Series B` |
| `series-c` | `Series C` |
| `series-d-plus` | `Series D+` |

Unknown values pass through verbatim.

### Logo / monogram fallback

When `logo_url` is missing or empty, a monogram tile is rendered with
the first ASCII letter or digit of `name` (uppercase; non-ASCII falls
back to `?`). The tile background follows the same seven-color
sector→color palette as `hackathon-startup-card`.

### Hiring badge

Rendered inline in the meta row (after the city), as a small green pill:

| `is_hiring` | `open_positions_count` | Badge |
|---|---|---|
| `true` | a positive integer | `"23 open roles"` (`"1 open role"` for `1`) |
| `true` | `null`, `0`, or missing | `"Hiring"` |
| `false` or missing | *(any)* | not rendered |

### Verified badge

When `verification_status === 'verified'`, a small green check badge
appears next to the company name. Unverified records are *not* stamped
— verified is an upgrade signal, not unverified a demerit.

## Events

None.

## Slots

None.

## CSS Custom Properties

### Layout

| Property | Default | Description |
|----------|---------|-------------|
| `--company-detail-header-gap` | `24px` | Horizontal gap between logo and body. |
| `--company-detail-header-divider-margin-top` | `28px` | Space between the meta row and the bottom divider. |
| `--company-detail-header-divider-color` | `var(--border, #374355)` | Bottom divider color. |

### Logo / monogram

| Property | Default | Description |
|----------|---------|-------------|
| `--company-detail-header-logo-size` | `112px` | Width and height of the logo / monogram tile. |
| `--company-detail-header-logo-radius` | `16px` | Tile corner radius. |
| `--company-detail-header-logo-bg` | `var(--bg, #0d192d)` | Logo tile background (behind transparent logos). |
| `--company-detail-header-logo-border` | `1px solid var(--border, #374355)` | Logo tile border. |
| `--company-detail-header-monogram-color` | `#ffffff` | Monogram letter color. |
| `--company-detail-header-monogram-size` | `3rem` | Monogram letter font size. |
| `--company-detail-header-monogram-weight` | `700` | Monogram letter weight. |
| `--company-detail-header-monogram-bg-b2b-software` | `#1c5fd9` | Monogram bg, b2b-software. |
| `--company-detail-header-monogram-bg-bio-medtech` | `#11A36A` | Monogram bg, bio-medtech. |
| `--company-detail-header-monogram-bg-consumer` | `#E5A11A` | Monogram bg, consumer. |
| `--company-detail-header-monogram-bg-energy` | `#E0581A` | Monogram bg, energy. |
| `--company-detail-header-monogram-bg-fintech` | `#0FB5B5` | Monogram bg, fintech. |
| `--company-detail-header-monogram-bg-marketplaces` | `#8C5BD9` | Monogram bg, marketplaces. |
| `--company-detail-header-monogram-bg-security` | `#C0394A` | Monogram bg, security. |
| `--company-detail-header-monogram-bg-default` | `var(--bg, #0d192d)` | Monogram bg when sector is missing/unknown. |

### Name (h1)

| Property | Default | Description |
|----------|---------|-------------|
| `--company-detail-header-name-color` | `var(--text, #ffffff)` | Name color. |
| `--company-detail-header-name-size` | `clamp(2rem, 5vw, 3.5rem)` | Name font size. |
| `--company-detail-header-name-weight` | `700` | Name font weight. |
| `--company-detail-header-name-tracking` | `0.01em` | Name letter-spacing. |
| `--company-detail-header-name-line-height` | `1.05` | Name line height. |

### Meta row (chips + city + hiring)

| Property | Default | Description |
|----------|---------|-------------|
| `--company-detail-header-meta-gap` | `10px` | Gap between meta-row items. |
| `--company-detail-header-meta-color` | `var(--text-muted, #a8b2d1)` | Default meta color (city, etc.). |
| `--company-detail-header-meta-size` | `0.95rem` | Meta font size. |

### Chips (sector / stage)

| Property | Default | Description |
|----------|---------|-------------|
| `--company-detail-header-chip-bg` | `var(--bg, #0d192d)` | Chip background. |
| `--company-detail-header-chip-radius` | `9999px` | Chip corner radius (pill). |
| `--company-detail-header-chip-padding` | `5px 12px` | Chip padding. |
| `--company-detail-header-chip-size` | `0.75rem` | Chip font size. |
| `--company-detail-header-chip-weight` | `700` | Chip font weight. |
| `--company-detail-header-chip-tracking` | `0.08em` | Chip letter-spacing. |
| `--company-detail-header-chip-sector-color` | `var(--brand-green, #11df81)` | Sector chip text color. |
| `--company-detail-header-chip-sector-border` | `1px solid var(--brand-green-dark, #04813e)` | Sector chip border. |
| `--company-detail-header-chip-stage-color` | `var(--text-muted, #a8b2d1)` | Stage chip text color. |
| `--company-detail-header-chip-stage-border` | `1px solid var(--border, #374355)` | Stage chip border. |

### Verified badge

| Property | Default | Description |
|----------|---------|-------------|
| `--company-detail-header-verified-bg` | `var(--brand-green, #11df81)` | Verified badge background. |
| `--company-detail-header-verified-color` | `var(--bg, #0d192d)` | Verified check color. |
| `--company-detail-header-verified-size` | `22px` | Verified badge diameter. |

### Hiring badge

| Property | Default | Description |
|----------|---------|-------------|
| `--company-detail-header-hiring-bg` | `rgba(17, 223, 129, 0.15)` | Hiring badge background. |
| `--company-detail-header-hiring-color` | `var(--brand-green, #11df81)` | Hiring badge text color (and dot). |
| `--company-detail-header-hiring-border` | `1px solid var(--brand-green-dark, #04813e)` | Hiring badge border. |
| `--company-detail-header-hiring-radius` | `9999px` | Hiring badge corner radius. |
| `--company-detail-header-hiring-padding` | `5px 14px` | Hiring badge padding. |
| `--company-detail-header-hiring-size` | `0.8125rem` | Hiring badge font size. |
| `--company-detail-header-hiring-weight` | `700` | Hiring badge font weight. |

## States

- **Empty (no startup, or missing `name`)** — renders nothing.
- **Default** — logo (or monogram), h1 name, sector chip, optional
  stage chip, optional city, optional hiring badge, optional verified
  badge, divider underneath.
- **Mobile (< 600px)** — the logo wraps above the body; meta items
  wrap onto multiple lines.

## Accessibility

- Wrapped in a real `<header>` so assistive tech can locate it as the
  page header.
- Meta row uses `<ul role="list">` with `<li>` items; chips and badges
  carry per-item `aria-label`s (e.g. `"Sector: B2B Software"`,
  `"23 open roles — currently hiring"`, `"Verified profile"`).
- The monogram tile is decorative (`aria-hidden="true"`); the meaning
  is carried by the visible name.
- Color is never the only signal — every chip and badge carries text.

## Out of scope

- **No funding panel** — the page composes
  [`hackathon-funding-panel`](../../../ui-shared/web-components/hackathon-funding-panel)
  as a sibling.
- **No photo gallery** — the page composes
  [`company-photo-gallery`](../company-photo-gallery) as a sibling.
- **No edit / claim CTA** — those live further down the detail page.
- **No navigation** — purely presentational.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon Theme** (`/hackathon/ui-shared/theme.js`) — provides
  `--bg`, `--bg-elevated`, `--border`, `--brand-green`,
  `--brand-green-dark`, `--text`, `--text-muted`.
- **Startup data model** ([`/hackathon/startup`](../../../data-models/startup)).
