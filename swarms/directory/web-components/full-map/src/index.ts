/**
 * full-map — Full-bleed interactive Utah startup map.
 *
 * Owns the /directory/map page's hero surface. Renders all startups as
 * sector-colored pins on a MapLibre GL JS dark basemap, with cluster
 * badges at low zoom and lat_lng_precision-aware pin rendering at high
 * zoom (precise pins solid; city-jittered pins softer; state-fallback
 * pins hidden once you zoom past state level — don't lie about a pin's
 * true location).
 *
 * Public contract: properties drive content, events report state. Host
 * is responsible for URL pushState in response to `view-change`.
 */

import { LitElement, html, css, type TemplateResult } from 'alera--shared-js--lit';
import maplibregl from 'maplibre-gl';
import api from 'hackathon--api--api';
import type { Startup, StartupSector, ListStartupsInput } from 'hackathon--api--api';

// ---------------------------------------------------------------------
// MapLibre CSS injection (idempotent)
// ---------------------------------------------------------------------

const MAPLIBRE_CSS_MARKER = 'data-maplibre-css';

// Minimal subset of maplibre-gl.css required for canvas sizing, popups,
// markers, and attribution. Inlined to avoid an extra network request.
const MAPLIBRE_CSS = `
.maplibregl-map { position: relative; overflow: hidden; font: 12px/20px 'Helvetica Neue', Arial, Helvetica, sans-serif; -webkit-tap-highlight-color: rgba(0,0,0,0); }
.maplibregl-canvas-container.maplibregl-interactive { cursor: grab; -moz-user-select: none; -webkit-user-select: none; user-select: none; }
.maplibregl-canvas-container.maplibregl-interactive:active { cursor: grabbing; }
.maplibregl-canvas { position: absolute; left: 0; top: 0; }
.maplibregl-canvas-container { position: absolute; width: 100%; height: 100%; }
.maplibregl-ctrl-attrib { padding: 2px 6px; font-size: 10px; background: rgba(0,0,0,0.5); color: #fff; }
.maplibregl-ctrl-attrib a { color: inherit; text-decoration: underline; }
.maplibregl-ctrl-bottom-right { position: absolute; right: 0; bottom: 0; pointer-events: none; }
.maplibregl-ctrl-bottom-right > * { pointer-events: auto; }
.maplibregl-popup { position: absolute; top: 0; left: 0; will-change: transform; pointer-events: none; }
.maplibregl-popup-anchor-bottom { flex-direction: column; }
.maplibregl-popup-content { position: relative; pointer-events: auto; padding: 0; background: var(--full-map-popup-bg, #2f3d5a); border-radius: var(--full-map-popup-radius, 12px); box-shadow: 0 8px 24px rgba(0,0,0,0.45); }
.maplibregl-popup-tip { width: 0; height: 0; border: 10px solid transparent; z-index: 1; }
.maplibregl-popup-anchor-bottom .maplibregl-popup-tip { align-self: center; border-top-color: var(--full-map-popup-bg, #2f3d5a); border-bottom: none; }
.maplibregl-popup-close-button { position: absolute; right: 0; top: 0; border: 0; border-radius: 0 12px 0 12px; cursor: pointer; background: transparent; color: #fff; padding: 4px 10px; font-size: 16px; }
.maplibregl-popup-close-button:hover { background: rgba(0,0,0,0.2); }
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
// Constants — sector colors and curated city centroids
// ---------------------------------------------------------------------

// Match the seven sector monogram colors from hackathon-startup-card.
// Re-declared (not imported) per the build plan — host pages can
// override via CSS custom properties on :host below.
const SECTOR_HEX: Record<string, string> = {
  'b2b-software': '#1c5fd9',
  'bio-medtech':  '#11A36A',
  'consumer':     '#E5A11A',
  'energy':       '#E0581A',
  'fintech':      '#0FB5B5',
  'marketplaces': '#8C5BD9',
  'security':     '#C0394A',
};
const SECTOR_DEFAULT = '#a8b2d1';

// Curated city centroids for the presenter-mode auto-pan loop.
// Same six clusters as mini-map-embed and list-startup-stats.
interface CityPoint { slug: string; name: string; lng: number; lat: number; }
const CURATED_CITIES: CityPoint[] = [
  { slug: 'salt-lake-city', name: 'Salt Lake City', lng: -111.890, lat: 40.760 },
  { slug: 'lehi',           name: 'Lehi',            lng: -111.851, lat: 40.392 },
  { slug: 'provo',          name: 'Provo',           lng: -111.659, lat: 40.234 },
  { slug: 'park-city',      name: 'Park City',       lng: -111.498, lat: 40.646 },
  { slug: 'ogden',          name: 'Ogden',           lng: -111.973, lat: 41.223 },
  { slug: 'st-george',      name: 'St. George',      lng: -113.575, lat: 37.095 },
];

const DEFAULT_CENTER: [number, number] = [-111.65, 39.5];
const DEFAULT_ZOOM = 6.5;
const CITY_ZOOM_THRESHOLD = 7;     // below this, hide state-fallback pins? No — show only at <7.
const STREET_ZOOM_THRESHOLD = 13;  // jittered pins stay dimmer at high zoom
const VIEW_CHANGE_DEBOUNCE_MS = 250;
const PRESENTER_DWELL_MS = 8000;
const PRESENTER_FLY_MS = 6000;
const PRESENTER_RESTART_AFTER_IDLE_MS = 30000;

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------

function parseCenterAttr(s: string | number[] | null | undefined): [number, number] | null {
  if (s == null) return null;
  let parts: number[];
  if (Array.isArray(s)) {
    // Property-binding path (e.g. Vue passes [lat, lng] as an array,
    // matching the wire "lat,lng" string convention).
    if (s.length !== 2) return null;
    parts = [Number(s[0]), Number(s[1])];
  } else if (typeof s === 'string') {
    if (!s) return null;
    parts = s.split(',').map((x) => parseFloat(x.trim()));
  } else {
    return null;
  }
  if (parts.length !== 2 || parts.some((n) => Number.isNaN(n))) return null;
  // Convention: [lat, lng] on the input side (per URL/property spec);
  // MapLibre wants [lng, lat].
  const [lat, lng] = parts;
  return [lng, lat];
}

function formatCenterAttr(lngLat: [number, number]): string {
  return `${lngLat[1].toFixed(5)},${lngLat[0].toFixed(5)}`;
}

interface ClusterLeafSummary {
  count: number;
  sectorMix: Array<{ sector: string; count: number }>;
  acquisitions: number;
  topCity: string | null;
}

// ---------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------

export class FullMap extends LitElement {
  static properties = {
    center:        { type: String, attribute: 'center' },
    zoom:          { type: Number, attribute: 'zoom' },
    sector:        { type: String, attribute: 'sector' },
    focusSlug:     { type: String, attribute: 'focus-slug' },
    presenter:     { type: Boolean, attribute: 'presenter', reflect: true },
    tileStyleUrl:  { type: String, attribute: 'tile-style-url' },

    _loading:      { state: true },
    _error:        { state: true },
    _startups:     { state: true },
    _summary:      { state: true },
    _styleReady:   { state: true },
  };

  // Accepts either an attribute string "lat,lng" or a property-bound
  // [lat, lng] number array (Vue / Lit hosts often pass arrays directly).
  // Parsed to [lng, lat] internally.
  declare center: string | number[] | null;
  declare zoom: number | null;
  declare sector: StartupSector | null;
  declare focusSlug: string | null;
  declare presenter: boolean;
  declare tileStyleUrl: string;

  declare _loading: boolean;
  declare _error: string;
  declare _startups: Startup[];
  declare _summary: { city: string; leaves: ClusterLeafSummary; lngLat: [number, number] } | null;
  declare _styleReady: boolean;

  // Non-reactive instance state.
  private _map: maplibregl.Map | null = null;
  private _popup: maplibregl.Popup | null = null;
  private _viewChangeTimer: number | null = null;
  private _presenterTimer: number | null = null;
  private _presenterIdleTimer: number | null = null;
  private _presenterIndex = 0;
  private _focusApplied = false;
  private _resizeObserver: ResizeObserver | null = null;

  constructor() {
    super();
    this.center = null;
    this.zoom = null;
    this.sector = null;
    this.focusSlug = null;
    this.presenter = false;
    this.tileStyleUrl = 'https://tiles.openfreemap.org/styles/dark';
    this._loading = false;
    this._error = '';
    this._startups = [];
    this._summary = null;
    this._styleReady = false;
  }

  static styles = css`
    :host {
      /* Layout */
      --full-map-height: 100%;
      --full-map-min-height: 480px;
      --full-map-bg: var(--bg, #0d192d);
      --full-map-radius: 0;

      /* Pin colors per sector — match hackathon-startup-card monograms */
      --full-map-pin-b2b-software: #1c5fd9;
      --full-map-pin-bio-medtech:  #11A36A;
      --full-map-pin-consumer:     #E5A11A;
      --full-map-pin-energy:       #E0581A;
      --full-map-pin-fintech:      #0FB5B5;
      --full-map-pin-marketplaces: #8C5BD9;
      --full-map-pin-security:     #C0394A;
      --full-map-pin-default:      #a8b2d1;

      /* Pin appearance */
      --full-map-pin-radius: 7px;
      --full-map-pin-jittered-radius: 11px;
      --full-map-pin-precise-opacity: 1.0;
      --full-map-pin-jittered-opacity: 0.55;
      --full-map-pin-stroke-color: #ffffff;
      --full-map-pin-stroke-width: 1.5px;

      /* Cluster appearance */
      --full-map-cluster-bg: var(--brand-green, #11df81);
      --full-map-cluster-color: var(--bg, #0d192d);
      --full-map-cluster-radius-base: 18;
      --full-map-cluster-stroke: rgba(17, 223, 129, 0.35);
      --full-map-cluster-stroke-width: 8;

      /* Popups */
      --full-map-popup-bg: var(--bg-elevated, #2f3d5a);
      --full-map-popup-radius: 12px;

      /* Summary panel */
      --full-map-panel-bg: var(--bg-elevated, #2f3d5a);
      --full-map-panel-color: var(--text, #ffffff);
      --full-map-panel-muted: var(--text-muted, #a8b2d1);
      --full-map-panel-radius: 12px;
      --full-map-panel-padding: 16px 20px;
      --full-map-panel-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);

      /* Error */
      --full-map-error-color: #ffb4b4;

      display: block;
      position: relative;
      height: var(--full-map-height);
      min-height: var(--full-map-min-height);
      background: var(--full-map-bg);
      border-radius: var(--full-map-radius);
      overflow: hidden;
    }

    .map {
      position: absolute;
      inset: 0;
      background: var(--full-map-bg);
    }

    /* Hide MapLibre default zoom/compass in presenter mode */
    :host([presenter]) .maplibregl-ctrl-top-right,
    :host([presenter]) .maplibregl-ctrl-top-left,
    :host([presenter]) .maplibregl-ctrl-bottom-left {
      display: none !important;
    }

    .summary-panel {
      position: absolute;
      bottom: 24px;
      left: 24px;
      max-width: 320px;
      background: var(--full-map-panel-bg);
      color: var(--full-map-panel-color);
      border-radius: var(--full-map-panel-radius);
      padding: var(--full-map-panel-padding);
      box-shadow: var(--full-map-panel-shadow);
      pointer-events: auto;
      z-index: 5;
    }
    :host([presenter]) .summary-panel { display: none; }

    .summary-panel h3 {
      margin: 0 0 6px;
      font-size: 1.1rem;
      font-weight: 700;
      color: var(--brand-green, #11df81);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .summary-panel .meta {
      font-size: 0.85rem;
      color: var(--full-map-panel-muted);
      margin: 0 0 8px;
    }
    .summary-panel .sector-mix {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 8px 0 0;
    }
    .summary-panel .sector-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.72rem;
      padding: 3px 8px;
      border-radius: 9999px;
      background: rgba(255, 255, 255, 0.08);
      color: var(--full-map-panel-color);
    }
    .summary-panel .sector-dot {
      width: 8px; height: 8px; border-radius: 50%;
    }
    .summary-panel .close {
      position: absolute;
      top: 8px;
      right: 10px;
      background: transparent;
      border: none;
      color: var(--full-map-panel-muted);
      font-size: 18px;
      cursor: pointer;
      padding: 2px 6px;
    }
    .summary-panel .close:hover { color: var(--full-map-panel-color); }

    .loading,
    .error {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      color: var(--full-map-panel-muted);
      font-size: 0.9rem;
    }
    .error { color: var(--full-map-error-color); }

    /* Off-screen pin list for keyboard / screen-reader access. */
    .sr-pin-list {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .sr-pin-list:focus-within {
      position: absolute;
      width: auto;
      height: auto;
      clip: auto;
      top: 8px;
      left: 8px;
      max-width: 320px;
      max-height: 60vh;
      overflow: auto;
      background: var(--full-map-panel-bg);
      color: var(--full-map-panel-color);
      padding: 12px;
      border-radius: 8px;
      z-index: 10;
      box-shadow: var(--full-map-panel-shadow);
    }
    .sr-pin-list h4 {
      margin: 0 0 8px;
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--brand-green, #11df81);
    }
    .sr-pin-list ul { margin: 0; padding: 0 0 0 16px; font-size: 0.85rem; }
    .sr-pin-list li { margin-bottom: 4px; }
    .sr-pin-list a { color: var(--brand-green, #11df81); }
  `;

  // ------------------- lifecycle -------------------

  connectedCallback(): void {
    super.connectedCallback();
    applyMapLibreCSS();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._teardownPresenter();
    if (this._viewChangeTimer != null) {
      clearTimeout(this._viewChangeTimer);
      this._viewChangeTimer = null;
    }
    if (this._popup) { this._popup.remove(); this._popup = null; }
    if (this._map) { this._map.remove(); this._map = null; }
    if (this._resizeObserver) { this._resizeObserver.disconnect(); this._resizeObserver = null; }
  }

  firstUpdated(): void {
    this._initMap();
    this._loadStartups();
  }

  updated(changed: Map<string, unknown>): void {
    if (!this._map) return;

    if (changed.has('sector') && !changed.has('center')) {
      // Sector change → refetch and resource.
      this._loadStartups();
    }

    if (changed.has('center') || changed.has('zoom')) {
      this._applyExternalView();
    }

    if (changed.has('focusSlug') && this.focusSlug && this._styleReady) {
      this._focusApplied = false;
      this._tryFocusSlug();
    }

    if (changed.has('presenter')) {
      if (this.presenter) this._startPresenter();
      else this._teardownPresenter();
    }
  }

  // ------------------- map setup -------------------

  private _initMap(): void {
    const container = this.renderRoot.querySelector<HTMLDivElement>('.map');
    if (!container) return;

    const initialCenter = parseCenterAttr(this.center) ?? DEFAULT_CENTER;
    const initialZoom = this.zoom ?? DEFAULT_ZOOM;

    const map = new maplibregl.Map({
      container,
      style: this.tileStyleUrl,
      center: initialCenter,
      zoom: initialZoom,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', () => {
      this._styleReady = true;
      this._installLayers();
      this._renderPins();
      this._tryFocusSlug();
      if (this.presenter) this._startPresenter();
      this._dispatch('full-map:loaded', { startups: this._startups.length });
    });

    map.on('moveend', () => this._scheduleViewChange());

    // Cancel presenter on user interaction.
    const onUserActivity = () => this._onUserActivity();
    map.on('mousedown', onUserActivity);
    map.on('touchstart', onUserActivity);
    map.on('wheel', onUserActivity);
    map.on('dragstart', onUserActivity);

    this._map = map;

    // Keep map sized to host.
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => map.resize());
      this._resizeObserver.observe(container);
    }
  }

  private _installLayers(): void {
    const map = this._map;
    if (!map) return;

    map.addSource('startups', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
      cluster: true,
      clusterRadius: 50,
      clusterMaxZoom: 12,
    });

    // Cluster glow halo.
    map.addLayer({
      id: 'clusters-halo',
      type: 'circle',
      source: 'startups',
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': 'transparent',
        'circle-stroke-color': this._cssVar('--full-map-cluster-stroke', 'rgba(17, 223, 129, 0.35)'),
        'circle-stroke-width': 8,
        'circle-radius': [
          'step', ['get', 'point_count'],
          24,  10,
          32,  30,
          42,  60,
          52,
        ],
      },
    });

    // Cluster fill.
    map.addLayer({
      id: 'clusters',
      type: 'circle',
      source: 'startups',
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': this._cssVar('--full-map-cluster-bg', '#11df81'),
        'circle-radius': [
          'step', ['get', 'point_count'],
          18,  10,
          24,  30,
          32,  60,
          40,
        ],
      },
    });

    // Cluster count labels.
    map.addLayer({
      id: 'cluster-count',
      type: 'symbol',
      source: 'startups',
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-size': 13,
        'text-font': ['Noto Sans Bold', 'Open Sans Bold', 'Arial Unicode MS Bold'],
      },
      paint: {
        'text-color': this._cssVar('--full-map-cluster-color', '#0d192d'),
      },
    });

    // Sector color expression — match-by-property.
    const sectorColorExpr: maplibregl.ExpressionSpecification = [
      'match',
      ['get', 'sector'],
      'b2b-software', this._cssVar('--full-map-pin-b2b-software', SECTOR_HEX['b2b-software']),
      'bio-medtech',  this._cssVar('--full-map-pin-bio-medtech',  SECTOR_HEX['bio-medtech']),
      'consumer',     this._cssVar('--full-map-pin-consumer',     SECTOR_HEX['consumer']),
      'energy',       this._cssVar('--full-map-pin-energy',       SECTOR_HEX['energy']),
      'fintech',      this._cssVar('--full-map-pin-fintech',      SECTOR_HEX['fintech']),
      'marketplaces', this._cssVar('--full-map-pin-marketplaces', SECTOR_HEX['marketplaces']),
      'security',     this._cssVar('--full-map-pin-security',     SECTOR_HEX['security']),
      this._cssVar('--full-map-pin-default', SECTOR_DEFAULT),
    ];

    // Precise pins (lat_lng_precision == null).
    map.addLayer({
      id: 'unclustered-precise',
      type: 'circle',
      source: 'startups',
      filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'precision'], 'precise']],
      paint: {
        'circle-color': sectorColorExpr,
        'circle-radius': 7,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1.5,
        'circle-opacity': 1.0,
      },
    });

    // City-jittered pins — softer, larger, dashed-look (we approximate
    // via a halo ring layer below + lower opacity here).
    map.addLayer({
      id: 'unclustered-jittered',
      type: 'circle',
      source: 'startups',
      filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'precision'], 'city-jittered']],
      paint: {
        'circle-color': sectorColorExpr,
        'circle-radius': 11,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1,
        'circle-opacity': 0.55,
        'circle-stroke-opacity': 0.7,
      },
    });

    // State-fallback pins — only render when zoom < 7 (the company is
    // not actually at the state centroid; don't lie at city zoom).
    map.addLayer({
      id: 'unclustered-state',
      type: 'circle',
      source: 'startups',
      filter: ['all', ['!', ['has', 'point_count']], ['==', ['get', 'precision'], 'state-fallback']],
      paint: {
        'circle-color': sectorColorExpr,
        'circle-radius': 6,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1,
        'circle-opacity': [
          'interpolate', ['linear'], ['zoom'],
          5, 0.45,
          6.5, 0.45,
          7, 0.0,
        ],
        'circle-stroke-opacity': [
          'interpolate', ['linear'], ['zoom'],
          5, 0.6,
          6.5, 0.6,
          7, 0.0,
        ],
      },
    });

    // Click handlers.
    map.on('click', 'clusters', (e) => this._onClusterClick(e));
    map.on('click', 'unclustered-precise',  (e) => this._onPinClick(e));
    map.on('click', 'unclustered-jittered', (e) => this._onPinClick(e));
    map.on('click', 'unclustered-state',    (e) => this._onPinClick(e));

    // Cursor affordance.
    for (const layer of ['clusters', 'unclustered-precise', 'unclustered-jittered', 'unclustered-state']) {
      map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
    }
  }

  private _cssVar(name: string, fallback: string): string {
    if (typeof window === 'undefined') return fallback;
    const v = getComputedStyle(this).getPropertyValue(name).trim();
    return v || fallback;
  }

  // ------------------- data -------------------

  private async _loadStartups(): Promise<void> {
    this._loading = true;
    this._error = '';
    try {
      const input: ListStartupsInput = { limit: 500 };
      if (this.sector) input.sector = [this.sector];
      const out = await api.startups.list(input);
      // Drop rows without coordinates — they cannot render on a map.
      this._startups = out.startups.filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number');
      this._renderPins();
    } catch (err) {
      this._error = (err as Error).message || 'Failed to load startups';
      this._dispatch('full-map:error', { message: this._error });
    } finally {
      this._loading = false;
    }
  }

  private _renderPins(): void {
    if (!this._map || !this._styleReady) return;
    const features = this._startups.map((s) => ({
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [s.lng as number, s.lat as number],
      },
      properties: {
        slug: s.slug,
        name: s.name,
        sector: s.sector,
        // Normalize null → 'precise' so we can match-filter cleanly.
        precision: s.lat_lng_precision == null ? 'precise' : s.lat_lng_precision,
        company_status: s.company_status,
        city: s.city ?? '',
      },
    }));
    const src = this._map.getSource('startups') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData({ type: 'FeatureCollection', features });
    }
    if (this.focusSlug && !this._focusApplied) this._tryFocusSlug();
  }

  // ------------------- click handlers -------------------

  private _onClusterClick(e: maplibregl.MapLayerMouseEvent): void {
    const map = this._map;
    if (!map) return;
    const feature = e.features?.[0];
    if (!feature) return;
    const clusterId = feature.properties?.cluster_id as number | undefined;
    if (clusterId == null) return;
    const src = map.getSource('startups') as maplibregl.GeoJSONSource;
    const point = (feature.geometry as { coordinates: [number, number] }).coordinates;

    src.getClusterExpansionZoom(clusterId).then((zoom) => {
      map.easeTo({ center: point, zoom, duration: 700 });
    }).catch(() => {});

    src.getClusterLeaves(clusterId, 1000, 0).then((leaves) => {
      const summary = this._summarizeLeaves(leaves as unknown as Array<{ properties: Record<string, unknown> }>);
      this._summary = {
        city: summary.topCity || 'Cluster',
        leaves: summary,
        lngLat: point,
      };
      this._dispatch('full-map:cluster-tap', {
        lngLat: point,
        count: summary.count,
        cityHint: summary.topCity,
      });
    }).catch(() => {});
  }

  private _summarizeLeaves(leaves: Array<{ properties: Record<string, unknown> }>): ClusterLeafSummary {
    const sectorCounts = new Map<string, number>();
    const cityCounts = new Map<string, number>();
    let acquisitions = 0;
    for (const leaf of leaves) {
      const p = leaf.properties || {};
      const sector = String(p.sector || 'unknown');
      sectorCounts.set(sector, (sectorCounts.get(sector) || 0) + 1);
      const city = String(p.city || '').trim();
      if (city) cityCounts.set(city, (cityCounts.get(city) || 0) + 1);
      if (String(p.company_status) === 'acquired') acquisitions += 1;
    }
    const sectorMix = Array.from(sectorCounts.entries())
      .map(([sector, count]) => ({ sector, count }))
      .sort((a, b) => b.count - a.count);
    const topCityEntry = Array.from(cityCounts.entries()).sort((a, b) => b[1] - a[1])[0];
    return {
      count: leaves.length,
      sectorMix,
      acquisitions,
      topCity: topCityEntry ? topCityEntry[0] : null,
    };
  }

  private _onPinClick(e: maplibregl.MapLayerMouseEvent): void {
    const map = this._map;
    if (!map) return;
    const feature = e.features?.[0];
    if (!feature) return;
    const slug = feature.properties?.slug as string | undefined;
    if (!slug) return;
    const startup = this._startups.find((s) => s.slug === slug);
    if (!startup) return;
    const lngLat = (feature.geometry as { coordinates: [number, number] }).coordinates;
    this._openPopup(startup, lngLat);
  }

  private _openPopup(startup: Startup, lngLat: [number, number]): void {
    const map = this._map;
    if (!map) return;
    if (this._popup) { this._popup.remove(); this._popup = null; }

    const container = document.createElement('div');
    container.style.padding = '4px';
    container.style.minWidth = '240px';

    const card = document.createElement('hackathon-startup-card');
    card.setAttribute('variant', 'compact');
    (card as unknown as { startup: Startup }).startup = startup;
    container.appendChild(card);

    const link = document.createElement('a');
    link.href = `/directory/companies/${startup.slug}`;
    link.textContent = 'View profile →';
    link.style.display = 'block';
    link.style.padding = '8px 12px';
    link.style.fontSize = '0.85rem';
    link.style.fontWeight = '600';
    link.style.color = 'var(--brand-green, #11df81)';
    link.style.textDecoration = 'none';
    container.appendChild(link);

    // Card emits startup-select on click; also follow that to nav.
    container.addEventListener('startup-select', (e) => {
      const detail = (e as CustomEvent).detail as { slug: string } | null;
      if (detail?.slug) window.location.assign(`/directory/companies/${detail.slug}`);
    });

    this._popup = new maplibregl.Popup({ closeButton: true, closeOnClick: true, offset: 16 })
      .setLngLat(lngLat)
      .setDOMContent(container)
      .addTo(map);

    this._dispatch('full-map:pin-tap', { slug: startup.slug });
  }

  private _closeSummary(): void {
    this._summary = null;
  }

  // ------------------- focus-slug -------------------

  private _tryFocusSlug(): void {
    if (!this.focusSlug || this._focusApplied || !this._map || !this._styleReady) return;
    if (this._startups.length === 0) return;
    const startup = this._startups.find((s) => s.slug === this.focusSlug);
    if (!startup || startup.lng == null || startup.lat == null) {
      this._dispatch('full-map:focus-not-found', { slug: this.focusSlug });
      this._focusApplied = true;
      return;
    }
    const lngLat: [number, number] = [startup.lng, startup.lat];
    this._map.easeTo({ center: lngLat, zoom: Math.max(this._map.getZoom(), 11), duration: 600 });
    // Defer popup until after the move settles slightly so it lands clean.
    setTimeout(() => this._openPopup(startup, lngLat), 650);
    this._focusApplied = true;
  }

  // ------------------- view-change debounced -------------------

  private _scheduleViewChange(): void {
    if (this._viewChangeTimer != null) clearTimeout(this._viewChangeTimer);
    this._viewChangeTimer = window.setTimeout(() => this._emitViewChange(), VIEW_CHANGE_DEBOUNCE_MS);
  }

  private _emitViewChange(): void {
    const map = this._map;
    if (!map) return;
    const c = map.getCenter();
    const b = map.getBounds();
    this._dispatch('view-change', {
      center: [c.lng, c.lat],
      centerAttr: formatCenterAttr([c.lng, c.lat]),
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch(),
      bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
      sector: this.sector,
      focusSlug: this.focusSlug,
    });
  }

  private _applyExternalView(): void {
    const map = this._map;
    if (!map) return;
    const center = parseCenterAttr(this.center);
    if (center) map.setCenter(center);
    if (typeof this.zoom === 'number') map.setZoom(this.zoom);
  }

  // ------------------- presenter mode -------------------

  private _startPresenter(): void {
    this._teardownPresenter();
    if (!this._map) return;
    this._presenterIndex = 0;
    const tick = (): void => {
      if (!this.presenter || !this._map) return;
      const city = CURATED_CITIES[this._presenterIndex % CURATED_CITIES.length];
      this._presenterIndex += 1;
      this._map.flyTo({
        center: [city.lng, city.lat],
        zoom: 10.5,
        duration: PRESENTER_FLY_MS,
        essential: true,
      });
    };
    tick();
    this._presenterTimer = window.setInterval(tick, PRESENTER_DWELL_MS + PRESENTER_FLY_MS);
  }

  private _teardownPresenter(): void {
    if (this._presenterTimer != null) {
      clearInterval(this._presenterTimer);
      this._presenterTimer = null;
    }
    if (this._presenterIdleTimer != null) {
      clearTimeout(this._presenterIdleTimer);
      this._presenterIdleTimer = null;
    }
  }

  private _onUserActivity(): void {
    if (!this.presenter) return;
    this._teardownPresenter();
    this._presenterIdleTimer = window.setTimeout(() => {
      if (this.presenter) this._startPresenter();
    }, PRESENTER_RESTART_AFTER_IDLE_MS);
  }

  // ------------------- events -------------------

  private _dispatch(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  // ------------------- render -------------------

  private _renderSummaryPanel(): TemplateResult | null {
    const s = this._summary;
    if (!s) return null;
    const total = s.leaves.count;
    const top = s.leaves.sectorMix.slice(0, 3);
    const dominant = top[0]?.sector || '';
    return html`
      <div class="summary-panel" role="region" aria-label="Cluster summary">
        <button class="close" @click=${() => this._closeSummary()} aria-label="Close summary">×</button>
        <h3>${s.city}</h3>
        <p class="meta">
          ${total} ${total === 1 ? 'company' : 'companies'}${dominant ? `, mostly ${dominant.replace(/-/g, ' ')}` : ''}${s.leaves.acquisitions > 0 ? `, ${s.leaves.acquisitions} ${s.leaves.acquisitions === 1 ? 'acquisition' : 'acquisitions'}` : ''}.
        </p>
        <div class="sector-mix" aria-label="Sector breakdown">
          ${top.map((m) => html`
            <span class="sector-chip">
              <span class="sector-dot" style="background:${SECTOR_HEX[m.sector] ?? SECTOR_DEFAULT}"></span>
              ${m.sector.replace(/-/g, ' ')} · ${m.count}
            </span>
          `)}
        </div>
      </div>
    `;
  }

  private _renderSrPinList(): TemplateResult {
    return html`
      <div class="sr-pin-list" tabindex="0" role="region" aria-label="Startups on map (keyboard accessible list)">
        <h4>Startups on map</h4>
        <ul>
          ${this._startups.slice(0, 250).map((s) => html`
            <li>
              <a href="/directory/companies/${s.slug}">${s.name}</a>
              ${s.sector ? html` — ${s.sector.replace(/-/g, ' ')}` : ''}
              ${s.city ? html` — ${s.city}` : ''}
            </li>
          `)}
        </ul>
      </div>
    `;
  }

  render(): TemplateResult {
    return html`
      <div class="map" role="application" aria-label="Map of Utah startups"></div>
      ${this._loading ? html`<div class="loading">Loading map…</div>` : ''}
      ${this._error ? html`<div class="error">${this._error}</div>` : ''}
      ${this._renderSummaryPanel()}
      ${this._renderSrPinList()}
    `;
  }
}

customElements.define('full-map', FullMap);
