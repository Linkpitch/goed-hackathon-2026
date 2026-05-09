# funding-bubble-chart

D3 force-simulation bubble chart of the startup directory. Each circle is one
startup, **sized by `funding_total_usd`** (area-proportional via a sqrt scale
on radius — so a $200M company is a much larger bubble than a $200K company,
but not 1000× larger) and **colored by `sector`** using a brand-derived hue
per value of the seven-value sector enum.

Hover (or focus) reveals a tooltip with the company name and a humanized
"raised" amount. Clicking a bubble emits a `bubble-click` event with the
startup's id — host pages decide what to do with it.

When `startups` is empty, or every startup's `funding_total_usd` is null,
the chart renders an inline "No funded startups in this filter." message
in place of the empty layout.

This component is **variant-private** to
`/hackathon/variants/directory-funding-bubbles` and must not be imported by
any other variant.

## Installation

The component is auto-discovered and served at its swarm URI:

```html
<!-- Load individually -->
<script type="module" src="/hackathon/variants/directory-funding-bubbles/funding-bubble-chart.js"></script>

<!-- Or via the variant's parent swarm bundle (also includes the page) -->
<script type="module" src="/hackathon/variants/directory-funding-bubbles.js"></script>
```

The host page must also load the Hackathon theme so the
`--brand-green`/`--text`/etc. CSS custom properties resolve:

```html
<script type="module">
  import { applyTheme } from '/hackathon/ui-shared/theme.js';
  applyTheme();
</script>
```

The chart fills the container it's placed in. Give it an explicit height (or
a flex/grid cell with one) — `min-height: 280px` is the default fallback.

## Usage

```html
<funding-bubble-chart
  id="chart"
  min-radius="6"
  max-radius="80"
></funding-bubble-chart>

<script type="module">
  import api from '/hackathon/api/api.js';

  const chart = document.getElementById('chart');
  const { startups } = await api.startups.list({ limit: 500, has_funding: true });
  chart.startups = startups;

  chart.addEventListener('bubble-click', (e) => {
    const id = e.detail.startup_id;
    window.open(`/hackathon/startup/${id}`, '_blank', 'noopener');
  });
</script>
```

## Properties & Attributes

| Property    | Attribute    | Type                   | Default | Description                                                                                                                  |
|-------------|--------------|------------------------|---------|------------------------------------------------------------------------------------------------------------------------------|
| `startups`  | *(property)* | `Startup[]`            | `[]`    | Array of startup records (the shape returned by `api.startups.list().startups`). Set as a **property**, not an attribute.    |
| `minRadius` | `min-radius` | `number`               | `4`     | Smallest bubble radius in pixels. Unfunded entries clamp to this value if they're rendered.                                  |
| `maxRadius` | `max-radius` | `number`               | `60`    | Largest bubble radius in pixels — applied to the highest-funded startup in the dataset; everyone else interpolates downward. |

`startups` is consumed in a permissive way: only `id`, `name`, `sector`, and
`funding_total_usd` are read. Extra fields on the input are ignored, so you
can pass full Startup records straight through without filtering.

## Events

| Event          | Detail                  | Description                                                |
|----------------|-------------------------|------------------------------------------------------------|
| `bubble-click` | `{ startup_id: string }` | Fired on click (or `Enter`/`Space` while focused) of any bubble. Bubbles + composed so it crosses shadow boundaries. |

## Slots

This component renders no slots. Its area is fully owned by the chart canvas
(an inline SVG) and the floating tooltip overlay.

## CSS Custom Properties

All visual values are themable. Defaults pull from the shared Hackathon theme
tokens (with literal-hex fallbacks so the chart is never dependent on theme
loading order).

| Property                                                  | Default                                       | Description                                          |
|-----------------------------------------------------------|-----------------------------------------------|------------------------------------------------------|
| `--funding-bubble-chart-bg`                               | `transparent`                                 | Chart background.                                    |
| `--funding-bubble-chart-text`                             | `var(--text, #ffffff)`                        | Tooltip and accessible text color.                   |
| `--funding-bubble-chart-text-muted`                       | `var(--text-muted, #a8b2d1)`                  | Subdued text (sector label, unfunded raised line).   |
| `--funding-bubble-chart-font-family`                      | `var(--font-family-base, system-ui, …)`       | Font family for tooltip / empty-state text.          |
| `--funding-bubble-chart-bubble-stroke`                    | `rgba(255, 255, 255, 0.12)`                   | Default bubble stroke.                               |
| `--funding-bubble-chart-bubble-stroke-width`              | `1px`                                         | Default bubble stroke width.                         |
| `--funding-bubble-chart-bubble-opacity`                   | `0.92`                                        | Default bubble fill opacity.                         |
| `--funding-bubble-chart-bubble-hover-stroke`              | `#ffffff`                                     | Stroke applied to the hovered/focused bubble.        |
| `--funding-bubble-chart-bubble-hover-stroke-width`        | `2px`                                         | Stroke width on the hovered/focused bubble.          |
| `--funding-bubble-chart-bubble-dim-opacity`               | `0.35`                                        | Opacity applied to non-hovered bubbles while one is hovered. |
| `--funding-bubble-chart-tooltip-bg`                       | `var(--bg-elevated, #2f3d5a)`                 | Tooltip background.                                  |
| `--funding-bubble-chart-tooltip-border`                   | `1px solid var(--border, #374355)`            | Tooltip border.                                      |
| `--funding-bubble-chart-tooltip-radius`                   | `8px`                                         | Tooltip corner radius.                               |
| `--funding-bubble-chart-tooltip-padding`                  | `10px 14px`                                   | Tooltip padding.                                     |
| `--funding-bubble-chart-tooltip-shadow`                   | `0 12px 32px -16px rgba(0, 0, 0, 0.6)`        | Tooltip drop shadow.                                 |
| `--funding-bubble-chart-tooltip-name-size`                | `0.95rem`                                     | Tooltip company-name size.                           |
| `--funding-bubble-chart-tooltip-name-weight`              | `700`                                         | Tooltip company-name weight.                         |
| `--funding-bubble-chart-tooltip-raised-color`             | `var(--brand-green, #11df81)`                 | Tooltip raised-amount color (funded).                |
| `--funding-bubble-chart-tooltip-raised-size`              | `0.85rem`                                     | Tooltip raised-amount size.                          |
| `--funding-bubble-chart-tooltip-sector-color`             | `var(--text-muted, #a8b2d1)`                  | Tooltip sector-label color.                          |
| `--funding-bubble-chart-tooltip-sector-size`              | `0.7rem`                                      | Tooltip sector-label size.                           |
| `--funding-bubble-chart-empty-color`                      | `var(--text-muted, #a8b2d1)`                  | Empty-state message color.                           |
| `--funding-bubble-chart-empty-size`                       | `0.95rem`                                     | Empty-state message size.                            |

