/**
 * mini-map-embed — small Utah-outline map with six city cluster badges.
 *
 * Lives on the magazine homepage, beside / under "By the numbers." Counts
 * come from list-startup-stats.perCluster (or a host-provided `stats`
 * prop, to avoid a duplicate fetch when the homepage chyron also calls
 * the same routine). Each cluster is a real anchor to
 * /directory/cities/{slug} so middle-click and cmd-click open in a new
 * tab natively. A bottom-right "Open full map →" anchor links to
 * /directory/map.
 *
 * No pan/zoom. No individual pins. This is a thumbnail.
 */

import { LitElement, html, css, type TemplateResult } from 'alera--shared-js--lit';
import maplibregl from 'maplibre-gl';
import api from 'hackathon--api--api';
import type { StartupStatsOutput, StartupClusterStat } from 'hackathon--api--api';

// ---------------------------------------------------------------------
// MapLibre CSS injection (idempotent)
// Inlined per the build plan — the parent /hackathon/directory.js bundle
// ends up with one copy due to bun deduplication; the standalone bundle
// is also self-sufficient.
// ---------------------------------------------------------------------

const MAPLIBRE_CSS_MARKER = 'data-maplibre-css';
const MAPLIBRE_CSS = `
.maplibregl-map { position: relative; overflow: hidden; font: 12px/20px 'Helvetica Neue', Arial, Helvetica, sans-serif; -webkit-tap-highlight-color: rgba(0,0,0,0); }
.maplibregl-canvas-container { position: absolute; width: 100%; height: 100%; }
.maplibregl-canvas { position: absolute; left: 0; top: 0; }
.maplibregl-ctrl-attrib { padding: 2px 6px; font-size: 10px; background: rgba(0,0,0,0.5); color: #fff; }
.maplibregl-ctrl-attrib a { color: inherit; text-decoration: underline; }
.maplibregl-ctrl-bottom-right { position: absolute; right: 0; bottom: 0; pointer-events: none; }
.maplibregl-ctrl-bottom-right > * { pointer-events: auto; }
.maplibregl-marker { position: absolute; top: 0; left: 0; will-change: transform; }
`;

function applyMapLibreCSS(): void {
  if (typeof document === 'undefined') return;
  if (document.documentElement.hasAttribute(MAPLIBRE_CSS_MARKER)) return;
  const style = document.createElement('style');
  style.setAttribute(MAPLIBRE_CSS_MARKER, '');
  style.textContent = MAPLIBRE_CSS;
  document.head.appendChild(style);
  document.documentElement.setAttribute(MAPLIBRE_CSS_MARKER, 'applied');
}

// ---------------------------------------------------------------------
// Curated city centroids (same six as full-map presenter and list-startup-stats)
// ---------------------------------------------------------------------

interface CurCity {
  slug: string;
  label: string;
  lng: number;
  lat: number;
}

const CURATED_CITIES: CurCity[] = [
  { slug: 'salt-lake-city', label: 'SLC',         lng: -111.890, lat: 40.760 },
  { slug: 'lehi',           label: 'Lehi',        lng: -111.851, lat: 40.392 },
  { slug: 'provo',          label: 'Provo',       lng: -111.659, lat: 40.234 },
  { slug: 'park-city',      label: 'Park City',   lng: -111.498, lat: 40.646 },
  { slug: 'ogden',          label: 'Ogden',       lng: -111.973, lat: 41.223 },
  { slug: 'st-george',      label: 'St. George',  lng: -113.575, lat: 37.095 },
];

const UTAH_BBOX: [number, number, number, number] = [
  // [west, south, east, north] — Utah state extents with a touch of padding.
  -114.05, 36.95, -109.04, 42.05,
];

// Approximate Utah state polygon (rectangular bounding box trimmed at the
// SE corner to suggest the four-corners notch). Good enough for a tinted
// outline overlay; we're not surveying property boundaries here.
const UTAH_OUTLINE_GEOJSON = {
  type: 'Feature' as const,
  properties: {},
  geometry: {
    type: 'Polygon' as const,
    coordinates: [[
      [-114.052, 41.999],
      [-111.046, 41.999],
      [-111.046, 41.000],
      [-111.046, 40.998],
      [-109.041, 41.000],
      [-109.041, 36.999],
      [-114.052, 37.001],
      [-114.052, 41.999],
    ]],
  },
};

