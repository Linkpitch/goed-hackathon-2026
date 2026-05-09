# Map Goals

The map is one page within the Directory publication (`/directory/map`), plus a small embed on the magazine homepage and a tiny embed on each company detail page. Three components ship from this swarm — `full-map`, `mini-map-embed`, and `detail-page-mini-map` — and they share a single library, a single sector-color palette, and a single set of design rules.

This concept names what the map *owns* and what it doesn't. It also locks in the two things that must be the same across all three components: the map library and the sector colors.

## The four goals (in priority order)

In priority order. **Goal 1 is what survives if everything else gets cut.**

### 1. Spectacle

Be looked at. Communicate *scale and vibrance* in two seconds, by someone glancing at it from across a room.

This is the "project this on a screen at an investor event" use case from the brief, made literal. The map exists in this mode to *land an impression*, not to be operated.

Design implications:

- Full-bleed, edge-to-edge.
- Dark mode by default.
- Pins glow / pulse subtly.
- Cluster badges are large and legible at distance.
- A presenter mode that strips chrome entirely.
- No fine-grained UI controls competing for attention.

### 2. Density storytelling

Make geographic clustering *legible*. Utah has multiple distinct ecosystems — SLC, Lehi (Silicon Slopes), Provo, Park City, Ogden, St. George — and the map is the only surface in the whole platform that proves the ecosystem is multi-nodal.

A list with a `city` column doesn't tell this story. A pin map does.

Design implications:

- City-cluster badges with counts at low zoom.
- Pins colored by sector — the cheapest way to inject information density into a map view.
- Contrast between dense (Wasatch Front) and sparse (rural Utah) regions is *intentional* — it's part of the story, not a problem to flatten.
- "By the numbers" overlay per cluster on hover or tap (e.g., Lehi: "147 companies · mostly B2B-software and fintech · 4 acquisitions").

### 3. Spatial discovery

Let users explore by region. Click a cluster, see who's there. Pan to St. George, see what's there. Click a pin, see the company.

This is the *functional* goal — the map as a tool, not just a visual. It serves the founder in Weber County, the journalist researching Park City, the econ-dev officer for Washington County.

Design implications:

- Standard pan/zoom (touch-friendly on mobile).
- Tappable pins → company card popup → link to detail page.
- Tappable clusters → zoom to cluster + city-page-style summary.
- "Open in Browse →" affordance that takes the current visible set into the filterable grid.

Explicitly **cut for v1:** "near me" geolocation. Most users aren't physically near a Utah company. The use case is narrower than it looks; pan/zoom solves it without a special affordance.

### 4. Shareability

Every meaningful view of the map is a URL someone can paste into a deck, send in a text, or QR-code onto a slide.

This is the goal that makes the map a real artifact, not just a page on a website. A presenter at an event wants to share *exactly* what was on the screen — "fintech companies in Lehi, zoomed in" — as one URL. The investor scans the QR code, opens the link on their phone, and sees the same view.

Design implications:

- URL state is rich: `?center=...&zoom=...&sector=...&focus=...&mode=presenter`.
- Every meaningful interaction updates the URL (debounced for pan/zoom).
- A visible "Share this view" affordance that copies the URL.
- Inbound URL state restores the map exactly — same center, same zoom, same filters, same focused pin, same mode.
- A QR-code generator for any view (even just a "Share → QR" button) bridges the screen-to-phone gap at events.

This goal is load-bearing for the investor-event use case in a way that's easy to miss. The presenter doesn't just want spectacle on their screen — they want their audience to *take it with them.*

## What the map deliberately does NOT do

These each have plausible arguments. Each gets cut.

- **It is not the homepage.** The homepage is the magazine. The map is one page in the publication. Pampam owns map-first; the magazine is what differentiates this product.
- **It is not the primary discovery tool.** `/directory/browse` is. The map augments discovery; it doesn't drive it. A founder searching for "seed fintech" goes to browse, filters, optionally toggles to map. The map on its own is for *looking* and *spatial exploration.*
- **It is not a filter UI.** Filters live in browse. The map can *receive* filter state via URL params and render the filtered set, but it doesn't *expose* a filter sidebar. Trying to make the map both a hero visual and a filter dashboard is what makes most directory maps feel busy.
- **It is not a comparison surface.** Multi-pin selection, side-by-side compare, etc. — that's browse territory.
- **It does not show "near me."** Cut. Use pan/zoom.
- **It does not own the company detail embed.** Detail pages have their own small embedded map (`detail-page-mini-map`) for "where exactly is this company" — same library, different goal, different page. Don't conflate.

## The feature-belongs-on-map test

Does it serve **spectacle**, **density storytelling**, **spatial discovery**, or **shareability**?

- If yes → on the map.
- If it serves filtering, comparison, or list ergonomics → on browse, even if it would technically work on a map.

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

The "Show acquired" toggle is the one contested call. It's technically a filter, but its purpose is *ecosystem storytelling* ("Utah produces real exits — look at where they happened geographically"), which is the map's job. Allow it as a single named overlay, not as a precedent for adding more.

## Failure modes to watch

