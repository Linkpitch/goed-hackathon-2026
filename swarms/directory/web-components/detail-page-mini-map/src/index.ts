import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import maplibregl from 'maplibre-gl';
// Bun's CSS-as-text import. The string is inlined into the bundle so we can
// inject MapLibre's stylesheet into the shadow root (its controls and
// popups need this CSS to render correctly).
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — bun resolves CSS imports as string text
import maplibreCss from 'maplibre-gl/dist/maplibre-gl.css' with { type: 'text' };

/**
 * <detail-page-mini-map>
 *
 * Small map embedded on a startup detail page. One pin, no clustering,
 * no directions, no street view. Honors `lat_lng_precision` from the
 * `/hackathon/startup` data model:
 *
 *   - `precision === null`             — render normal pin (precise).
 *   - `precision === 'city-jittered'`  — render faded pin plus a 600m
 *                                         semi-transparent radius circle,
 *                                         show "Approximate location" caption.
 *   - `precision === 'state-fallback'` — DO NOT render the map. Show a
 *                                         "Location not available" placeholder.
 *                                         (Don't drop a pin in downtown SLC
 *                                         for a company that isn't there.)
 *   - lat or lng missing               — same as state-fallback.
 *
 * Map library: MapLibre GL JS with the OpenFreeMap dark style. All three
 * Directory map components (full-map, mini-map-embed, detail-page-mini-map)
 * agree on the same library — see /hackathon/directory/map-goals-doc for
 * the binding decision.
 */

type LatLngPrecision = null | 'city-jittered' | 'state-fallback';

const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';

// 600m radius circle approximating the city-jitter scale. Drawn as a
// thin GeoJSON polygon (degree-ish ring) — fine at this zoom level.
const APPROX_RADIUS_METERS = 600;

export class DetailPageMiniMap extends LitElement {
  static properties = {
    lat:       { type: Number },
    lng:       { type: Number },
    precision: { type: String },
  };

  declare lat: number | null;
  declare lng: number | null;
  declare precision: LatLngPrecision;

  // Internal state — not reactive (the map manages its own DOM).
  private _map: maplibregl.Map | null = null;
  private _marker: maplibregl.Marker | null = null;
  private _maplibreStyleInjected = false;

  constructor() {
    super();
    this.lat = null;
    this.lng = null;
    this.precision = null;
  }

  static styles = css`
    :host {
      --detail-page-mini-map-height:                  220px;
      --detail-page-mini-map-radius:                  12px;
      --detail-page-mini-map-border-color:            var(--border, #374355);
      --detail-page-mini-map-border:                  1px solid var(--detail-page-mini-map-border-color);
      --detail-page-mini-map-bg:                      var(--bg-elevated, #2f3d5a);
      --detail-page-mini-map-pin-color:               var(--brand-green, #11df81);
      --detail-page-mini-map-pin-color-imprecise:     #A3F0AE;
      --detail-page-mini-map-pin-opacity-imprecise:   0.75;
      --detail-page-mini-map-circle-fill:             rgba(17, 223, 129, 0.18);
      --detail-page-mini-map-circle-stroke:           rgba(17, 223, 129, 0.55);
      --detail-page-mini-map-fallback-bg:             var(--bg-elevated, #2f3d5a);
      --detail-page-mini-map-fallback-color:          var(--text-muted, #a8b2d1);
      --detail-page-mini-map-caption-color:           var(--text-muted, #a8b2d1);
      --detail-page-mini-map-caption-size:            0.8125rem;

      display: block;
      width: 100%;
    }

    .root {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .map {
      position: relative;
      width: 100%;
      height: var(--detail-page-mini-map-height);
      border: var(--detail-page-mini-map-border);
      border-radius: var(--detail-page-mini-map-radius);
      background: var(--detail-page-mini-map-bg);
      overflow: hidden;
    }

    .fallback {
      width: 100%;
      height: var(--detail-page-mini-map-height);
      border: var(--detail-page-mini-map-border);
      border-radius: var(--detail-page-mini-map-radius);
      background: var(--detail-page-mini-map-fallback-bg);
      color: var(--detail-page-mini-map-fallback-color);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.9rem;
      font-style: italic;
      text-align: center;
      padding: 16px;
      box-sizing: border-box;
    }

    .caption {
      margin: 0;
      color: var(--detail-page-mini-map-caption-color);
      font-size: var(--detail-page-mini-map-caption-size);
      font-style: italic;
    }

    /* Custom pin marker — a circle with a small drop tail. */
    .pin {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: var(--detail-page-mini-map-pin-color);
      border: 3px solid #ffffff;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
      box-sizing: content-box;
    }

    .pin--imprecise {
      background: var(--detail-page-mini-map-pin-color-imprecise);
      opacity: var(--detail-page-mini-map-pin-opacity-imprecise);
      border-color: rgba(255, 255, 255, 0.7);
    }
  `;

  connectedCallback(): void {
    super.connectedCallback();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._teardownMap();
  }

  updated(changedProps: Map<string, unknown>): void {
    if (
      changedProps.has('lat') ||
      changedProps.has('lng') ||
      changedProps.has('precision')
    ) {
      this._refreshMap();
    }
  }

