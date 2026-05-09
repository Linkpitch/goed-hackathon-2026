# hackathon-startup-card

The single visual identity for a startup, used everywhere on the site — magazine rows on the Directory homepage, sector and city pages, the browse grid, map popups, and program-page alumni grids. The `variant` prop controls which signal line is foregrounded; the rest of the card stays consistent so a startup looks like the same startup in every context.

The component is **presentational only** — the host passes a (full or partial) startup record and owns navigation. The card emits `startup-select` with the startup's slug; what happens next is the host's call.

## Installation

The component is auto-discovered and served at its swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/ui-shared/hackathon-startup-card.js"></script>

<!-- Or load via the parent swarm bundle (includes all hackathon/ui-shared components and libs) -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

## Usage

```html
<!-- Default (browse, magazine homepage default rows): city as signal -->
<hackathon-startup-card></hackathon-startup-card>
<script>
  document.querySelector('hackathon-startup-card').startup = {
    slug: 'altitude-ai',
    name: 'Altitude AI',
    logo_url: 'https://logo.clearbit.com/altitude.ai',
    photo_gallery: ['https://cdn.example.com/altitude-team.jpg'],
    sector: 'b2b-software',
    stage: 'series-a',
    city: 'Salt Lake City',
    verification_status: 'verified',
  };
</script>

<!-- Funding row: "Series A · 2024 · $8M" -->
<hackathon-startup-card variant="funding"></hackathon-startup-card>

<!-- Hiring row: "23 open roles" -->
<hackathon-startup-card variant="hiring"></hackathon-startup-card>

<!-- Outcomes shelf: "Acquired by Stripe · 2023" -->
<hackathon-startup-card variant="outcome"></hackathon-startup-card>

<!-- Map popup / dense rows: logo + name + sector chip only -->
<hackathon-startup-card variant="compact"></hackathon-startup-card>
```

Listen for selection:

```js
document.addEventListener('startup-select', (e) => {
  window.location.href = `/directory/companies/${e.detail.slug}`;
});
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `startup` | *(property only)* | `object \| null` | `null` | A full or partial startup record matching the [`/hackathon/startup`](../../../data-models/startup) data model. **`slug` AND `name` are required for the card to render anything** — without both, the component renders nothing. All other fields are optional and rendered only when present. |
| `variant` | `variant` (reflected) | `'default' \| 'funding' \| 'hiring' \| 'outcome' \| 'compact'` | `'default'` | Controls which signal line is foregrounded. See [Variants](#variants). |

`startup` is property-only because objects don't round-trip cleanly through HTML attributes. Set it via JS, or via Lit's `.startup=${data}` template binding.

### Startup record fields used

The card consumes (but does not require) these snake_case fields, matching the `startup` data model verbatim:

`slug`, `name`, `logo_url`, `photo_gallery[]`, `sector`, `stage`, `city`, `is_hiring`, `open_positions_count`, `funding_total_usd`, `funding_last_round_series`, `funding_last_round_year`, `company_status`, `status_note`, `verification_status`.

Unknown fields are ignored. Missing fields degrade gracefully — no chip, no signal line, no fallback prose.

## Variants

| Variant | Signal line | Photo | Stage chip | Acquired stamp |
|---|---|---|---|---|
| `default` | `city` (silent if missing) | yes (when `photo_gallery[0]` present) | yes (when `stage` present) | yes — when `company_status === 'acquired'` |
| `funding` | `Series A · 2024 · $8M` (any subset of series / year / total, joined by `·`; line hidden if all three are missing) | yes | yes | no |
| `hiring` | `23 open roles` (singular `1 open role`); `Hiring` if `is_hiring && open_positions_count == null`; line hidden if `!is_hiring` | yes | yes | no |
| `outcome` | Parsed from `status_note` — `Acquired by {X} · YYYY`. Falls back to `Acquired · YYYY` if no acquirer can be extracted, or `Acquired` if no year is found. | yes | yes | always |
| `compact` | (none) | no | no | no |

The parent chose the variant; the card never silently falls back to `default`. If the variant's signal data is missing, the signal line is hidden and the rest of the card is unchanged.

### USD formatting (funding variant)

| Amount | Display |
|---|---|
| `≥ $1,000,000` | `$N.NM` (one decimal, trailing `.0` trimmed — `8000000` → `$8M`, `2400000` → `$2.4M`) |
| `≥ $1,000` | `$NK` (rounded — `750000` → `$750K`) |
| `< $1,000` | `$N` |

### Display labels for closed enums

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

When `logo_url` is missing or empty, a monogram tile is rendered: the first character of `name` (uppercase ASCII letters and digits only — anything else falls back to `?`). The tile background is colored by `sector` so two startups in the same sector look related at a glance:

| Sector | Default monogram color |
|---|---|
| b2b-software | `#1c5fd9` (blue) |
| bio-medtech | `#11A36A` (deep green) |
| consumer | `#E5A11A` (amber) |
| energy | `#E0581A` (orange) |
| fintech | `#0FB5B5` (teal) |
| marketplaces | `#8C5BD9` (purple) |
| security | `#C0394A` (red) |

