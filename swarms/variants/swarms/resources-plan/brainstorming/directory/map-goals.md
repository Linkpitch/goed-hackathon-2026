# The map — what it's for

The map is one page within the Directory publication, plus a small
embed on the magazine homepage. Before designing it, naming what it
*owns* — and what it doesn't.

## The four goals the map owns

In priority order. Goal 1 is what survives if everything else gets
cut.

### 1. Spectacle

Be looked at. Communicate *scale and vibrance* in two seconds, by
someone glancing at it from across a room.

This is the "project this on a screen at an investor event" use
case from the brief, made literal. The map exists in this mode to
*land an impression*, not to be operated.

Design implications:
- Full-bleed, edge-to-edge.
- Dark mode by default.
- Pins glow / pulse subtly.
- Cluster badges are large and legible at distance.
- A presenter mode that strips chrome entirely.
- No fine-grained UI controls competing for attention.

### 2. Density storytelling

Make geographic clustering *legible*. Utah has multiple distinct
ecosystems — SLC, Lehi (Silicon Slopes), Provo, Park City, Ogden,
St. George — and the map is the only surface in the whole platform
that proves the ecosystem is multi-nodal.

A list with a `city` column doesn't tell this story. A pin map does.

Design implications:
- City-cluster badges with counts at low zoom.
- Pins colored by sector — the cheapest way to inject information
  density into a map view.
- Contrast between dense (Wasatch Front) and sparse (rural Utah)
  regions is *intentional* — it's part of the story, not a problem
  to flatten.
- "By the numbers" overlay per cluster on hover or tap (e.g., Lehi:
  "147 companies · mostly B2B-software and fintech · 4 acquisitions").

### 3. Spatial discovery

Let users explore by region. Click a cluster, see who's there. Pan
to St. George, see what's there. Click a pin, see the company.

This is the *functional* goal — the map as a tool, not just a
visual. It serves the founder in Weber County, the journalist
researching Park City, the econ-dev officer for Washington County.

Design implications:
- Standard pan/zoom (touch-friendly on mobile).
- Tappable pins → company card popup → link to detail page.
- Tappable clusters → zoom to cluster + city-page-style summary.
- "Open in Browse →" affordance that takes the current visible set
  into the filterable grid.

Explicitly **cut for v1:** "near me" geolocation. Most users aren't
physically near a Utah company. The use case is narrower than it
looks; pan/zoom solves it without a special affordance.

### 4. Shareability

Every meaningful view of the map is a URL someone can paste into a
deck, send in a text, or QR-code onto a slide.

This is the goal that makes the map a real artifact, not just a
page on a website. A presenter at an event wants to share *exactly*
what was on the screen — "fintech companies in Lehi, zoomed in" —
as one URL. The investor scans the QR code, opens the link on their
phone, and sees the same view.

Design implications:
- URL state is rich: `?center=...&zoom=...&sector=...&focus=...&mode=presenter`.
- Every meaningful interaction updates the URL (debounced for
  pan/zoom).
- A visible "Share this view" affordance that copies the URL.
- Inbound URL state restores the map exactly — same center, same
  zoom, same filters, same focused pin, same mode.
- A QR-code generator for any view (even just a "Share → QR" button)
  bridges the screen-to-phone gap at events.

This goal is load-bearing for the investor-event use case in a way
that's easy to miss. The presenter doesn't just want spectacle on
their screen — they want their audience to *take it with them.*

## What the map deliberately does *not* do

These each have plausible arguments. Each gets cut.

- **It is not the homepage.** The homepage is the magazine. The map
  is one page in the publication. Pampam owns map-first; the
  magazine is what differentiates this product.
- **It is not the primary discovery tool.** `/directory/browse` is.
  The map augments discovery; it doesn't drive it. A founder
  searching for "seed fintech" goes to browse, filters, optionally
  toggles to map. The map on its own is for *looking* and *spatial
  exploration.*
