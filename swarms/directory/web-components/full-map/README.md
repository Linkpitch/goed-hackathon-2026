# full-map

Full-bleed interactive Utah startup map for `/directory/map`. Renders all startups as sector-colored pins on a MapLibre GL JS dark basemap, with cluster badges at low zoom, lat_lng_precision-aware pin styling, presenter mode for investor events, and rich URL-state shareability.

This is the Directory's **spectacle surface** — Goal 1 in the map-goals contract. It's designed to look great projected on a screen across a room, and to round-trip every meaningful view through URL state so a presenter can paste a deep link or share a QR (see [`map-share-controls`](../map-share-controls)).

## Library choice

**MapLibre GL JS** with the **OpenFreeMap dark style** for v1. WebGL rendering keeps zoom/pan smooth at 60fps for the spectacle goal; built-in clustering handles density storytelling; first-class `getCenter` / `getZoom` / `getBounds` / `flyTo` round-trip URL state cleanly. The library is declared as `npm:maplibre-gl` in `dependencies.external` (informational — bun inlines it into this component's bundle and dedupes it in the `/hackathon/directory.js` swarm bundle).

## Installation

The component is auto-discovered and served at its swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/directory/full-map.js"></script>

<!-- Or load via the parent swarm bundle (recommended on Directory pages — dedupes MapLibre across the three map components) -->
<script type="module" src="/hackathon/directory.js"></script>
```

The parent-swarm bundle is the right choice for the `/directory/map` page, which composes all three map components.

## Usage

```html
<full-map
  center="40.392,-111.851"
  zoom="11"
  sector="b2b-software"
  focus-slug="altitude-ai"
></full-map>
```

```html
<!-- Presenter mode (investor event projection) -->
<full-map presenter></full-map>
```

Listen for view changes to keep URL state in sync:

```js
document.querySelector('full-map').addEventListener('view-change', (e) => {
  const { centerAttr, zoom, sector, focusSlug } = e.detail;
  const url = new URL(window.location.href);
  url.searchParams.set('center', centerAttr);
  url.searchParams.set('zoom', String(zoom.toFixed(2)));
  if (sector) url.searchParams.set('sector', sector); else url.searchParams.delete('sector');
  if (focusSlug) url.searchParams.set('focus', focusSlug); else url.searchParams.delete('focus');
  window.history.replaceState({}, '', url.toString());
});
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|----------|-----------|------|---------|-------------|
| `center` | `center` | `string \| null` | `null` | Camera center in `"lat,lng"` form (matches URL convention). When unset, defaults to the Utah-state view at `[39.5, -111.65]`. |
| `zoom` | `zoom` | `number \| null` | `null` | Initial zoom. When unset, defaults to `6.5` (Utah state-fit). |
| `sector` | `sector` | `StartupSector \| null` | `null` | When set, only fetches and renders startups in that sector. One of `b2b-software`, `bio-medtech`, `consumer`, `energy`, `fintech`, `marketplaces`, `security`. |
| `focusSlug` | `focus-slug` | `string \| null` | `null` | When set, opens that startup's popup on first map idle. Fires `full-map:focus-not-found` if the slug isn't in the loaded set. |
| `presenter` | `presenter` (reflected) | `boolean` | `false` | Hides MapLibre controls and the cluster-summary panel; runs a slow auto-pan loop through the six curated city centroids. Cancels on user interaction; restarts after 30s idle. |
| `tileStyleUrl` | `tile-style-url` | `string` | `https://tiles.openfreemap.org/styles/dark` | Override to point at a different MapLibre style URL (e.g. a paid tile provider). |

`center` accepts `"lat,lng"` on the wire (URL-friendly, what humans expect) and converts to MapLibre's `[lng, lat]` internally. `view-change` events report both forms.

## Events

| Event | Detail | When fired |
|-------|--------|------------|
| `view-change` | `{ center: [lng,lat], centerAttr: "lat,lng", zoom, bearing, pitch, bbox: [w,s,e,n], sector, focusSlug }` | Debounced 250ms after `moveend`. Use to update URL state. Bubbles, composed. |
| `full-map:loaded` | `{ startups: number }` | Fired once after the style loads and the initial pin set is rendered. |
| `full-map:error` | `{ message: string }` | Fired on data-load failure. The map remains visible (just empty). |
| `full-map:cluster-tap` | `{ lngLat: [lng,lat], count, cityHint: string\|null }` | Fired when a user taps a cluster badge. The component also opens its own summary panel; the event lets hosts add their own behavior. |
| `full-map:pin-tap` | `{ slug: string }` | Fired when a user taps an individual pin. The popup is opened automatically. |
| `full-map:focus-not-found` | `{ slug: string }` | Fired when `focus-slug` doesn't match any loaded startup (filtered out by `sector`, or unknown). The map renders normally. |

All events `bubble: true, composed: true` so they cross the shadow boundary.

## Slots

None. The component is fully data-driven.

## CSS Custom Properties

All visual properties are exposed as `--full-map-*` custom properties.

### Layout

| Property | Default | Description |
|---|---|---|
| `--full-map-height` | `100%` | Component height (set on `:host`) |
| `--full-map-min-height` | `480px` | Minimum height |
| `--full-map-bg` | `var(--bg, #0d192d)` | Background while tiles load |
| `--full-map-radius` | `0` | Corner radius (set on `:host`) |

### Pin colors (per sector)

These default to the same hex values as `hackathon-startup-card`'s monogram colors so a startup looks the same in the card, the popup, and the map.

| Property | Default | Sector |
|---|---|---|
| `--full-map-pin-b2b-software` | `#1c5fd9` | `b2b-software` |
| `--full-map-pin-bio-medtech`  | `#11A36A` | `bio-medtech` |
| `--full-map-pin-consumer`     | `#E5A11A` | `consumer` |
| `--full-map-pin-energy`       | `#E0581A` | `energy` |
| `--full-map-pin-fintech`      | `#0FB5B5` | `fintech` |
| `--full-map-pin-marketplaces` | `#8C5BD9` | `marketplaces` |
| `--full-map-pin-security`     | `#C0394A` | `security` |
| `--full-map-pin-default`      | `#a8b2d1` | unknown / missing sector |

### Pin appearance

| Property | Default | Description |
|---|---|---|
| `--full-map-pin-radius` | `7px` | Precise-pin radius |
| `--full-map-pin-jittered-radius` | `11px` | City-jittered pin radius (larger to signal lower precision) |
| `--full-map-pin-precise-opacity` | `1.0` | Precise-pin opacity |
| `--full-map-pin-jittered-opacity` | `0.55` | City-jittered pin opacity (don't lie about a pin's location) |
| `--full-map-pin-stroke-color` | `#ffffff` | Pin stroke color |
| `--full-map-pin-stroke-width` | `1.5px` | Pin stroke width |

### Cluster appearance

| Property | Default | Description |
|---|---|---|
| `--full-map-cluster-bg` | `var(--brand-green, #11df81)` | Cluster fill |
| `--full-map-cluster-color` | `var(--bg, #0d192d)` | Cluster count text |
| `--full-map-cluster-stroke` | `rgba(17, 223, 129, 0.35)` | Cluster halo |

### Popups & panel

| Property | Default | Description |
|---|---|---|
| `--full-map-popup-bg` | `var(--bg-elevated, #2f3d5a)` | Pin popup background |
| `--full-map-popup-radius` | `12px` | Pin popup radius |
| `--full-map-panel-bg` | `var(--bg-elevated, #2f3d5a)` | Cluster summary panel background |
| `--full-map-panel-color` | `var(--text, #ffffff)` | Panel text color |
| `--full-map-panel-muted` | `var(--text-muted, #a8b2d1)` | Panel secondary text |
| `--full-map-panel-radius` | `12px` | Panel radius |
| `--full-map-panel-padding` | `16px 20px` | Panel padding |
| `--full-map-panel-shadow` | `0 12px 30px rgba(0, 0, 0, 0.45)` | Panel elevation |
| `--full-map-error-color` | `#ffb4b4` | Error overlay color |

## States

- **Loading** — small "Loading map…" overlay, basemap visible underneath.
- **Error** — small error message overlay; map stays interactive (basemap is still useful).
- **Cluster tapped** — bottom-left summary panel renders with `{city, count, top 3 sectors, acquisitions}` derived **client-side** from cluster leaves (no second API call). Hidden in presenter mode.
- **Pin tapped** — MapLibre popup renders a `<hackathon-startup-card variant="compact">` plus a "View profile →" link to `/directory/companies/{slug}`.
- **Presenter mode** — chrome hidden, slow `flyTo` loop through the six curated city centroids (Salt Lake City, Lehi, Provo, Park City, Ogden, St. George). Cancels on user interaction, restarts after 30s idle.

## Pin precision rendering

The component honors the `lat_lng_precision` field strictly so the map never lies about where a startup is:

| Value | Rendering |
|---|---|
| `null` (precise — 146/220 rows) | Solid pin, full opacity, normal radius. |
| `'city-jittered'` (~64 rows) | Larger, dimmer pin (0.55 opacity, 11px radius). The pin is still in the right city but not at a real address. |
| `'state-fallback'` (~10 rows) | Visible only at zoom < 7 (state-level view). Hidden at city/cluster zoom — the company is not actually at the Utah centroid. |

## Accessibility

- The map container has `role="application"` and `aria-label="Map of Utah startups"`.
- A visually-hidden, keyboard-focusable list of all loaded startups (capped at 250) is rendered alongside the map. Tab into it to surface a real `<ul>` of `<a href="/directory/companies/{slug}">` links — every pin reachable by keyboard, every startup announceable by a screen reader. The list becomes visible (positioned absolutely top-left) when it gains focus.
- Pin and cluster click handlers also fire on touchscreen tap; cursor flips to `pointer` on hover for sighted users.
- Color is not the only signal — sector is also surfaced as text in the popup card and the cluster summary panel.

## Performance

- 220-row dataset is trivial. One `api.startups.list({ limit: 500 })` call on mount; no per-pin fetches.
- Cluster radius 50px, max-zoom 12 — clusters resolve to individual pins beyond zoom 12.
- `view-change` is debounced 250ms so URL state updates don't churn during pan.
- Popup renders a single `<hackathon-startup-card>` with already-loaded data — no fetch on tap.

## Bundle-size note

MapLibre GL JS is heavy (~200KB gzipped JS + ~5KB inlined CSS subset). It is intentionally **not** in `/hackathon/ui-shared/theme` — only pages that import this component (or its siblings `map-share-controls` and `mini-map-embed`) pay the cost. On the Directory homepage, prefer `/hackathon/directory.js` (the parent-swarm bundle) which dedupes MapLibre across all three map components.

## Out of scope

- "Near me" geolocation. Cut for v1 per `/hackathon/directory/map-goals-doc`.
- Filter UI (sector, stage, funding range). Filters live on `/directory/browse`; this map only *receives* filter state via the `sector` prop.
- Multi-pin compare / selection. Browse territory.
- URL pushState. The component **emits** `view-change`; the host pushes state.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon Theme** (`/hackathon/ui-shared/theme.js`) — for the design tokens that back the CSS custom property defaults
- **Hackathon API** (`/hackathon/api/api.js`) — `api.startups.list({ sector?, limit })`
- **Hackathon Startup Card** (`/hackathon/ui-shared/hackathon-startup-card.js`) — rendered inside pin popups
- **Startup data model** (`/hackathon/startup`)
- **MapLibre GL JS** (`npm:maplibre-gl`) — inlined by bun into the component bundle