All seven are exposed as CSS custom properties so a host can override per-page (see below).

## Events

| Event | Detail | When fired |
|---|---|---|
| `startup-select` | `{ slug: string }` | On click, and on keyboard activation (`Enter` or `Space`) when the card has focus. Bubbles, composed. |

The card never navigates by itself — no `href`, no `window.location`. The host listens and decides where to go.

## Slots

None. The card is fully data-driven; consumers pick a variant rather than slotting in their own signal. Edit affordances and claim CTAs are intentionally **not** part of this component (they live on the detail page).

## CSS Custom Properties

All visual properties are exposed as `--hackathon-startup-card-*` custom properties so the card can be themed without specificity fights. Defaults reference the [`hackathon/ui-shared/theme`](../../js-libs/theme) tokens.

### Card chrome

| Property | Default | Description |
|---|---|---|
| `--hackathon-startup-card-bg` | `var(--bg-elevated, #2f3d5a)` | Card background |
| `--hackathon-startup-card-border-color` | `var(--border, #374355)` | Card border color |
| `--hackathon-startup-card-border` | `1px solid var(--hackathon-startup-card-border-color)` | Full border shorthand |
| `--hackathon-startup-card-radius` | `12px` | Card corner radius |
| `--hackathon-startup-card-padding` | `20px` | Card internal padding |
| `--hackathon-startup-card-gap` | `14px` | Vertical gap between card sections |
| `--hackathon-startup-card-hover-translate` | `-2px` | Y-translate on hover (set to `0` to disable lift) |
| `--hackathon-startup-card-hover-shadow` | `0 12px 30px rgba(0, 0, 0, 0.35)` | Elevation shadow on hover |
| `--hackathon-startup-card-focus-color` | `var(--brand-green, #11df81)` | Focus-ring and hover-border color |

### Photo

| Property | Default | Description |
|---|---|---|
| `--hackathon-startup-card-photo-aspect` | `16 / 9` | Aspect ratio of the photo banner |
| `--hackathon-startup-card-photo-radius` | `8px` | Photo banner inner radius (top corners follow card radius) |
| `--hackathon-startup-card-photo-bg` | `var(--bg, #0d192d)` | Background while photo loads |

### Logo / monogram

| Property | Default | Description |
|---|---|---|
| `--hackathon-startup-card-logo-size` | `48px` | Width and height of the logo / monogram tile |
| `--hackathon-startup-card-logo-radius` | `8px` | Tile corner radius |
| `--hackathon-startup-card-logo-bg` | `var(--bg, #0d192d)` | Logo tile background (behind transparent logos) |
| `--hackathon-startup-card-logo-border` | `1px solid var(--border, #374355)` | Logo tile border |
| `--hackathon-startup-card-monogram-color` | `#ffffff` | Monogram letter color |
| `--hackathon-startup-card-monogram-size` | `1.25rem` | Monogram letter font size |
| `--hackathon-startup-card-monogram-weight` | `700` | Monogram letter weight |
| `--hackathon-startup-card-monogram-bg-b2b-software` | `#1c5fd9` | Monogram bg, b2b-software |
| `--hackathon-startup-card-monogram-bg-bio-medtech` | `#11A36A` | Monogram bg, bio-medtech |
| `--hackathon-startup-card-monogram-bg-consumer` | `#E5A11A` | Monogram bg, consumer |
| `--hackathon-startup-card-monogram-bg-energy` | `#E0581A` | Monogram bg, energy |
| `--hackathon-startup-card-monogram-bg-fintech` | `#0FB5B5` | Monogram bg, fintech |
| `--hackathon-startup-card-monogram-bg-marketplaces` | `#8C5BD9` | Monogram bg, marketplaces |
| `--hackathon-startup-card-monogram-bg-security` | `#C0394A` | Monogram bg, security |
| `--hackathon-startup-card-monogram-bg-default` | `var(--bg, #0d192d)` | Monogram bg when sector is missing/unknown |

### Name

| Property | Default | Description |
|---|---|---|
| `--hackathon-startup-card-name-color` | `var(--text, #ffffff)` | Name text color |
| `--hackathon-startup-card-name-size` | `1.125rem` | Name font size |
| `--hackathon-startup-card-name-weight` | `700` | Name font weight |
| `--hackathon-startup-card-name-line-height` | `1.25` | Name line height |

### Chips (sector / stage)

