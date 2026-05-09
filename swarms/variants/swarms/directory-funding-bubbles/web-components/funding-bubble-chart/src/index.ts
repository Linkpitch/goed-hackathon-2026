import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import {
  forceSimulation,
  forceManyBody,
  forceCollide,
  forceX,
  forceY,
  type Simulation,
  type SimulationNodeDatum,
} from 'd3-force';
import { scaleSqrt } from 'd3-scale';

/**
 * <funding-bubble-chart>
 *
 * D3 force-simulation bubble chart of the startup directory. Each startup
 * is one circle, sized by `funding_total_usd` (area-proportional via a sqrt
 * scale on radius) and colored by the seven-value sector enum from the
 * /hackathon/startup data model.
 *
 * Hover  → reveals a tooltip with name + raised.
 * Click  → emits `bubble-click` with `{ startup_id }`.
 * Empty  → renders an inline message ("No funded startups in this filter.")
 *          when `startups` is empty or every funding value is null.
 *
 * The component owns a single d3-force simulation and re-renders on each
 * tick. It auto-sizes to its container via ResizeObserver.
 */

interface StartupInput {
  id?: string;
  name?: string;
  sector?: string;
  funding_total_usd?: number | null;
  // Other startup fields are ignored — we only need these four. Allow them
  // through so callers can pass full Startup objects without filtering.
  [key: string]: unknown;
}

interface BubbleNode extends SimulationNodeDatum {
  id: string;
  name: string;
  sector: string;
  funding: number | null;
  r: number;
  color: string;
  // SimulationNodeDatum supplies x, y, vx, vy as optional numbers.
}

// The seven sectors, with brand-derived hues. Picked to be:
//   - distinguishable on the dark hackathon background
//   - tasteful next to --brand-green / --accent-amber
//   - readable when bubbles overlap edges
//
// b2b-software anchors the brand-green hue (it's the largest sector by far,
// so the chart reads as predominantly green — Startup State on-brand).
// fintech uses the amber accent. The other five are spread across the wheel
// at consistent saturation/lightness so no sector overpowers the others.
const SECTOR_COLORS: Record<string, string> = {
  'b2b-software':  '#11df81', // brand green
  'bio-medtech':   '#7dd3fc', // sky cyan
  'consumer':      '#f472b6', // rose pink
  'energy':        '#facc15', // sun yellow
  'fintech':       '#e5a11a', // amber accent
  'marketplaces':  '#a78bfa', // violet
  'security':      '#f87171', // coral red
};
const SECTOR_FALLBACK = '#a8b2d1'; // text-muted

export class FundingBubbleChart extends LitElement {
  static properties = {
    startups:  { type: Array },
    minRadius: { type: Number, attribute: 'min-radius' },
    maxRadius: { type: Number, attribute: 'max-radius' },
    // Internal reactive state — drives re-renders on each force tick / resize.
    _tick:      { type: Number, state: true },
    _width:     { type: Number, state: true },
    _height:    { type: Number, state: true },
    _hoveredId: { type: String, state: true },
  };

  declare startups: StartupInput[];
  declare minRadius: number;
  declare maxRadius: number;
  declare _tick: number;
  declare _width: number;
  declare _height: number;
  declare _hoveredId: string;

  // Non-reactive instance fields — set in constructor for bun compat.
  private _nodes: BubbleNode[];
  private _sim: Simulation<BubbleNode, undefined> | null;
  private _resizeObserver: ResizeObserver | null;
  private _tooltip: { x: number; y: number; node: BubbleNode | null };

  constructor() {
    super();
    this.startups = [];
    this.minRadius = 4;
    this.maxRadius = 60;
    this._tick = 0;
    this._width = 0;
    this._height = 0;
    this._hoveredId = '';
    this._nodes = [];
    this._sim = null;
    this._resizeObserver = null;
    this._tooltip = { x: 0, y: 0, node: null };
  }