// ---------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------

export class MiniMapEmbed extends LitElement {
  static properties = {
    height:        { type: String, attribute: 'height' },
    tileStyleUrl:  { type: String, attribute: 'tile-style-url' },
    stats:         { state: false, attribute: false },

    _loading:      { state: true },
    _error:        { state: true },
    _resolvedStats:{ state: true },
    _styleReady:   { state: true },
    _webglUnavailable: { state: true },
  };

  declare height: string;
  declare tileStyleUrl: string;
  /** Optional host-supplied stats (avoids duplicate fetch). */
  declare stats: StartupStatsOutput | null;

  declare _loading: boolean;
  declare _error: string;
  declare _resolvedStats: StartupStatsOutput | null;
  declare _styleReady: boolean;
  declare _webglUnavailable: boolean;

  private _map: maplibregl.Map | null = null;
  private _markers: maplibregl.Marker[] = [];
  private _resizeObserver: ResizeObserver | null = null;

  constructor() {
    super();
    this.height = '400';
    this.tileStyleUrl = 'https://tiles.openfreemap.org/styles/dark';
    this.stats = null;
    this._loading = false;
    this._error = '';
    this._resolvedStats = null;
    this._styleReady = false;
    this._webglUnavailable = false;
  }

  static styles = css`
    :host {
      /* Layout */
      --mini-map-embed-height: 400px;
      --mini-map-embed-radius: 12px;
      --mini-map-embed-bg: var(--bg, #0d192d);

      /* Utah overlay */
      --mini-map-embed-utah-fill: rgba(4, 129, 62, 0.18);
      --mini-map-embed-utah-stroke: rgba(17, 223, 129, 0.4);
      --mini-map-embed-utah-stroke-width: 1.5;

      /* Cluster badges */
      --mini-map-embed-cluster-bg: var(--brand-green, #11df81);
      --mini-map-embed-cluster-color: var(--bg, #0d192d);
      --mini-map-embed-cluster-border: 2px solid var(--brand-green-dark, #04813e);
      --mini-map-embed-cluster-radius: 9999px;
      --mini-map-embed-cluster-padding: 6px 12px;
      --mini-map-embed-cluster-min-size: 40px;
      --mini-map-embed-cluster-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
      --mini-map-embed-cluster-hover-bg: var(--brand-green-light, #A3F0AE);
      --mini-map-embed-cluster-hover-scale: 1.06;

      /* Full-map link */
      --mini-map-embed-full-link-color: var(--brand-green, #11df81);
      --mini-map-embed-full-link-bg: rgba(13, 25, 45, 0.85);
      --mini-map-embed-full-link-padding: 8px 14px;
      --mini-map-embed-full-link-radius: 9999px;

      display: block;
      position: relative;
      height: var(--mini-map-embed-height);
      background: var(--mini-map-embed-bg);
      border-radius: var(--mini-map-embed-radius);
      overflow: hidden;
    }

    .map {
      position: absolute;
      inset: 0;
      background: var(--mini-map-embed-bg);
    }

    .full-link {
      position: absolute;
      right: 12px;
      bottom: 12px;
      z-index: 5;
      background: var(--mini-map-embed-full-link-bg);
      color: var(--mini-map-embed-full-link-color);
      padding: var(--mini-map-embed-full-link-padding);
      border-radius: var(--mini-map-embed-full-link-radius);
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      text-decoration: none;
      backdrop-filter: blur(4px);
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .full-link:hover {
      background: var(--brand-green, #11df81);
      color: var(--bg, #0d192d);
    }

    .error {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--text-muted, #a8b2d1);
      font-size: 0.85rem;
      pointer-events: none;
    }

    /* ---------- WebGL-unavailable fallback ---------- */

    .fallback {
      position: absolute;
      inset: 0;
      background: var(--mini-map-embed-bg);
    }

    .fallback-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }

    .fallback-clusters {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }

    .fallback-cluster {
      --fallback-cluster-scale: 1;
      position: absolute;
      transform: translate(-50%, -50%) scale(var(--fallback-cluster-scale));
      transform-origin: center;
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-width: var(--mini-map-embed-cluster-min-size);
      min-height: var(--mini-map-embed-cluster-min-size);
      padding: var(--mini-map-embed-cluster-padding);
      background: var(--mini-map-embed-cluster-bg);
      color: var(--mini-map-embed-cluster-color);
      border: var(--mini-map-embed-cluster-border);
      border-radius: var(--mini-map-embed-cluster-radius);
      box-shadow: var(--mini-map-embed-cluster-shadow);
      font: 700 0.85rem/1.0 system-ui, sans-serif;
      text-decoration: none;
      letter-spacing: 0.04em;
      cursor: pointer;
      white-space: nowrap;
      pointer-events: auto;
      transition: background-color 0.15s ease, transform 0.15s ease;
    }

    .fallback-cluster:hover,
    .fallback-cluster:focus-visible {
      background: var(--mini-map-embed-cluster-hover-bg);
      transform: translate(-50%, -50%)
        scale(calc(var(--fallback-cluster-scale) * var(--mini-map-embed-cluster-hover-scale)));
      outline: none;
    }

    .fallback-cluster-num {
      font-size: 1.05rem;
      font-weight: 800;
    }

    .fallback-cluster-label {
      font-size: 0.65rem;
      opacity: 0.85;
      margin-top: 1px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
  `;

