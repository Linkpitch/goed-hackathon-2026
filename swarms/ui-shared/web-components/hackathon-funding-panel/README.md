# hackathon-funding-panel

Investor-legible card showing a startup's funding profile: total raised, last round, and named investors. Drops into the public profile page unconditionally — when `funding-total-usd` is missing, the component renders nothing visible.

Card chrome matches style-guide §6: `--bg-elevated` background, 1px `--border`, 12px corner radius, generous padding. The total raised renders in large brand-green type; the last round renders as a compact pipe-separated line; investors render as wrapping chips on a `--bg`-colored chip background.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/ui-shared/hackathon-funding-panel.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/ui-shared.js"></script>
```

## Usage

```html
<!-- Fully populated -->
<hackathon-funding-panel
  funding-total-usd="24500000"
  last-round-series="Series B"
  last-round-year="2024"
></hackathon-funding-panel>

<!-- With investors and provenance, set via JS properties -->
<script>
  const panel = document.querySelector('hackathon-funding-panel');
  panel.investors = ['Pelion Venture Partners', 'Album VC', 'Kickstart Fund'];
  panel.provenance = {
    source: 'Crunchbase',
    fetched_at: '2024-10-01',
  };
</script>

<!-- Renders nothing visible — safe to drop in unconditionally -->
<hackathon-funding-panel></hackathon-funding-panel>
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `fundingTotalUsd` | `funding-total-usd` | `number \| null` | `null` | Total raised, in USD. **When null/undefined, the component renders nothing visible.** |
| `lastRoundSeries` | `last-round-series` | `string` | `""` | Last round name, e.g. `"Series B"`. |
| `lastRoundYear` | `last-round-year` | `number \| null` | `null` | Last round year (e.g. `2024`). Rendered verbatim alongside the series. Preferred over `last-round-date`. |
| `lastRoundDate` | `last-round-date` | `string` | `""` | **Deprecated** — ISO 8601 date string, rendered as `MMM YYYY`. Tolerated for backward compatibility; prefer `last-round-year`. Ignored when `last-round-year` is set. |
| `lastRoundAmountUsd` | `last-round-amount-usd` | `number \| null` | `null` | **Deprecated** — last round size, in USD. The data model no longer carries this; tolerated for backward compatibility. |
| `investors` | *(property only)* | `string[]` | `[]` | Named investors. Rendered as wrapping chips. Set via JS property — not an attribute. |
| `provenance` | *(property only)* | `{source?: string, fetched_at?: string} \| null` | `null` | Optional attribution metadata. Rendered as a small italic line at the bottom of the card. Set via JS property — not an attribute. |

### Formatting

- **USD amounts** — `$N.NM` for ≥$1M (one decimal, trailing `.0` trimmed), `$NK` for ≥$1K (rounded), `$N` otherwise. Examples: `24500000` → `$24.5M`, `750000` → `$750K`, `500` → `$500`.
- **Last round time** — prefers `last-round-year` (rendered as `"2024"`); falls back to `last-round-date` parsed as ISO and rendered `MMM YYYY` in UTC. Unparseable date strings render as-is.

## Events

None.

## Slots

None.

## CSS Custom Properties

| Property | Default | Description |
|---|---|---|
| `--hackathon-funding-panel-bg` | `var(--bg-elevated, #2f3d5a)` | Card background. |
| `--hackathon-funding-panel-border-color` | `var(--border, #374355)` | Card border color. |
| `--hackathon-funding-panel-border` | `1px solid var(--hackathon-funding-panel-border-color)` | Full border shorthand. |
| `--hackathon-funding-panel-radius` | `12px` | Card corner radius. |
| `--hackathon-funding-panel-padding` | `32px` | Internal padding. |
| `--hackathon-funding-panel-gap` | `20px` | Vertical gap between sections (eyebrow / total / round / investors / provenance). |
| `--hackathon-funding-panel-eyebrow-color` | `var(--text-muted, #a8b2d1)` | Eyebrow & section-label color. |
| `--hackathon-funding-panel-eyebrow-size` | `0.75rem` | Eyebrow font size. |
| `--hackathon-funding-panel-eyebrow-tracking` | `0.15em` | Eyebrow letter-spacing. |
| `--hackathon-funding-panel-total-color` | `var(--brand-green, #11df81)` | Total raised text color. |
| `--hackathon-funding-panel-total-size` | `clamp(2rem, 4.5vw, 3rem)` | Total raised font size. |
| `--hackathon-funding-panel-total-weight` | `700` | Total raised font weight. |
| `--hackathon-funding-panel-round-color` | `var(--text, #ffffff)` | Last-round line text color. |
| `--hackathon-funding-panel-round-size` | `1rem` | Last-round line font size. |
| `--hackathon-funding-panel-section-label-color` | `var(--text-muted, #a8b2d1)` | "Investors" label color. |
| `--hackathon-funding-panel-section-label-size` | `0.7rem` | "Investors" label font size. |
| `--hackathon-funding-panel-section-label-tracking` | `0.15em` | "Investors" label letter-spacing. |
| `--hackathon-funding-panel-chip-bg` | `var(--bg, #0d192d)` | Investor chip background. |
| `--hackathon-funding-panel-chip-color` | `var(--text, #ffffff)` | Investor chip text color. |
| `--hackathon-funding-panel-chip-border` | `1px solid var(--border, #374355)` | Investor chip border. |
| `--hackathon-funding-panel-chip-radius` | `9999px` | Investor chip corner radius (pill). |
| `--hackathon-funding-panel-chip-padding` | `6px 14px` | Investor chip padding. |
| `--hackathon-funding-panel-chip-size` | `0.85rem` | Investor chip font size. |
| `--hackathon-funding-panel-chip-gap` | `8px` | Gap between investor chips. |
| `--hackathon-funding-panel-provenance-color` | `var(--text-muted, #a8b2d1)` | Provenance line color. |
| `--hackathon-funding-panel-provenance-size` | `0.75rem` | Provenance line font size. |

## States

- **No data** (`funding-total-usd` null/undefined) — the component renders nothing visible. There is no card chrome, no fallback copy. Safe to drop in unconditionally.
- **Total only** — eyebrow + large green total. No last-round line, no investor chips.
- **Total + last round** — eyebrow + total + compact last-round line below. The last-round line shows whichever of series / amount / time (year or date) are present, joined by `·` separators.
- **Total + investors** — eyebrow + total + "Investors" label and wrapping chips.
- **With provenance** — small italic attribution line at the bottom (e.g. *"Source: Crunchbase · as of Oct 2024"*).

## Accessibility

- The card is wrapped in `<section aria-label="Funding">` so assistive tech announces its purpose.
- Investor chips are rendered as a `<ul role="list">` with `<li>` items; chip text is the investor name verbatim.
- Color is never the only signal — every value is also rendered as text.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Theme** (`/hackathon/ui-shared/theme.js`) — provides `--bg-elevated`, `--bg`, `--border`, `--brand-green`, `--text`, `--text-muted` tokens.