- **It is not a filter UI.** Filters live in browse. The map can
  *receive* filter state via URL params and render the filtered
  set, but it doesn't *expose* a filter sidebar. Trying to make the
  map both a hero visual and a filter dashboard is what makes most
  directory maps feel busy.
- **It is not a comparison surface.** Multi-pin selection,
  side-by-side compare, etc. — that's browse territory.
- **It does not show "near me."** Cut. Use pan/zoom.
- **It does not own the company detail embed.** Detail pages have
  their own small embedded map for "where exactly is this company"
  — same component, different goal, different page. Don't conflate.

## The test for whether a feature belongs on the map

Does it serve **spectacle**, **density storytelling**, **spatial
discovery**, or **shareability**?

- If yes → on the map.
- If it serves filtering, comparison, or list ergonomics → on
  browse, even if it would technically work on a map.

Worked examples:

| Feature | Goal served? | Belongs on map? |
|---|---|---|
| Pins colored by sector | Density storytelling | ✅ Yes |
| City cluster badges with counts | Density storytelling | ✅ Yes |
| Zoom-to-cluster on tap | Spatial discovery | ✅ Yes |
| Presenter mode (full-screen, no chrome) | Spectacle | ✅ Yes |
| "Share this view" button + URL state | Shareability | ✅ Yes |
| QR-code generator for current URL | Shareability | ✅ Yes |
| "Show acquired companies" toggle | Density storytelling (ecosystem-outcomes overlay) | ⚠️ Allow |
| Sector filter checkboxes | Filtering | ❌ Browse |
| Funding-range slider | Filtering | ❌ Browse |
| Multi-pin selection / compare drawer | Comparison | ❌ Browse |
| "Near me" geolocation | Spatial discovery (narrow case) | ❌ Cut for v1 |

The "Show acquired" toggle is the one contested call. It's
technically a filter, but its purpose is *ecosystem storytelling*
("Utah produces real exits — look at where they happened
geographically"), which is the map's job. Allow it as a single
named overlay, not as a precedent for adding more.

## What "the map page" looks like at a glance

A first sketch — to be expanded in a later pass.

- Default state: full-bleed dark map, all-pins-on, sector colors,
  city cluster badges visible at low zoom, the four-goal section
  framing the chrome.
- Pan/zoom freely. URL updates with current view (debounced).
- Tap a cluster → zoom in + small summary panel ("Lehi: 147
  companies, mostly B2B-software, 4 acquisitions").
- Tap a pin → company popup card → link to detail page.
- "Share this view" button (top-right or bottom-right) copies URL
  + offers QR.
- "Open in Browse →" link takes current visible set to
  `/directory/browse` with a bbox or city filter pre-applied.
- Presenter mode toggle (or `?mode=presenter` in URL) hides chrome
  entirely and starts a slow auto-pan/auto-rotate through clusters.

## Failure modes to watch

- **Pins all look the same.** Pampam's failure. Sector color is the
  minimum mitigation; pin size by funding or employees is a
  plausible v2 enhancement.
- **Thin-data pins are sad up close.** Most companies have logo +
  name only. The pin popup card needs to look good with minimal
  data, not require a photo to feel real.
- **Cluster badges hide the long tail.** At low zoom, only clusters
  show. Rural companies disappear into the "rest of Utah" sparse
  region. Acceptable trade-off for spectacle, but worth a
  per-region count badge for southern Utah, central Utah, etc., so
  no one is invisible.
- **URL state gets unwieldy.** Need a sensible default — bare
  `/directory/map` with no params shows the full state-of-Utah
  view, all pins, no filters, no focus. URL params *augment* that
  default, never replace it implicitly.
- **Presenter mode is a footnote no one finds.** If presenter mode
  is buried in a settings menu, the event use case fails. It needs
  to be either (a) a single visible button on the map page, or (b)
  a `?mode=presenter` URL the deck-builder learns once and reuses.
  Probably both.
</content>