  // ---------------- lifecycle ----------------

  connectedCallback(): void {
    super.connectedCallback();
    applyMapLibreCSS();
    // Apply prop-driven height to the host.
    this._applyHeight();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const m of this._markers) m.remove();
    this._markers = [];
    if (this._map) { this._map.remove(); this._map = null; }
    if (this._resizeObserver) { this._resizeObserver.disconnect(); this._resizeObserver = null; }
  }

  firstUpdated(): void {
    this._initMap();
    if (this.stats) {
      this._resolvedStats = this.stats;
      // Markers placed after style loads (or via fallback render after stats arrive).
    } else {
      this._loadStats();
    }
  }

  /**
   * Probe whether a WebGL context can be created in this environment.
   * Returns true if WebGL is available, false otherwise. We try webgl2
   * first (what MapLibre prefers), then plain webgl. Any throw or null
   * return is treated as unavailable.
   */
  private _probeWebGL(): boolean {
    if (typeof document === 'undefined') return false;
    try {
      const canvas = document.createElement('canvas');
      const attrs: WebGLContextAttributes = { failIfMajorPerformanceCaveat: false };
      const ctx =
        (canvas.getContext('webgl2', attrs) as WebGL2RenderingContext | null) ||
        (canvas.getContext('webgl', attrs) as WebGLRenderingContext | null) ||
        (canvas.getContext('experimental-webgl', attrs) as WebGLRenderingContext | null);
      return !!ctx;
    } catch {
      return false;
    }
  }

  updated(changed: Map<string, unknown>): void {
    if (changed.has('height')) this._applyHeight();

    if (changed.has('stats')) {
      if (this.stats) {
        this._resolvedStats = this.stats;
        this._renderMarkers();
      }
    }

    if (changed.has('_resolvedStats') && this._styleReady) {
      this._renderMarkers();
    }
  }

  private _applyHeight(): void {
    const h = typeof this.height === 'number'
      ? `${this.height}px`
      : /^\d+$/.test(String(this.height || '').trim())
        ? `${this.height}px`
        : String(this.height || '400px');
    this.style.setProperty('--mini-map-embed-height', h);
  }

  // ---------------- map setup ----------------

  private _initMap(): void {
    const container = this.renderRoot.querySelector<HTMLDivElement>('.map');
    if (!container) return;

    // Pre-flight WebGL probe. If WebGL is unavailable (sandboxed renderer,
    // hardware acceleration disabled, headless browser without GL, etc.)
    // skip MapLibre entirely and render the static SVG fallback. This
    // prevents a webglcontextcreationerror from leaking out of the Lit
    // lifecycle as an unhandled promise rejection.
    if (!this._probeWebGL()) {
      this._activateFallback('webgl-unavailable');
      return;
    }

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: this.tileStyleUrl,
        center: [-111.65, 39.5],
        zoom: 5.6,
        interactive: false,        // no pan/zoom; this is a thumbnail
        attributionControl: { compact: true },
      });
    } catch (err) {
      // Construction itself threw — most commonly the WebGL context
      // creation error we already probe for, but cover any synchronous
      // throw from MapLibre setup.
      // eslint-disable-next-line no-console
      console.warn('[mini-map-embed] MapLibre init failed, falling back to static map:', err);
      this._activateFallback('init-error');
      return;
    }

    // Belt and suspenders — disable handlers explicitly even with interactive:false.
    map.dragPan.disable();
    map.scrollZoom.disable();
    map.doubleClickZoom.disable();
    map.touchZoomRotate.disable();
    map.keyboard.disable();
    map.boxZoom.disable();
    map.dragRotate.disable();

    // Catch async map errors (tile fetch failures, late WebGL loss, etc.)
    // so they don't surface as unhandled errors. A WebGL context loss
    // mid-life trips fallback; tile errors we just log and keep going.
    map.on('error', (e: { error?: Error }) => {
      const msg = e?.error?.message || String(e?.error || 'unknown maplibre error');
      if (/webgl/i.test(msg) && !this._webglUnavailable) {
        // eslint-disable-next-line no-console
        console.warn('[mini-map-embed] MapLibre WebGL error, falling back to static map:', msg);
        this._activateFallback('webgl-runtime-error');
      } else {
        // eslint-disable-next-line no-console
        console.warn('[mini-map-embed] MapLibre error:', msg);
      }
    });

    map.on('load', () => {
      this._styleReady = true;
      this._installUtahOverlay();
      // Fit to Utah bbox so the state fills the frame.
      map.fitBounds(UTAH_BBOX, { padding: 20, duration: 0 });
      this._renderMarkers();
    });

    this._map = map;

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => {
        if (!this._map) return;
        try {
          map.resize();
          map.fitBounds(UTAH_BBOX, { padding: 20, duration: 0 });
        } catch {
          // ignore — map may be torn down or in a bad state
        }
      });
      this._resizeObserver.observe(container);
    }
  }

  /**
   * Switch the component to its WebGL-free static SVG rendering.
   * Tears down any partially-constructed map and emits a non-fatal
   * event so the host can log/track fallback occurrences.
   */
  private _activateFallback(reason: string): void {
    this._webglUnavailable = true;
    if (this._map) {
      try { this._map.remove(); } catch { /* noop */ }
      this._map = null;
    }
    if (this._resizeObserver) {
      try { this._resizeObserver.disconnect(); } catch { /* noop */ }
      this._resizeObserver = null;
    }
    // _styleReady stays false; fallback rendering doesn't gate on it.
    this._dispatch('mini-map-embed:fallback', { reason });
  }

  private _installUtahOverlay(): void {
    const map = this._map;
    if (!map) return;
    const fill = getComputedStyle(this).getPropertyValue('--mini-map-embed-utah-fill').trim() || 'rgba(4,129,62,0.18)';
    const stroke = getComputedStyle(this).getPropertyValue('--mini-map-embed-utah-stroke').trim() || 'rgba(17,223,129,0.4)';

    map.addSource('utah', { type: 'geojson', data: UTAH_OUTLINE_GEOJSON });
    map.addLayer({
      id: 'utah-fill',
      type: 'fill',
      source: 'utah',
      paint: { 'fill-color': fill },
    });
    map.addLayer({
      id: 'utah-line',
      type: 'line',
      source: 'utah',
      paint: { 'line-color': stroke, 'line-width': 1.5 },
    });
  }

  // ---------------- data ----------------

  private async _loadStats(): Promise<void> {
    this._loading = true;
    this._error = '';
    try {
      const out = await api.startups.stats();
      this._resolvedStats = out;
      this._dispatch('mini-map-embed:loaded', { stats: out });
    } catch (err) {
      this._error = (err as Error).message || 'Failed to load stats';
      this._dispatch('mini-map-embed:error', { message: this._error });
    } finally {
      this._loading = false;
    }
  }

  // ---------------- markers ----------------

  private _renderMarkers(): void {
    const map = this._map;
    if (!map || !this._styleReady) return;

    // Tear down existing markers.
    for (const m of this._markers) m.remove();
    this._markers = [];

    const perCluster = this._resolvedStats?.perCluster ?? null;

    for (const city of CURATED_CITIES) {
      const stat: StartupClusterStat | undefined = perCluster?.[city.slug];
      const count = stat?.companies ?? null;

      const el = this._buildClusterAnchor(city, count);
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([city.lng, city.lat])
        .addTo(map);
      this._markers.push(marker);
    }
  }

  private _buildClusterAnchor(city: CurCity, count: number | null): HTMLElement {
    const a = document.createElement('a');
    a.href = `/directory/cities/${city.slug}`;
    a.className = 'mini-map-embed-cluster';
    a.setAttribute('aria-label',
      count != null
        ? `${city.label}: ${count} ${count === 1 ? 'startup' : 'startups'} — open city page`
        : `${city.label} — open city page`,
    );

    // Inline-styled because MapLibre lifts the marker element outside our
    // shadow root, so :host CSS variables resolve via getComputedStyle on
    // the host but the marker DOM is global. We read theme-aware values
    // off the host once and inline them onto the marker.
    const host = this;
    const cs = getComputedStyle(host);
    const v = (name: string, fallback: string): string =>
      cs.getPropertyValue(name).trim() || fallback;

    const bg = v('--mini-map-embed-cluster-bg', '#11df81');
    const color = v('--mini-map-embed-cluster-color', '#0d192d');
    const border = v('--mini-map-embed-cluster-border', '2px solid #04813e');
    const radius = v('--mini-map-embed-cluster-radius', '9999px');
    const padding = v('--mini-map-embed-cluster-padding', '6px 12px');
    const minSize = v('--mini-map-embed-cluster-min-size', '40px');
    const shadow = v('--mini-map-embed-cluster-shadow', '0 4px 12px rgba(0,0,0,0.45)');
    const hoverBg = v('--mini-map-embed-cluster-hover-bg', '#A3F0AE');
    const hoverScale = v('--mini-map-embed-cluster-hover-scale', '1.06');

    // Scale up large counts so dense clusters draw the eye.
    const scale = count == null ? 1
      : count >= 80 ? 1.25
      : count >= 30 ? 1.10
      : 1.0;

    a.style.cssText = `
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-width: ${minSize};
      min-height: ${minSize};
      padding: ${padding};
      background: ${bg};
      color: ${color};
      border: ${border};
      border-radius: ${radius};
      box-shadow: ${shadow};
      font: 700 0.85rem/1.0 system-ui, sans-serif;
      text-decoration: none;
      letter-spacing: 0.04em;
      cursor: pointer;
      transform: scale(${scale});
      transform-origin: center;
      transition: background-color 0.15s ease, transform 0.15s ease;
      white-space: nowrap;
      pointer-events: auto;
    `;

    if (count != null) {
      const num = document.createElement('span');
      num.style.cssText = 'font-size: 1.05rem; font-weight: 800;';
      num.textContent = String(count);
      a.appendChild(num);
    }
    const lbl = document.createElement('span');
    lbl.style.cssText = 'font-size: 0.65rem; opacity: 0.85; margin-top: 1px; text-transform: uppercase; letter-spacing: 0.08em;';
    lbl.textContent = city.label;
    a.appendChild(lbl);

    a.addEventListener('mouseenter', () => {
      a.style.background = hoverBg;
      a.style.transform = `scale(${parseFloat(String(scale)) * parseFloat(hoverScale)})`;
    });
    a.addEventListener('mouseleave', () => {
      a.style.background = bg;
      a.style.transform = `scale(${scale})`;
    });

    a.addEventListener('click', (e: MouseEvent) => {
      // Let modifier-clicks (cmd, ctrl, middle, shift) use native behavior.
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      // Emit cancelable event; if host calls preventDefault, do not navigate.
      const evt = new CustomEvent('mini-map-embed:cluster-click', {
        detail: { citySlug: city.slug, count: count ?? 0 },
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      const allowed = this.dispatchEvent(evt);
      if (!allowed) {
        e.preventDefault();
      }
      // Otherwise the anchor's native href takes us to /directory/cities/{slug}.
    });

    return a;
  }

  private _dispatch(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  // ---------------- render ----------------

  render(): TemplateResult {
    if (this._webglUnavailable) {
      return this._renderFallback();
    }
    return html`
      <div class="map" role="img" aria-label="Map of Utah showing startup clusters by city"></div>
      ${this._error ? html`<div class="error">${this._error}</div>` : ''}
      <a class="full-link" href="/directory/map" aria-label="Open the full interactive map">
        Open full map →
      </a>
    `;
  }

  /**
   * WebGL-free fallback. Renders a static SVG Utah outline plus the same
   * six city anchor badges, positioned by linear interpolation of each
   * city's lng/lat into the component's box. Counts come from the same
   * stats source. The user keeps a navigable map; we just lose the
   * vector basemap.
   */
  private _renderFallback(): TemplateResult {
    const perCluster = this._resolvedStats?.perCluster ?? null;
    const [west, south, east, north] = UTAH_BBOX;

    // SVG viewBox in lng/lat space (flip Y so north is up).
    const vbX = west;
    const vbY = -north;
    const vbW = east - west;
    const vbH = north - south;

    // Build the Utah outline as an SVG polygon path, reusing the same
    // coordinates as the GeoJSON overlay (Y is flipped).
    const utahCoords = UTAH_OUTLINE_GEOJSON.geometry.coordinates[0];
    const utahPath = utahCoords
      .map(([lng, lat], i) => `${i === 0 ? 'M' : 'L'}${lng.toFixed(3)},${(-lat).toFixed(3)}`)
      .join(' ') + ' Z';

    const fillVar = 'var(--mini-map-embed-utah-fill, rgba(4,129,62,0.18))';
    const strokeVar = 'var(--mini-map-embed-utah-stroke, rgba(17,223,129,0.4))';

    return html`
      <div class="fallback" role="img" aria-label="Map of Utah showing startup clusters by city">
        <svg
          class="fallback-svg"
          viewBox="${vbX} ${vbY} ${vbW} ${vbH}"
          preserveAspectRatio="xMidYMid meet"
          aria-hidden="true"
        >
          <path d="${utahPath}" fill="${fillVar}" stroke="${strokeVar}" stroke-width="0.04" />
        </svg>
        <div class="fallback-clusters">
          ${CURATED_CITIES.map((city) => {
            const stat: StartupClusterStat | undefined = perCluster?.[city.slug];
            const count = stat?.companies ?? null;
            // Linear interpolation lng → [0, 100]% left, lat → [0, 100]% top.
            const leftPct = ((city.lng - west) / (east - west)) * 100;
            const topPct = ((north - city.lat) / (north - south)) * 100;
            const scale = count == null ? 1
              : count >= 80 ? 1.25
              : count >= 30 ? 1.10
              : 1.0;
            const ariaLabel = count != null
              ? `${city.label}: ${count} ${count === 1 ? 'startup' : 'startups'} — open city page`
              : `${city.label} — open city page`;
            return html`
              <a
                class="fallback-cluster"
                href="/directory/cities/${city.slug}"
                aria-label="${ariaLabel}"
                style="left: ${leftPct.toFixed(2)}%; top: ${topPct.toFixed(2)}%; --fallback-cluster-scale: ${scale};"
                @click=${(e: MouseEvent) => this._onFallbackClusterClick(e, city, count)}
              >
                ${count != null ? html`<span class="fallback-cluster-num">${count}</span>` : ''}
                <span class="fallback-cluster-label">${city.label}</span>
              </a>
            `;
          })}
        </div>
        ${this._error ? html`<div class="error">${this._error}</div>` : ''}
        <a class="full-link" href="/directory/map" aria-label="Open the full interactive map">
          Open full map →
        </a>
      </div>
    `;
  }

  private _onFallbackClusterClick(e: MouseEvent, city: CurCity, count: number | null): void {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const evt = new CustomEvent('mini-map-embed:cluster-click', {
      detail: { citySlug: city.slug, count: count ?? 0 },
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    const allowed = this.dispatchEvent(evt);
    if (!allowed) e.preventDefault();
  }
}

customElements.define('mini-map-embed', MiniMapEmbed);