  static styles = css`
    :host {
      /* Theming surface — every visual value flows through here. */
      --funding-bubble-chart-bg:                transparent;
      --funding-bubble-chart-text:              var(--text, #ffffff);
      --funding-bubble-chart-text-muted:        var(--text-muted, #a8b2d1);
      --funding-bubble-chart-font-family:       var(
        --font-family-base,
        system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif
      );

      --funding-bubble-chart-bubble-stroke:        rgba(255, 255, 255, 0.12);
      --funding-bubble-chart-bubble-stroke-width:  1px;
      --funding-bubble-chart-bubble-opacity:       0.92;
      --funding-bubble-chart-bubble-hover-stroke:  #ffffff;
      --funding-bubble-chart-bubble-hover-stroke-width: 2px;
      --funding-bubble-chart-bubble-dim-opacity:   0.35;

      --funding-bubble-chart-tooltip-bg:           var(--bg-elevated, #2f3d5a);
      --funding-bubble-chart-tooltip-border:       1px solid var(--border, #374355);
      --funding-bubble-chart-tooltip-radius:       8px;
      --funding-bubble-chart-tooltip-padding:      10px 14px;
      --funding-bubble-chart-tooltip-shadow:       0 12px 32px -16px rgba(0, 0, 0, 0.6);
      --funding-bubble-chart-tooltip-name-size:    0.95rem;
      --funding-bubble-chart-tooltip-name-weight:  700;
      --funding-bubble-chart-tooltip-raised-color: var(--brand-green, #11df81);
      --funding-bubble-chart-tooltip-raised-size:  0.85rem;
      --funding-bubble-chart-tooltip-sector-color: var(--text-muted, #a8b2d1);
      --funding-bubble-chart-tooltip-sector-size:  0.7rem;

      --funding-bubble-chart-empty-color:          var(--text-muted, #a8b2d1);
      --funding-bubble-chart-empty-size:           0.95rem;

      display: block;
      position: relative;
      width: 100%;
      height: 100%;
      min-height: 280px;
      background: var(--funding-bubble-chart-bg);
      font-family: var(--funding-bubble-chart-font-family);
      color: var(--funding-bubble-chart-text);
    }

    .root {
      position: relative;
      width: 100%;
      height: 100%;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    .bubble {
      cursor: pointer;
      transition: stroke 120ms ease, stroke-width 120ms ease, opacity 120ms ease;
      stroke: var(--funding-bubble-chart-bubble-stroke);
      stroke-width: var(--funding-bubble-chart-bubble-stroke-width);
      opacity: var(--funding-bubble-chart-bubble-opacity);
    }
    .bubble:focus {
      outline: none;
    }
    .bubble:focus-visible {
      stroke: var(--funding-bubble-chart-bubble-hover-stroke);
      stroke-width: var(--funding-bubble-chart-bubble-hover-stroke-width);
    }

    /* Dim siblings while one bubble is hovered. */
    .root.has-hover .bubble {
      opacity: var(--funding-bubble-chart-bubble-dim-opacity);
    }
    .root.has-hover .bubble--hovered {
      opacity: 1;
      stroke: var(--funding-bubble-chart-bubble-hover-stroke);
      stroke-width: var(--funding-bubble-chart-bubble-hover-stroke-width);
    }

    .tooltip {
      position: absolute;
      pointer-events: none;
      background: var(--funding-bubble-chart-tooltip-bg);
      border: var(--funding-bubble-chart-tooltip-border);
      border-radius: var(--funding-bubble-chart-tooltip-radius);
      padding: var(--funding-bubble-chart-tooltip-padding);
      box-shadow: var(--funding-bubble-chart-tooltip-shadow);
      transform: translate(-50%, -110%);
      white-space: nowrap;
      z-index: 2;
    }
    .tooltip__name {
      font-size: var(--funding-bubble-chart-tooltip-name-size);
      font-weight: var(--funding-bubble-chart-tooltip-name-weight);
      color: var(--funding-bubble-chart-text);
      line-height: 1.2;
    }
    .tooltip__raised {
      margin-top: 4px;
      font-size: var(--funding-bubble-chart-tooltip-raised-size);
      font-weight: 700;
      color: var(--funding-bubble-chart-tooltip-raised-color);
      letter-spacing: 0.02em;
    }
    .tooltip__raised--unfunded {
      color: var(--funding-bubble-chart-text-muted);
      font-weight: 600;
    }
    .tooltip__sector {
      margin-top: 2px;
      font-size: var(--funding-bubble-chart-tooltip-sector-size);
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--funding-bubble-chart-tooltip-sector-color);
    }

    .empty {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--funding-bubble-chart-empty-color);
      font-size: var(--funding-bubble-chart-empty-size);
      font-style: italic;
      padding: 16px;
      text-align: center;
    }
  `;