  // ----------------------------------------------------------
  // Shadow-DOM CSS injection for MapLibre
  // ----------------------------------------------------------

  private _ensureMaplibreStyle(): void {
    if (this._maplibreStyleInjected) return;
    const root = this.renderRoot as ShadowRoot;
    const style = document.createElement('style');
    style.textContent = String(maplibreCss);
    root.appendChild(style);
    this._maplibreStyleInjected = true;
  }

  // ----------------------------------------------------------
  // Map lifecycle
  // ----------------------------------------------------------

  private _shouldRenderMap(): boolean {
    if (this.precision === 'state-fallback') return false;
    if (this.lat == null || this.lng == null) return false;
    if (!Number.isFinite(this.lat) || !Number.isFinite(this.lng)) return false;
    return true;
  }

  private _refreshMap(): void {
    if (!this._shouldRenderMap()) {
      this._teardownMap();
      return;
    }

    const container = this.renderRoot.querySelector('.map') as HTMLElement | null;
    if (!container) {
      // Wait one tick for the template to flush.
      queueMicrotask(() => this._refreshMap());
      return;
    }

    this._ensureMaplibreStyle();

    const lat = this.lat as number;
    const lng = this.lng as number;
    const isImprecise = this.precision === 'city-jittered';

    // (Re-)create the map fresh whenever inputs change. A detail page
    // never has more than one of these visible, so the cost is fine.
    this._teardownMap();

    const map = new maplibregl.Map({
      container,
      style: OPENFREEMAP_STYLE_URL,
      center: [lng, lat],
      zoom: isImprecise ? 11 : 13,
      attributionControl: { compact: true },
      cooperativeGestures: false,
      // Detail page: keep it static-ish. Users can pan/zoom but we don't
      // expose any of MapLibre's chrome beyond zoom +/-.
      pitchWithRotate: false,
      dragRotate: false,
      touchZoomRotate: true,
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false, showZoom: true }),
      'bottom-right',
    );

    map.on('load', () => {
      // 600m radius circle for city-jittered records. Drawn beneath the pin
      // so the pin remains the focal point.
      if (isImprecise) {
        const polygon = this._radiusPolygon(lng, lat, APPROX_RADIUS_METERS);
        const computed = getComputedStyle(this);
        const fill = computed
          .getPropertyValue('--detail-page-mini-map-circle-fill')
          .trim() || 'rgba(17, 223, 129, 0.18)';
        const stroke = computed
          .getPropertyValue('--detail-page-mini-map-circle-stroke')
          .trim() || 'rgba(17, 223, 129, 0.55)';

        map.addSource('approx-radius', {
          type: 'geojson',
          data: {
            type: 'Feature',
            geometry: { type: 'Polygon', coordinates: [polygon] },
            properties: {},
          },
        });
        map.addLayer({
          id: 'approx-radius-fill',
          type: 'fill',
          source: 'approx-radius',
          paint: { 'fill-color': fill },
        });
        map.addLayer({
          id: 'approx-radius-stroke',
          type: 'line',
          source: 'approx-radius',
          paint: { 'line-color': stroke, 'line-width': 1.5 },
        });
      }
    });

    // Pin via a custom HTMLElement so we can theme it through CSS vars.
    const pinEl = document.createElement('div');
    pinEl.className = isImprecise ? 'pin pin--imprecise' : 'pin';
    pinEl.setAttribute('role', 'img');
    pinEl.setAttribute(
      'aria-label',
      isImprecise ? 'Approximate company location' : 'Company location',
    );

    const marker = new maplibregl.Marker({ element: pinEl, anchor: 'center' })
      .setLngLat([lng, lat])
      .addTo(map);

    this._map = map;
    this._marker = marker;
  }

  private _teardownMap(): void {
    if (this._marker) {
      this._marker.remove();
      this._marker = null;
    }
    if (this._map) {
      this._map.remove();
      this._map = null;
    }
  }

  /**
   * Build a 64-vertex polygon ring approximating a circle of `radiusMeters`
   * around (lng, lat). Cheap enough at this scale; we don't need turf.
   */
  private _radiusPolygon(lng: number, lat: number, radiusMeters: number): number[][] {
    const points: number[][] = [];
    const earthRadius = 6378137; // meters
    const dLat = (radiusMeters / earthRadius) * (180 / Math.PI);
    const dLng =
      (radiusMeters / (earthRadius * Math.cos((lat * Math.PI) / 180))) * (180 / Math.PI);
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const theta = (i / steps) * 2 * Math.PI;
      points.push([lng + dLng * Math.cos(theta), lat + dLat * Math.sin(theta)]);
    }
    return points;
  }

  // ----------------------------------------------------------
  // Render
  // ----------------------------------------------------------

  render() {
    const showMap = this._shouldRenderMap();

    if (!showMap) {
      return html`
        <div class="root">
          <div class="fallback" role="status">Location not available</div>
        </div>
      `;
    }

    const isImprecise = this.precision === 'city-jittered';
    return html`
      <div class="root">
        <div class="map" aria-label="Company location map"></div>
        ${isImprecise
          ? html`<p class="caption">Approximate location</p>`
          : nothing}
      </div>
    `;
  }
}

customElements.define('detail-page-mini-map', DetailPageMiniMap);