- **Pins all look the same.** Pampam's failure. Sector color is the minimum mitigation; pin size by funding or employees is a plausible v2 enhancement.
- **Thin-data pins are sad up close.** Most companies have logo + name only. The pin popup card needs to look good with minimal data, not require a photo to feel real.
- **Cluster badges hide the long tail.** At low zoom, only clusters show. Rural companies disappear into the "rest of Utah" sparse region. Acceptable trade-off for spectacle, but worth a per-region count badge for southern Utah, central Utah, etc., so no one is invisible.
- **URL state gets unwieldy.** Need a sensible default — bare `/directory/map` with no params shows the full state-of-Utah view, all pins, no filters, no focus. URL params *augment* that default, never replace it implicitly.
- **Presenter mode is a footnote no one finds.** If presenter mode is buried in a settings menu, the event use case fails. It needs to be either (a) a single visible button on the map page, or (b) a `?mode=presenter` URL the deck-builder learns once and reuses. Probably both.
- **Imprecise pins lying at high zoom.** The startup data model has a `lat_lng_precision` field flagging city-jittered or state-fallback coordinates. At high zoom, an imprecise pin sitting on a specific block looks like a precise claim. The map must visually distinguish imprecise pins (e.g. dashed outline, semi-transparent fill, or a "~" indicator on the popup card) so the map doesn't lie at zoom.

## Sector-color stable mapping

The seven sector enum values get **stable hex assignments**. All three map components — `full-map`, `mini-map-embed`, `detail-page-mini-map` — use this exact palette. Pin color is part of the visual contract: a pin's color means the same thing on the homepage mini-map, the full map, and any detail page embed.

| Sector | Hex | Color |
|--------|------|-------|
| `b2b-software` | `#3b82f6` | blue |
| `bio-medtech` | `#10b981` | green |
| `consumer` | `#ec4899` | pink |
| `energy` | `#f59e0b` | amber |
| `fintech` | `#8b5cf6` | violet |
| `marketplaces` | `#14b8a6` | teal |
| `security` | `#ef4444` | red |

These are the source of truth. Future design refinement happens in this concept, not in component code. Adding or removing a sector means updating this mapping first, then propagating to all three map components.

The palette is chosen for **distinguishability against a dark-mode basemap**. Each color is high-saturation enough to read at projection distance and visually separable from its neighbors in the legend. Don't darken or desaturate at the component level — if a pin needs to look subdued, that's a per-component opacity tweak, not a palette change.

## Map library decision (BINDING)

All three map components — `full-map`, `mini-map-embed`, `detail-page-mini-map` — **MUST** use the same map library. A mixed-library deployment fragments the visual language, doubles the bundle weight, and breaks the "pin color means the same thing everywhere" contract.

**Decision: MapLibre GL JS.**

Why MapLibre over Leaflet:

- **Vector tiles** for crisp rendering at any zoom — load-bearing for the projection use case (Leaflet is raster-tile-only by default; vector tiles need plugins that approximate MapLibre's native support).
- **GPU-accelerated rendering** keeps the full-map page smooth with all pins drawn at once.
- **Built-in clustering** via the `cluster` feature on GeoJSON sources — directly serves city-cluster badges without bolt-on plugins.
- **No API key required** for default OSM-style raster fallback or for self-hosted vector tiles. No per-load cost, no rate-limit anxiety at an event.
- **Open-source fork of Mapbox GL JS** with active maintenance and a growing ecosystem.
- **Styling polish** at presenter-mode quality — dark-mode basemap styling that holds up at 2K+ resolution.

Leaflet was the runner-up. It's simpler and lighter, but raster-only rendering and the lack of native vector-tile styling rule it out for a publication that wants to look good on a 2K projector.

### Wiring

Each map component declares MapLibre as a per-component external dependency in its `component.yaml`:

```yaml
# component.yaml in full-map, mini-map-embed, detail-page-mini-map
dependencies:
  external:
    - npm:maplibre-gl
```

bun inlines externals at build time — each map component's bundle has its own copy of MapLibre. This is the deliberate trade-off:

- **Pages that don't use map components don't pay the cost.** A user on `/directory/sectors/fintech` (no map) doesn't load MapLibre. A user on `/directory` (map embed) does. A user on `/directory/map` (full map) does. The cost lands where the use is.
- **Each map-using page loads exactly one map component.** The mini-map-embed and full-map don't appear on the same page. The detail-page-mini-map appears only on detail pages. There is no "two map bundles on one page" failure mode.
- **No global registry of map state to break.** Unlike Lit (which needs a single shared copy because of its global element registry), MapLibre is fine with multiple instances — it's a per-instance map renderer.

Do **NOT**:

- Add MapLibre to `/alera/shared-js`. The shared-js pattern is for libraries with global registries (Lit, js-yaml). MapLibre doesn't have one and doesn't need shared identity.
- Add MapLibre to `/hackathon/ui-shared/theme`. The theme lib is for tokens and shared identity components, not heavy externals. The map components are not theme primitives — they're scoped to the Directory.
- Pull MapLibre via CDN. External dependencies declared in `component.yaml` are inlined by bun at build time; this gives offline-friendly bundles, deterministic builds, and no runtime CDN dependency at projection events.