  // ------------------------------------------------------------------ lifecycle

  connectedCallback() {
    super.connectedCallback();
    // ResizeObserver gives us the live container dimensions so the chart
    // grows / shrinks with its parent without the page having to drive it.
    this._resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        const w = Math.floor(width);
        const h = Math.floor(height);
        if (w !== this._width || h !== this._height) {
          this._width = w;
          this._height = h;
          this._reseatSimulation();
        }
      }
    });
    this._resizeObserver.observe(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._sim) {
      this._sim.stop();
      this._sim = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
  }

  updated(changedProperties: Map<string, unknown>) {
    if (
      changedProperties.has('startups') ||
      changedProperties.has('minRadius') ||
      changedProperties.has('maxRadius')
    ) {
      this._rebuildSimulation();
    }
  }

  // ------------------------------------------------------------------ simulation

  /** Rebuild from scratch — new node set, fresh scale, fresh forces. */
  private _rebuildSimulation(): void {
    if (this._sim) {
      this._sim.stop();
      this._sim = null;
    }
    const startups = Array.isArray(this.startups) ? this.startups : [];
    if (startups.length === 0) {
      this._nodes = [];
      this._tick = this._tick + 1;
      return;
    }

    // Determine funding extent across the *funded* subset. We scale on the
    // funded subset so the bubble sizes use the full [minRadius, maxRadius]
    // range — unfunded entries collapse to minRadius regardless.
    const funded: number[] = [];
    for (const s of startups) {
      const v = s?.funding_total_usd;
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        funded.push(v);
      }
    }

    const minR = Math.max(1, Number(this.minRadius) || 4);
    const maxR = Math.max(minR, Number(this.maxRadius) || 60);

    let radiusFor: (v: number | null | undefined) => number;
    if (funded.length === 0) {
      // No funding at all — every bubble is minR. The page also handles
      // its own empty state, but we want the chart to be safe in isolation.
      radiusFor = () => minR;
    } else {
      const fundingMax = Math.max(...funded);
      // sqrt scale on funding → radius keeps area linear in funding, so a
      // $200M bubble has 1000× the *area* (not 1000× the radius) of a $200K
      // bubble. Domain starts at 0 so an arbitrarily small funding amount
      // still maps to (effectively) minR rather than going below it.
      const scale = scaleSqrt()
        .domain([0, fundingMax])
        .range([minR, maxR])
        .clamp(true);
      radiusFor = (v) => {
        if (v == null || !Number.isFinite(v) || v <= 0) return minR;
        return scale(v);
      };
    }

    const nodes: BubbleNode[] = startups.map((s, i) => {
      const id = String(s?.id ?? `startup-${i}`);
      const name = String(s?.name ?? 'Unknown');
      const sector = String(s?.sector ?? '');
      const funding =
        typeof s?.funding_total_usd === 'number' &&
        Number.isFinite(s.funding_total_usd as number)
          ? (s.funding_total_usd as number)
          : null;
      const r = radiusFor(funding);
      const color = SECTOR_COLORS[sector] ?? SECTOR_FALLBACK;
      // Seed positions in a tight ring around center so the simulation
      // unfolds outward smoothly rather than lurching from (0,0).
      const cx = (this._width || 600) / 2;
      const cy = (this._height || 400) / 2;
      const angle = (i / Math.max(1, startups.length)) * Math.PI * 2;
      const seed = Math.min(40, Math.max(this.maxRadius, 20));
      return {
        id,
        name,
        sector,
        funding,
        r,
        color,
        x: cx + Math.cos(angle) * seed,
        y: cy + Math.sin(angle) * seed,
      };
    });

    this._nodes = nodes;
    this._spinSimulation();
  }

  /** Start (or restart) the running simulation against the current width/height. */
  private _spinSimulation(): void {
    if (!this._nodes.length) return;
    const w = this._width || 600;
    const h = this._height || 400;

    const sim = forceSimulation<BubbleNode>(this._nodes)
      // Mild repulsion — keeps small bubbles from being completely
      // hidden behind giant ones once collide settles.
      .force('charge', forceManyBody<BubbleNode>().strength(-6))
      // Gravity toward center along each axis — independent X/Y so the
      // sim relaxes into whatever aspect ratio the container has.
      .force('x', forceX<BubbleNode>(w / 2).strength(0.06))
      .force('y', forceY<BubbleNode>(h / 2).strength(0.08))
      // Collision is the workhorse: bubbles physically separate based
      // on radius. The +1 padding keeps stroke from clipping siblings.
      .force(
        'collide',
        forceCollide<BubbleNode>().radius((d) => d.r + 1).strength(0.92).iterations(2)
      )
      // Slow alpha decay → a longer, smoother entrance animation.
      .alpha(1)
      .alphaDecay(0.025)
      .velocityDecay(0.32)
      .on('tick', () => {
        this._tick = this._tick + 1;
      });

    this._sim = sim;
  }

  /**
   * Re-center forces and gently "bump" the running simulation when the
   * container resizes. We don't rebuild nodes — just retarget the X/Y
   * forces and reheat alpha so things slide into place.
   */
  private _reseatSimulation(): void {
    if (!this._sim) return;
    const w = this._width || 600;
    const h = this._height || 400;
    const fx = this._sim.force('x') as ReturnType<typeof forceX<BubbleNode>> | null;
    const fy = this._sim.force('y') as ReturnType<typeof forceY<BubbleNode>> | null;
    if (fx && typeof fx.x === 'function') fx.x(w / 2);
    if (fy && typeof fy.y === 'function') fy.y(h / 2);
    this._sim.alpha(0.35).restart();
  }

  // ------------------------------------------------------------------ events

  private _onBubbleEnter(node: BubbleNode, evt: PointerEvent | FocusEvent): void {
    this._hoveredId = node.id;
    // Position the tooltip relative to the host's bounding box so the
    // SVG's internal transforms don't matter.
    const rect = this.getBoundingClientRect();
    let x = (node.x ?? 0);
    let y = (node.y ?? 0);
    if (evt && 'clientX' in evt && 'clientY' in evt && evt.clientX != null) {
      x = evt.clientX - rect.left;
      y = evt.clientY - rect.top;
    }
    this._tooltip = { x, y: y - node.r, node };
    this.requestUpdate();
  }

  private _onBubbleMove(node: BubbleNode, evt: PointerEvent): void {
    if (this._hoveredId !== node.id) return;
    const rect = this.getBoundingClientRect();
    this._tooltip = {
      x: evt.clientX - rect.left,
      y: evt.clientY - rect.top - node.r - 4,
      node,
    };
    this.requestUpdate();
  }

  private _onBubbleLeave(node: BubbleNode): void {
    if (this._hoveredId === node.id) {
      this._hoveredId = '';
      this._tooltip = { x: 0, y: 0, node: null };
    }
  }

  private _onBubbleClick(node: BubbleNode): void {
    this.dispatchEvent(
      new CustomEvent('bubble-click', {
        detail: { startup_id: node.id },
        bubbles: true,
        composed: true,
      })
    );
  }

  private _onBubbleKeydown(node: BubbleNode, evt: KeyboardEvent): void {
    if (evt.key === 'Enter' || evt.key === ' ') {
      evt.preventDefault();
      this._onBubbleClick(node);
    }
  }

  // ------------------------------------------------------------------ formatting

  private _formatRaised(v: number | null | undefined): string {
    if (v == null || !Number.isFinite(v) || v <= 0) return 'No funding raised';
    if (v >= 1_000_000_000) {
      const b = v / 1_000_000_000;
      const str = Number.isInteger(Math.round(b * 10) / 10)
        ? (Math.round(b)).toFixed(0)
        : (Math.round(b * 10) / 10).toFixed(1);
      return `$${str}B raised`;
    }
    if (v >= 1_000_000) {
      const m = v / 1_000_000;
      const rounded = Math.round(m * 10) / 10;
      const str = Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1);
      return `$${str}M raised`;
    }
    if (v >= 1_000) {
      return `$${Math.round(v / 1_000)}K raised`;
    }
    return `$${Math.round(v)} raised`;
  }

  // ------------------------------------------------------------------ render

  private _isEmpty(): boolean {
    if (!Array.isArray(this.startups) || this.startups.length === 0) return true;
    // The spec also asks us to handle the "all funding values are null"
    // case as empty. We render an inline message rather than a full chart
    // of identically-sized bubbles.
    for (const s of this.startups) {
      const v = s?.funding_total_usd;
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) return false;
    }
    return true;
  }

  render() {
    if (this._isEmpty()) {
      return html`
        <div class="root">
          <div class="empty" role="status">
            No funded startups in this filter.
          </div>
        </div>
      `;
    }

    const w = this._width || 600;
    const h = this._height || 400;
    const hovered = this._hoveredId;
    const tooltip = this._tooltip;

    return html`
      <div class="root ${hovered ? 'has-hover' : ''}">
        <svg
          viewBox="0 0 ${w} ${h}"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Bubble chart of startups by funding total"
        >
          ${this._nodes.map((node) => html`
            <circle
              class="bubble ${node.id === hovered ? 'bubble--hovered' : ''}"
              data-id=${node.id}
              cx=${node.x ?? 0}
              cy=${node.y ?? 0}
              r=${node.r}
              fill=${node.color}
              tabindex="0"
              role="button"
              aria-label=${`${node.name}, ${this._formatRaised(node.funding)}`}
              @pointerenter=${(e: PointerEvent) => this._onBubbleEnter(node, e)}
              @pointermove=${(e: PointerEvent) => this._onBubbleMove(node, e)}
              @pointerleave=${() => this._onBubbleLeave(node)}
              @focus=${(e: FocusEvent) => this._onBubbleEnter(node, e)}
              @blur=${() => this._onBubbleLeave(node)}
              @click=${() => this._onBubbleClick(node)}
              @keydown=${(e: KeyboardEvent) => this._onBubbleKeydown(node, e)}
            >
              <title>${node.name} — ${this._formatRaised(node.funding)}</title>
            </circle>
          `)}
        </svg>
        ${tooltip.node
          ? html`
              <div
                class="tooltip"
                style="left: ${tooltip.x}px; top: ${tooltip.y}px;"
                role="tooltip"
              >
                <div class="tooltip__name">${tooltip.node.name}</div>
                <div
                  class="tooltip__raised ${tooltip.node.funding == null || tooltip.node.funding <= 0
                    ? 'tooltip__raised--unfunded'
                    : ''}"
                >
                  ${this._formatRaised(tooltip.node.funding)}
                </div>
                ${tooltip.node.sector
                  ? html`<div class="tooltip__sector">${tooltip.node.sector}</div>`
                  : nothing}
              </div>
            `
          : nothing}
      </div>
    `;
  }
}

customElements.define('funding-bubble-chart', FundingBubbleChart);
