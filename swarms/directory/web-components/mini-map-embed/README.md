# mini-map-embed

A small Utah outline with six city-cluster badges, sized for the Directory magazine homepage. Counts come from `api.startups.stats().perCluster` (or a host-provided `stats` prop). No pan/zoom, no individual pins — this is a thumbnail. Each cluster wraps a real `<a href="/directory/cities/{slug}">` so middle-click and cmd-click open in a new tab natively. A bottom-right "Open full map →" anchor links to `/directory/map`.

## Library choice

**MapLibre GL JS** with the **OpenFreeMap dark style** — same as `full-map`. The component creates a non-interactive map (every handler explicitly disabled) and fits to a Utah bbox. A thin tinted Utah polygon overlay is drawn on top of the basemap to reinforce the "Utah ecosystem" story. MapLibre is declared as `npm:maplibre-gl` in `dependencies.external` and inlined into this bundle by bun. The parent `/hackathon/directory.js` swarm bundle dedupes MapLibre across all three map components.

## Installation

```html
<!-- Individual -->
<script type="module" src="/hackathon/directory/mini-map-embed.js"></script>

<!-- Or via the parent swarm bundle (recommended on the Directory homepage) -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<!-- Self-fetching -->
<mini-map-embed height="380"></mini-map-embed>

<!-- Pre-fetched stats (avoids a duplicate API call when the page also
     calls api.startups.stats() for the by-the-numbers chyron) -->
<mini-map-embed></mini-map-embed>
<script>
  api.startups.stats().then((stats) => {
    document.querySelector('mini-map-embed').stats = stats;
    document.querySelector('by-the-numbers-strip').stats = stats;
  });
</script>
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|----------|-----------|------|---------|-------------|
| `height` | `height` | `string \| number` | `"400"` | Component height. Numbers and bare-numeric strings are treated as pixels; CSS lengths (`"60vh"`, `"24rem"`) pass through. |
| `tileStyleUrl` | `tile-style-url` | `string` | `https://tiles.openfreemap.org/styles/dark` | Override to point at a different MapLibre style URL. |
| `stats` | *(property only)* | `StartupStatsOutput \| null` | `null` | Optional host-supplied stats. When set, the component renders cluster counts from `stats.perCluster` and skips its own `api.startups.stats()` call. When unset, the component self-fetches on mount. |

`stats` is property-only because it's a complex object — set it via JS, not via an attribute.

## Events

| Event | Detail | When fired |
|-------|--------|------------|
| `mini-map-embed:loaded` | `{ stats: StartupStatsOutput }` | After a successful self-fetch. Not fired when `stats` is supplied by the host. |
| `mini-map-embed:error` | `{ message: string }` | After a failed self-fetch. The map still renders (without counts). |
| `mini-map-embed:cluster-click` | `{ citySlug: string, count: number }` | When a cluster is clicked (left-click, no modifier). **Cancelable** — call `e.preventDefault()` to suppress the default navigation. Modifier-clicks (cmd/ctrl/shift/middle) bypass this event entirely and use native anchor behavior. |
| `mini-map-embed:fallback` | `{ reason: string }` | Fired once when the component switches to the WebGL-free static fallback. `reason` is one of `webgl-unavailable` (pre-flight WebGL probe failed), `init-error` (MapLibre constructor threw), or `webgl-runtime-error` (MapLibre emitted a WebGL error after init). Informational — the component continues to function. |

All events bubble and are composed.

## Slots

None. The cluster set is fixed (the six curated Utah cities) and the bottom-right link is built in.

## CSS Custom Properties

All theming via `--mini-map-embed-*` custom properties.

### Layout

| Property | Default | Description |
|---|---|---|
| `--mini-map-embed-height` | `400px` | Component height (also set via the `height` attribute) |
| `--mini-map-embed-radius` | `12px` | Container corner radius |
| `--mini-map-embed-bg` | `var(--bg, #0d192d)` | Background while tiles load |

### Utah outline overlay

| Property | Default | Description |
|---|---|---|
| `--mini-map-embed-utah-fill` | `rgba(4, 129, 62, 0.18)` | Utah polygon fill (semi-transparent brand-green-dark) |
| `--mini-map-embed-utah-stroke` | `rgba(17, 223, 129, 0.4)` | Utah polygon stroke |
| `--mini-map-embed-utah-stroke-width` | `1.5` | Stroke width |

### Cluster badges