| Property | Default | Description |
|---|---|---|
| `--hackathon-startup-card-chip-bg` | `var(--bg, #0d192d)` | Chip background |
| `--hackathon-startup-card-chip-color` | `var(--text, #ffffff)` | Chip text color |
| `--hackathon-startup-card-chip-border` | `1px solid var(--border, #374355)` | Chip border (default) |
| `--hackathon-startup-card-chip-radius` | `9999px` | Chip corner radius (pill) |
| `--hackathon-startup-card-chip-padding` | `4px 10px` | Chip padding |
| `--hackathon-startup-card-chip-size` | `0.72rem` | Chip font size |
| `--hackathon-startup-card-chip-weight` | `700` | Chip font weight |
| `--hackathon-startup-card-chip-tracking` | `0.08em` | Chip letter-spacing |
| `--hackathon-startup-card-chip-gap` | `6px` | Gap between chips |
| `--hackathon-startup-card-chip-sector-color` | `var(--brand-green, #11df81)` | Sector chip text color (foregrounded) |
| `--hackathon-startup-card-chip-sector-border` | `1px solid var(--brand-green-dark, #04813e)` | Sector chip border |
| `--hackathon-startup-card-chip-stage-color` | `var(--text-muted, #a8b2d1)` | Stage chip text color (de-emphasized) |

### Signal line

| Property | Default | Description |
|---|---|---|
| `--hackathon-startup-card-signal-color` | `var(--text-muted, #a8b2d1)` | Signal-line text color |
| `--hackathon-startup-card-signal-size` | `0.875rem` | Signal-line font size |
| `--hackathon-startup-card-signal-weight` | `500` | Signal-line font weight |

### Verified badge

| Property | Default | Description |
|---|---|---|
| `--hackathon-startup-card-verified-bg` | `var(--brand-green, #11df81)` | Verified badge background |
| `--hackathon-startup-card-verified-color` | `var(--bg, #0d192d)` | Verified check color |
| `--hackathon-startup-card-verified-size` | `16px` | Verified badge diameter |

### Acquired stamp

| Property | Default | Description |
|---|---|---|
| `--hackathon-startup-card-acquired-color` | `var(--accent-amber, #E5A11A)` | Stamp color (text + border) |
| `--hackathon-startup-card-acquired-size` | `0.7rem` | Stamp font size |
| `--hackathon-startup-card-acquired-tracking` | `0.18em` | Stamp letter-spacing |

## States

- **Empty (no startup, or missing slug/name)** — renders nothing visible.
- **Default** — full card with logo (or monogram), name, sector + stage chips, optional photo banner, signal line.
- **Hover** (pointer devices only) — subtle lift (`translateY(-2px)`) plus elevation shadow and brand-green border tint.
- **Focus** — brand-green border + 2px brand-green focus ring on the card itself (single tab stop).
- **Verified** — small green check badge next to the name. Unverified records are *not* stamped — verified is an upgrade signal, not unverified a demerit.
- **Acquired** — small amber bordered "ACQUIRED" stamp at the bottom of the card. Shown on `outcome` variant always; on `default` only when `company_status === 'acquired'`. Suppressed in `compact`.
- **Compact** — flex-row layout, smaller padding, no photo, no stage chip, no signal, no stamp. For map popups and dense rows.

## Accessibility

- The card is a single tab stop. Rendered as `<a role="link" tabindex="0">` with no `href` (host owns navigation).
- `aria-label` synthesizes a screen-reader-friendly summary: `"{name}, {sector}, {stage}, in {city} — acquired"` (each segment included only when present).
- Sector and stage chips carry their own `aria-label` (e.g. `"Sector: B2B Software"`, `"Stage: Series A"`).
- The verified badge is a `role="img"` with `aria-label="Verified profile"`.
- The acquired stamp is rendered as text (not background-image) so it's announced; carries `aria-label="Acquired company"`.
- Activated by **Enter** and **Space** when focused; both emit `startup-select`.
- Hover lift is gated on `@media (hover: hover)` to avoid sticky hover on touch devices.
- Color is never the only signal — sector is also a chip with text, verified is a badge with a label, acquired is text in a stamp.

## Out of scope

- **No edit affordance.** Editing lives on the detail page.
- **No claim CTA.** Claim flow lives on the detail page.
- **No internal loading or error state.** This is a presentational component; consumers pass a startup record (full or partial) that's already loaded.
- **No navigation.** The card emits `startup-select`; the host decides where to go.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`) — base component framework.
- **Hackathon Theme** (`/hackathon/ui-shared/theme.js`) — design tokens (`--bg`, `--bg-elevated`, `--border`, `--brand-green`, `--brand-green-dark`, `--text`, `--text-muted`, `--accent-amber`).
- **Startup data model** ([`/hackathon/startup`](../../../data-models/startup)) — the field shape this card consumes.
