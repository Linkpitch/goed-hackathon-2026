# programs-row

Horizontal-scrolling row of program-alumni summary cards for the Directory homepage. Each card surfaces a program (an accelerator, incubator, or equity-funding resource), the number of directory startups that attended it, a small logo strip of alumni, and links to `/directory/programs/{resource.slug}`.

This is the section that **literally connects the Directory to the Resources Navigator** (per the magazine-architecture concept) — it tells the story that the platform is one thing, not two.

## Installation

```html
<script type="module" src="/hackathon/directory/programs-row.js"></script>
<!-- Or via the swarm bundle -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<programs-row></programs-row>
```

```html
<!-- Show fewer programs -->
<programs-row limit="6"></programs-row>
```

## Behavior

**v1 implementation — runtime discovery.** No dedicated `list-programs-by-alumni-count` aggregate routine exists yet, so on first mount the component:

1. Calls `api.resources.list({ service_type: ['accelerator', 'incubator', 'funding-equity'], limit: 30 })` to get up to 30 candidate programs.
2. For each candidate, in parallel, calls `api.startups.list({ program_id: r.id, limit: 1 })` and reads `total` for the alumni count.
3. Filters to candidates with `total >= 1`, sorts DESC, takes the top `limit`.
4. For each surviving program, fetches up to 5 alumni for their logos.

Worst case: 1 list-resources + 30 list-startups + N list-startups (N ≤ 8) — about 39 round-trips on first paint. Acceptable for v1; the result is cached in a module-scoped variable so the second mount on the same page is free.

> **TODO** When `list-programs-by-alumni-count` (or equivalent aggregate routine) ships, replace `_discover()` with a single call. The cache key (`limit`) and the render shape stay the same.

**Render gate:** when fewer than 3 viable programs are found (each with ≥ 1 alumnus), the row renders nothing. Per the plan-doc: "Never shows a sad shelf of one entry."

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `limit` | `limit` | `number` | `8` | Maximum number of programs to render. Discovery still probes up to 30 candidates regardless. |

## Events

The component does **not** emit any events. Each card is a real `<a href>` link to `/directory/programs/{resource.slug}` so right-click / open-in-new-tab works.

## Slots

None.

## Card structure

Each card renders:

- **Program name** — `resource.title` from the Resources data model.
- **Meta line** — `"{N} companies in the directory attended this program"` (singular `1 company`).
- **Logo strip** — up to 5 alumni logos, drawn from each linked startup's `logo_url`. Startups without `logo_url` render a monogram tile with the first letter of `name` (uppercase ASCII letter / digit, else `?`).
- **Link target** — `/directory/programs/{encodeURIComponent(resource.slug)}`.

The logo strip is built from **the linked startups' `logo_url`** (the startups returned by `list-startups?program_id=...`), not from `resource.notable_alumni`. The two are separate concepts: `notable_alumni` is editorial metadata on the resource record; the logo strip here surfaces the actual directory startups that have a programs_attended cross-link to this resource.

## CSS Custom Properties

| Property | Default | Description |
|---|---|---|
| `--programs-row-text` | `var(--text, #ffffff)` | Foreground |
| `--programs-row-text-muted` | `var(--text-muted, #a8b2d1)` | Muted text |
| `--programs-row-brand` | `var(--brand-green, #11df81)` | Focus / hover accent |
| `--programs-row-border` | `var(--border, #374355)` | Border color |
| `--programs-row-bg-elevated` | `var(--bg-elevated, #2f3d5a)` | Elevated surface bg |
| `--programs-row-title-size` | `1.4rem` | Section title size |
| `--programs-row-title-weight` | `700` | Section title weight |
| `--programs-row-title-tracking` | `0.08em` | Section title letter-spacing |
| `--programs-row-title-color` | `var(--text)` | Section title color |
| `--programs-row-title-margin-bottom` | `16px` | Space between title and row |
| `--programs-row-card-width` | `320px` desktop, `280px` mobile | Card column width |
| `--programs-row-card-bg` | `var(--bg-elevated)` | Card background |
| `--programs-row-card-border-color` | `var(--border)` | Card border color |
| `--programs-row-card-border` | `1px solid var(...)` | Full border shorthand |
| `--programs-row-card-radius` | `12px` | Card corner radius |
| `--programs-row-card-padding` | `20px` | Card internal padding |
| `--programs-row-card-gap` | `14px` | Vertical gap inside the card |
| `--programs-row-card-hover-shadow` | dark drop shadow | Card hover elevation |
| `--programs-row-program-name-size` | `1.1rem` | Program name font-size |
| `--programs-row-program-name-weight` | `700` | Program name font-weight |
| `--programs-row-meta-color` | `var(--text-muted)` | Meta line color |
| `--programs-row-meta-size` | `0.9rem` | Meta line font-size |
| `--programs-row-logo-size` | `32px` | Alumni logo tile size |
| `--programs-row-logo-radius` | `6px` | Alumni logo tile radius |
| `--programs-row-logo-border` | `1px solid var(--border)` | Alumni logo tile border |
| `--programs-row-logo-bg` | `var(--bg)` | Alumni logo tile background |
| `--programs-row-logo-gap` | `6px` | Gap between logos |
| `--programs-row-monogram-color` | `#ffffff` | Monogram letter color |
| `--programs-row-monogram-bg` | `var(--bg)` | Monogram tile background |
| `--programs-row-row-gap` | `16px` | Gap between cards |
| `--programs-row-arrow-size` | `40px` | Arrow button diameter |
| `--programs-row-arrow-bg` | `var(--bg-elevated)` | Arrow button bg |
| `--programs-row-arrow-border` | `1px solid var(--border)` | Arrow button border |
| `--programs-row-arrow-color` | `var(--text)` | Arrow icon color |
| `--programs-row-arrow-hover-color` | `var(--brand-green)` | Arrow icon hover color |
| `--programs-row-arrow-shadow` | dark drop shadow | Arrow elevation |

## States

- **Discovery in flight (no cache)** — renders nothing until done.
- **Cache hit on second mount** — renders synchronously from the cached result.
- **Fewer than 3 viable programs** — renders nothing.
- **Loaded** — section title + horizontal-scroll row of cards, plus desktop arrow buttons.

## Accessibility

- Section title is a real `<h2>`.
- The row is `role="list"` with each card cell as `role="listitem"`.
- Each card is an `<a href>` with a synthesized `aria-label` ("{Program name}: N companies in the directory attended this program").
- Logo tiles are `role="img"` with the alumnus name as `aria-label`.
- Arrow buttons are real `<button>` elements with `aria-label`.
- Hidden on touch devices in favor of native momentum scrolling.

## Out of scope

- **Curated program list** — v1 uses runtime discovery. Hardcoding ids was considered and deferred until the right canonical IDs are available (or the aggregate routine ships).
- **Program detail rendering** — the `/directory/programs/{slug}` page is a separate component / page.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon API** (`/hackathon/api/api.js`) — `api.resources.list`, `api.startups.list`
- **Resource data model** (`/hackathon/resource`)
- **Startup data model** (`/hackathon/startup`)
