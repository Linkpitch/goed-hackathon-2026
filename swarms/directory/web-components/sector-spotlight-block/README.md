# sector-spotlight-block

Editorial block spotlighting a single sector on the Directory homepage. Renders a sector headline, a host-supplied editorial blurb, 4–6 representative startup cards, and a "See all N {Sector} companies →" link to the sector page.

The component **does not fetch the blurb itself** — it always comes in as a prop. The host page owns blurb rotation (per the magazine-architecture concept: which sector gets featured this visit is the page's call, not this component's).

## Installation

```html
<script type="module" src="/hackathon/directory/sector-spotlight-block.js"></script>
<!-- Or via the swarm bundle (also pulls in hackathon-startup-card) -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<sector-spotlight-block sector="bio-medtech"></sector-spotlight-block>

<script type="module">
  document.querySelector('sector-spotlight-block').blurb =
    "Utah's Bio-Medtech sector spans cardiovascular devices in Lehi, " +
    "diagnostics out of the U, and a steady run of acquisitions over " +
    "the last decade. The Wasatch Front concentration is unusual for a " +
    "non-coastal market.";
</script>
```

With explicit curated companies (overrides the deterministic top-by-funding selection):

```html
<sector-spotlight-block sector="fintech" featured-ids='["altitude-ai","alcomy"]'></sector-spotlight-block>
```

## Behavior

**Card selection:**
- If `featuredIds` is non-empty, each id is treated as a startup **slug** and fetched via `api.startups.get({ slug })`. Slugs that 404 are `console.warn`'d and skipped — the rest still render.
- Otherwise, deterministic: `api.startups.list({ sector: [this.sector], company_status: ['active','acquired'], sort: 'funding_total_desc', limit: 5 })`.

**Total count for footer link:**
- When `featuredIds` is used, fetched separately via a single `list-startups` call with `limit: 1` (read `.total`).
- Otherwise, folded from the same list call that supplied the cards.

**Render gate:**
- If `sector` is empty, renders nothing.
- After fetch completes, if no startups loaded (everything 404'd, or the sector has zero companies), renders nothing.
- During the initial fetch, renders the headline + blurb + skeleton card grid.

**Self-navigation:** listens to `startup-select` and navigates to `/directory/companies/{slug}`.

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `sector` | `sector` (reflected) | `string` (`'b2b-software' \| 'bio-medtech' \| 'consumer' \| 'energy' \| 'fintech' \| 'marketplaces' \| 'security'`) | `''` | The sector to spotlight. **Required** for any rendering. |
| `blurb` | `blurb` | `string` | `''` | Editorial paragraph rendered under the headline. Passed in by the host page from the `sector-blurbs` concept. |
| `featuredIds` | `featured-ids` | `string[]` | `[]` | Optional curated startup **slugs**. When non-empty, overrides the deterministic top-by-funding selection. |

## Events

The component does **not** emit any events of its own. It captures `startup-select` from its child cards and self-navigates.

## Slots

None.

## CSS Custom Properties

| Property | Default | Description |
|---|---|---|
| `--sector-spotlight-block-text` | `var(--text, #ffffff)` | Foreground |
| `--sector-spotlight-block-text-muted` | `var(--text-muted, #a8b2d1)` | Muted text |
| `--sector-spotlight-block-brand` | `var(--brand-green, #11df81)` | Brand color |
| `--sector-spotlight-block-headline-size` | `clamp(1.75rem, 4vw, 2.5rem)` | Headline font-size |
| `--sector-spotlight-block-headline-weight` | `700` | Headline weight |
| `--sector-spotlight-block-headline-tracking` | `0.05em` | Headline letter-spacing |
| `--sector-spotlight-block-headline-color` | `var(--brand-green)` | Headline color |
| `--sector-spotlight-block-headline-line-height` | `1.15` | Headline line height |
| `--sector-spotlight-block-blurb-size` | `1.05rem` | Blurb font-size |
| `--sector-spotlight-block-blurb-color` | `var(--text-muted)` | Blurb color |
| `--sector-spotlight-block-blurb-line-height` | `1.55` | Blurb line height |
| `--sector-spotlight-block-blurb-max-width` | `720px` | Blurb readable width cap |
| `--sector-spotlight-block-grid-min` | `280px` | Min card column width (auto-fit grid) |
| `--sector-spotlight-block-grid-gap` | `16px` | Card grid gap |
| `--sector-spotlight-block-see-all-color` | `var(--brand-green)` | Footer link color |
| `--sector-spotlight-block-see-all-size` | `0.95rem` | Footer link font-size |
| `--sector-spotlight-block-see-all-tracking` | `0.04em` | Footer link letter-spacing |
| `--sector-spotlight-block-section-gap` | `24px` | Vertical rhythm between headline / blurb / grid / footer |

## States

- **No `sector` set** — renders nothing.
- **Initial fetch** — headline + blurb + skeleton card grid.
- **Loaded with 0 startups** — renders nothing (all `featuredIds` failed, or the sector is genuinely empty).
- **Loaded with startups** — full block: headline, blurb, card grid, footer link.

## Sector display labels

| `sector` value | Headline |
|---|---|
| `b2b-software` | `B2B Software in Utah` |
| `bio-medtech` | `Bio-Medtech in Utah` |
| `consumer` | `Consumer in Utah` |
| `energy` | `Energy in Utah` |
| `fintech` | `Fintech in Utah` |
| `marketplaces` | `Marketplaces in Utah` |
| `security` | `Security in Utah` |

Unknown sector values are passed through verbatim.

## Accessibility

- The block is a `<section>` with `aria-labelledby` pointing at the headline.
- The card grid is `role="list"`; each cell is `role="listitem"`.
- The footer link is a real `<a href>` so right-click / open-in-new-tab works.
- Skeleton cards are `aria-hidden`.

## Out of scope

- **Blurb rotation logic** — this lives on the host page (see the `magazine-architecture` concept).
- **Blurb fetching** — never fetched here; always passed via prop.
- **Sector validation** — the `sector` enum is constrained at the type level; passing a garbage value will result in zero results and the block hides itself.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon API** (`/hackathon/api/api.js`) — `api.startups.list`, `api.startups.get`
- **hackathon-startup-card** (`/hackathon/ui-shared/hackathon-startup-card.js`)
- **Startup data model** (`/hackathon/startup`)