| Property | Default | Description |
|---|---|---|
| `--mini-map-embed-cluster-bg` | `var(--brand-green, #11df81)` | Badge background |
| `--mini-map-embed-cluster-color` | `var(--bg, #0d192d)` | Badge text color |
| `--mini-map-embed-cluster-border` | `2px solid var(--brand-green-dark, #04813e)` | Badge border |
| `--mini-map-embed-cluster-radius` | `9999px` | Badge radius (pill) |
| `--mini-map-embed-cluster-padding` | `6px 12px` | Badge padding |
| `--mini-map-embed-cluster-min-size` | `40px` | Minimum badge dimensions |
| `--mini-map-embed-cluster-shadow` | `0 4px 12px rgba(0, 0, 0, 0.45)` | Badge elevation |
| `--mini-map-embed-cluster-hover-bg` | `var(--brand-green-light, #A3F0AE)` | Badge bg on hover |
| `--mini-map-embed-cluster-hover-scale` | `1.06` | Hover scale multiplier |

Cluster badges scale up when their count is large (≥30 → 1.10×, ≥80 → 1.25×) on top of the hover multiplier, so dense clusters draw the eye even at thumbnail size.

### Full-map link

| Property | Default | Description |
|---|---|---|
| `--mini-map-embed-full-link-color` | `var(--brand-green, #11df81)` | Link text |
| `--mini-map-embed-full-link-bg` | `rgba(13, 25, 45, 0.85)` | Link background |
| `--mini-map-embed-full-link-padding` | `8px 14px` | Link padding |
| `--mini-map-embed-full-link-radius` | `9999px` | Link radius (pill) |

## States

- **Loading** — Utah outline visible, six greyed-but-positioned cluster anchors with no count yet (anchors still navigable; counts populate on stats arrival).
- **Loaded** — six green pill badges with `{count}` and city label, each a real anchor to `/directory/cities/{slug}`.
- **Error** — Utah outline visible, small "Stats unavailable" message overlaid; cluster anchors render without counts. Page does not break.
- **Per-cluster zero** — when `perCluster[slug].companies === 0`, the badge still renders with `0`. (Honest signal for the empty cluster.)
- **WebGL unavailable** — if the browser cannot create a WebGL context (sandboxed renderer, hardware acceleration disabled, restrictive headless browser, etc.) the component falls back to a static SVG Utah outline with the same six anchor-wrapped cluster badges, positioned by linear interpolation of city lng/lat into the bbox. No tiles, no MapLibre. The `mini-map-embed:fallback` event fires once with the reason. All anchors remain navigable; counts still populate from stats.

## City list

The six clusters are hard-coded and match the curated allowlist used by `list-startup-stats`:

| slug | label | lng | lat |
|---|---|---:|---:|
| `salt-lake-city` | SLC | -111.890 | 40.760 |
| `lehi` | Lehi | -111.851 | 40.392 |
| `provo` | Provo | -111.659 | 40.234 |
| `park-city` | Park City | -111.498 | 40.646 |
| `ogden` | Ogden | -111.973 | 41.223 |
| `st-george` | St. George | -113.575 | 37.095 |

## Accessibility

- The map container is `role="img"` with an `aria-label="Map of Utah showing startup clusters by city"` — screen readers announce it as a graphic, not as an application (it's not interactive in the pan/zoom sense).
- Each cluster badge is a real `<a href>`, so it's tab-focusable, keyboard-activatable (Enter/Space), and announceable. `aria-label` on each badge is `"{City}: {N} startups — open city page"`.
- Hover/focus is a visible color + scale change.
- Keyboard navigation is handled by the browser (real anchors). No custom key handling needed at this scale.
- The "Open full map →" link is a real anchor with `aria-label="Open the full interactive map"`.

Note: the off-screen pin list / verbose keyboard fallback used by `full-map` is intentionally NOT replicated here — `mini-map-embed` is a thumbnail with six anchor-wrapped clusters, all of which are already in the natural tab order.

## Performance

- One `api.startups.stats()` call on mount (or zero, if `stats` is host-supplied).
- Six MapLibre `Marker` instances. Negligible.
- The map is non-interactive — no event handlers on the canvas, no input cost during scroll.

## Out of scope

- Pan / zoom. This is a thumbnail.
- Individual startup pins. Use `full-map` for that.
- Sector breakdowns per cluster. Cluster badge shows count only; users follow the link to the city page for detail.
- Live updates / polling. Mount-time fetch is enough.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon Theme** (`/hackathon/ui-shared/theme.js`) — for the design tokens behind the CSS custom property defaults
- **Hackathon API** (`/hackathon/api/api.js`) — `api.startups.stats()`
- **MapLibre GL JS** (`npm:maplibre-gl`) — inlined by bun
