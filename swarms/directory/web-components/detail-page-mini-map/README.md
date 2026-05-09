# detail-page-mini-map

Small map embedded on a startup detail page showing the company's HQ. One
pin, no clustering, no directions, no street view. Honors the
`lat_lng_precision` field on `/hackathon/startup` so we don't drop a
precise pin where we don't have precise data.

Built on **MapLibre GL JS** with the OpenFreeMap dark style — the same
library and style chosen by sibling Directory map components
(`full-map`, `mini-map-embed`). See
[`/hackathon/directory/map-goals-doc`](../map-goals-doc) for the binding
decision.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/directory/detail-page-mini-map.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<!-- Precise location (precision = null) -->
<detail-page-mini-map lat="40.7608" lng="-111.8910"></detail-page-mini-map>

<!-- City-jittered: faded pin + 600m radius + caption -->
<detail-page-mini-map
  lat="40.5247"
  lng="-111.8638"
  precision="city-jittered"
></detail-page-mini-map>

<!-- State fallback: no map, "Location not available" placeholder -->
<detail-page-mini-map
  lat="39.32"
  lng="-111.09"
  precision="state-fallback"
></detail-page-mini-map>

<!-- lat or lng missing — same as state-fallback -->
<detail-page-mini-map></detail-page-mini-map>
```

## Properties & Attributes

| Property    | Attribute   | Type                                                  | Default | Description |
|-------------|-------------|-------------------------------------------------------|---------|-------------|
| `lat`       | `lat`       | `number \| null`                                      | `null`  | Latitude in decimal degrees. |
| `lng`       | `lng`       | `number \| null`                                      | `null`  | Longitude in decimal degrees. |
| `precision` | `precision` | `null \| 'city-jittered' \| 'state-fallback'`         | `null`  | Mirrors `lat_lng_precision` from the `/hackathon/startup` data model. **`null` means precise** — there is no `'precise'` string. |

## Render rules

| `lat` / `lng` | `precision`        | Render |
|---------------|--------------------|--------|
| both finite   | `null`             | Map at zoom 13, brand-green pin centered on (lat, lng). |
| both finite   | `'city-jittered'`  | Map at zoom 11, faded pin centered on (lat, lng), 600m semi-transparent radius circle around it, **"Approximate location"** caption below the map. |
| both finite   | `'state-fallback'` | Map is **not initialized**. Shows a bordered placeholder: *"Location not available"*. |
| either missing | *(any)*           | Same as `state-fallback`. |

When inputs flip between "show map" and "hide map" states, the previous
MapLibre instance is destroyed and re-created. There is never more than
one map embedded on a detail page, so the cost is acceptable.

## Map chrome

- **Style:** `https://tiles.openfreemap.org/styles/dark` (OpenFreeMap, no
  API key required for v1). All three Directory map components agree on
  the same style.
- **Navigation control:** zoom-in / zoom-out buttons in the bottom-right
  corner (compass omitted). No directions, no street view, no scale bar.
- **Attribution:** MapLibre's compact attribution control is enabled
  (legal requirement when serving OSM-derived tiles).
- **Gestures:** pan and pinch-zoom enabled; rotation disabled
  (`dragRotate: false`, `pitchWithRotate: false`).

## Events

None. The component is presentational.

## Slots

None.

## CSS Custom Properties

| Property | Default | Description |
|----------|---------|-------------|
| `--detail-page-mini-map-height` | `220px` | Map (and fallback) height. |
| `--detail-page-mini-map-radius` | `12px` | Container corner radius. |
| `--detail-page-mini-map-border-color` | `var(--border, #374355)` | Container border color. |
| `--detail-page-mini-map-border` | `1px solid var(--detail-page-mini-map-border-color)` | Full border shorthand. |
| `--detail-page-mini-map-bg` | `var(--bg-elevated, #2f3d5a)` | Map container background (visible while tiles load). |
| `--detail-page-mini-map-pin-color` | `var(--brand-green, #11df81)` | Pin fill color (precise). |
| `--detail-page-mini-map-pin-color-imprecise` | `#A3F0AE` | Pin fill color (city-jittered). |
| `--detail-page-mini-map-pin-opacity-imprecise` | `0.75` | Pin opacity (city-jittered). |
| `--detail-page-mini-map-circle-fill` | `rgba(17, 223, 129, 0.18)` | 600m radius circle fill. |
| `--detail-page-mini-map-circle-stroke` | `rgba(17, 223, 129, 0.55)` | 600m radius circle stroke. |
| `--detail-page-mini-map-fallback-bg` | `var(--bg-elevated, #2f3d5a)` | "Location not available" placeholder background. |
| `--detail-page-mini-map-fallback-color` | `var(--text-muted, #a8b2d1)` | "Location not available" placeholder text color. |
| `--detail-page-mini-map-caption-color` | `var(--text-muted, #a8b2d1)` | "Approximate location" caption color. |
| `--detail-page-mini-map-caption-size` | `0.8125rem` | "Approximate location" caption font size. |

## States

- **Precise** — clean MapLibre canvas with a single brand-green pin.
- **Approximate** — same canvas with a desaturated pin, faded 600m
  radius circle, and an italic caption below: *"Approximate location"*.
- **Unavailable** — bordered placeholder card containing the italic
  text *"Location not available"*. The map library is not initialized,
  saving the bundle init cost.

## Accessibility

- The map container carries `aria-label="Company location map"`.
- The pin element carries `role="img"` with
  `aria-label="Company location"` (or `"Approximate company location"`
  for city-jittered).
- The fallback placeholder carries `role="status"`.
- Keyboard pan/zoom is provided by MapLibre's NavigationControl
  (focusable buttons in the bottom-right).

## Out of scope (v1)

- No directions / routing.
- No street view.
- No popup on pin tap (this map shows a single known location — the
  user is already on the detail page).
- No clustering (single pin only).

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon Theme** (`/hackathon/ui-shared/theme.js`) — provides
  `--bg`, `--bg-elevated`, `--border`, `--brand-green`, `--text-muted`.
- **MapLibre GL JS** (`maplibre-gl`, npm) — bundled inline. The library
  is not hosted as a `/hackathon/shared-js` lib because the bundle cost
  is paid only on Directory map surfaces; non-Directory pages don't
  load it.
- **Startup data model** ([`/hackathon/startup`](../../../data-models/startup))
  — the `lat`, `lng`, and `lat_lng_precision` fields this component
  consumes.
