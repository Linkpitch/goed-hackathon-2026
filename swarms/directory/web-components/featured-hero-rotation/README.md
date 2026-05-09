# featured-hero-rotation

Full-bleed photo carousel for the Directory homepage hero. Rotates a curated or deterministically-fetched set of Utah startups, with auto-advance, pause-on-hover, dot indicators, and mobile swipe. Hides itself when fewer than 3 viable slides are available — the host page can drop it in unconditionally and it just disappears when the data is thin.

The hero is bespoke — it does **not** wrap `<hackathon-startup-card>`. Cards are designed for grid/row contexts; the hero is a different beast (taller, photo-led, single-startup-at-a-time).

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/directory/featured-hero-rotation.js"></script>

<!-- Or via the swarm bundle -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<featured-hero-rotation></featured-hero-rotation>

<script type="module">
  // Optional curated rotation (slugs):
  document.querySelector('featured-hero-rotation').featuredIds = [
    'altitude-ai',
    'alcomy',
    'kickstart',
  ];
</script>
```

Or with explicit interval:

```html
<featured-hero-rotation interval="7000"></featured-hero-rotation>
```

## Source of slides

- **`featuredIds` non-empty** — each id is treated as a startup **slug** and fetched via `api.startups.get({ slug })`. Startups missing `photo_gallery[0]` are filtered out. Individual 404s are `console.warn`'d and skipped — the rest still render. If everything fails, the hero hides itself.
- **`featuredIds` empty (default)** — falls back to a deterministic query: `list-startups` with `has_photo: true`, `claimed_only: true`, `company_status: ['active','acquired']`, `sort: 'funding_total_desc'`, `limit: 12`.

## Render gate

When the loaded slide count is below 3, the component renders nothing. This is deliberate — a hero with one or two slides reads as a sad shelf, and the magazine layout is better off without the section than with a shrunk version of it.

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `featuredIds` | `featured-ids` | `string[]` | `[]` | Curated startup **slugs** (URL-keyed). Set via JS. When non-empty, drives the rotation directly. |
| `interval` | `interval` | `number` | `5000` | Auto-rotate interval in ms. Minimum 1500ms. |

## Events

| Event | Detail | When fired |
|---|---|---|
| `hero-slide-change` | `{ slug: string, index: number }` | Every time the active slide changes (auto-advance, dot click, swipe). Bubbles, composed. |

The hero **navigates directly** to `/directory/companies/{slug}` on slide click or keyboard activation. It does not emit `startup-select` — that contract is for `<hackathon-startup-card>`.

## Slots

None.

## CSS Custom Properties

| Property | Default | Description |
|---|---|---|
| `--featured-hero-rotation-min-height` | `clamp(420px, 70vh, 720px)` | Hero min-height |
| `--featured-hero-rotation-bg` | `var(--bg, #0d192d)` | Background while photo loads |
| `--featured-hero-rotation-text` | `var(--text, #ffffff)` | Foreground text color |
| `--featured-hero-rotation-text-muted` | `var(--text-muted, #a8b2d1)` | City line color |
| `--featured-hero-rotation-brand` | `var(--brand-green, #11df81)` | Focus ring + active dot color |
| `--featured-hero-rotation-radius` | `12px` | Hero corner radius |
| `--featured-hero-rotation-overlay` | dark gradient | Photo legibility overlay |
| `--featured-hero-rotation-name-size` | `clamp(2rem, 5vw, 3.5rem)` | Headline font-size |
| `--featured-hero-rotation-desc-size` | `clamp(1rem, 1.6vw, 1.2rem)` | Description font-size |
| `--featured-hero-rotation-chip-bg` | `rgba(13, 25, 45, 0.65)` | Sector / stage chip background |
| `--featured-hero-rotation-chip-border` | `1px solid var(--brand-green-dark)` | Sector chip border |
| `--featured-hero-rotation-chip-color` | `var(--brand-green, #11df81)` | Sector chip text |
| `--featured-hero-rotation-chip-radius` | `9999px` | Chip pill radius |
| `--featured-hero-rotation-chip-padding` | `4px 12px` | Chip padding |
| `--featured-hero-rotation-stage-chip-color` | `var(--text-muted)` | Stage chip text |
| `--featured-hero-rotation-stage-chip-border` | `1px solid var(--border)` | Stage chip border |
| `--featured-hero-rotation-dot-size` | `10px` | Dot indicator diameter |
| `--featured-hero-rotation-dot-bg` | `rgba(255, 255, 255, 0.35)` | Inactive dot color |
| `--featured-hero-rotation-dot-active-bg` | `var(--brand-green, #11df81)` | Active dot color |

## States

- **Loading** — renders nothing (the hero is decorative; the host page should not pop on load).
- **Fewer than 3 slides** — renders nothing.
- **3+ slides** — full carousel with auto-rotation and dots.
- **Hover / focus-within** — auto-rotation pauses.
- **Document hidden** — auto-rotation pauses (resumes on visibility).
- **`prefers-reduced-motion: reduce`** — auto-rotation is disabled entirely; user navigates by dot click or swipe.

## Accessibility

- Wrapped in `role="region"` `aria-roledescription="carousel"` with an `aria-label`.
- Polite live region announces the current slide ("Slide 2 of 7: Altitude AI").
- Dot buttons are real `<button role="tab">`, with `aria-current="true"` on the active dot and per-dot `aria-label`.
- Each slide is a real `<a href>` link, so right-click / open-in-new-tab works. Inactive slides have `tabindex="-1"` and are excluded from the tab order.
- Slide `aria-label` synthesizes a screen-reader summary: name + sector + stage + city.
- Auto-rotation is gated on `prefers-reduced-motion: reduce`.

## Out of scope

- No video.
- No CMS/editorial-overlay copy beyond what's on each startup record.
- No inline edit / claim affordances.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon API** (`/hackathon/api/api.js`) — `api.startups.get` and `api.startups.list`
- **Startup data model** (`/hackathon/startup`)