## Sector Color Palette

Sector colors are not exposed as individual CSS custom properties — they
live in a per-sector hue map inside the component. This is deliberate: the
sector enum is a closed seven-value vocabulary that ships with the
`/hackathon/startup` data model, so the component owns the mapping and
documents it here as the public legend.

| Sector value    | Hex       | Notes                                                        |
|-----------------|-----------|--------------------------------------------------------------|
| `b2b-software`  | `#11df81` | Brand green — by far the largest sector, anchors the chart.  |
| `bio-medtech`   | `#7dd3fc` | Sky cyan.                                                    |
| `consumer`      | `#f472b6` | Rose pink.                                                   |
| `energy`        | `#facc15` | Sun yellow.                                                  |
| `fintech`       | `#e5a11a` | Amber accent (Startup State accent token).                   |
| `marketplaces`  | `#a78bfa` | Violet.                                                      |
| `security`      | `#f87171` | Coral red.                                                   |
| *(any other)*   | `#a8b2d1` | Falls back to `--text-muted`.                                |

Pages are expected to render their own sector legend (see the variant's
`index.html` for an example). Keeping the palette here, on the component,
ensures the chart and its legend can never disagree about a hue.

## Sizing

Bubble radius is a sqrt-scaled function of `funding_total_usd`:

- `domain: [0, max(funding_total_usd)]`
- `range:  [minRadius, maxRadius]`
- `clamp:  true`

A sqrt scale on radius keeps **bubble area linear in funding** — which is
the perceptually honest mapping. Under a linear-radius scale, a $200M
company would visually dominate the chart roughly 1000× a $200K company,
which is true of the dollar amounts but misleading as a chart.

Startups whose `funding_total_usd` is null or zero get clamped to
`minRadius`. (In practice the host page filters these out via
`api.startups.list({ has_funding: true })`, but the chart is safe in
isolation either way.)

## Force Layout

The chart runs a single `d3-force` simulation:

- `forceManyBody().strength(-6)` — mild repulsion so small bubbles aren't
  swallowed by larger neighbors.
- `forceX(width/2).strength(0.06)` and `forceY(height/2).strength(0.08)` —
  independent gravity per axis so the cluster relaxes into the container's
  aspect ratio rather than clumping into a circle.
- `forceCollide(r + 1).strength(0.92).iterations(2)` — the workhorse;
  bubbles physically separate by their own radius.

`alphaDecay` is set to `0.025` (slower than the d3 default) so the entrance
animation glides into place rather than snapping. On container resize the
forces are re-targeted and alpha is reheated to `0.35` — bubbles slide
gracefully into the new center without re-spawning from scratch.

## Auto-sizing

The component observes its own size with a `ResizeObserver` and renders to
fill its container. Place it inside any element that has a defined width
and height — the chart will fill it and respond to layout changes
automatically.

## States

| State              | Visual                                                                              |
|--------------------|-------------------------------------------------------------------------------------|
| Default            | All bubbles at `bubble-opacity` (0.92), thin stroke.                                |
| Hovered / focused  | Hovered bubble pops to opacity 1 with a white stroke; siblings dim to opacity 0.35. |
| Empty              | Inline italic message, "No funded startups in this filter."                         |

## Accessibility

- Each bubble has `role="button"`, `tabindex="0"`, and an `aria-label` of
  `"{name}, {raised}"`.
- `Enter` and `Space` while focused both fire `bubble-click`.
- Each bubble carries an SVG `<title>` so native browser tooltips work
  even before the styled tooltip layer kicks in.
- The empty-state message is announced via `role="status"`.

## Dependencies

- **JS lib** — `/alera/shared-js/lit` (Lit framework, shared identity).
- **JS lib** — `/hackathon/ui-shared/theme` (CSS custom-property tokens).
- **Data model** — `/hackathon/startup` (consumes the `id`, `name`, `sector`,
  and `funding_total_usd` fields; uses the seven-value sector enum as the
  basis for the color palette).
- **npm** — `d3-force`, `d3-scale`, `d3-selection` (force simulation +
  sqrt-scale; bundled into this component's `dist/bundle.js`, not shared
  with other components).
