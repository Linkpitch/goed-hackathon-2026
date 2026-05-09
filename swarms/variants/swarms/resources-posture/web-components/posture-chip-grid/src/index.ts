import { LitElement, html, css } from 'alera--shared-js--lit';

/**
 * <posture-chip-grid>
 *
 * Five tall, breathable, single-select identity-by-posture chips for the
 * resources-posture variant. Renders the four primary postures (Just
 * Starting / Growing / Raising / Scaling) as a vertical stack, then an
 * `──── or ────` divider, then "Just Exploring" as a peer chip — exactly
 * as sketched in the variant brief
 * (../resources-plan/brainstorming/the-plan.md, "Above the fold" section).
 *
 * Each chip has a bold title-case label (the vibe) and a one-line subhead
 * (the contract — what that posture means).
 *
 * Selection model:
 *   - Single-select. Tap a chip to select it.
 *   - Tapping the same chip is a no-op (does NOT deselect).
 *   - `value === null` means no explicit selection. The component renders
 *     no active fill in this state — the page treats null as the implicit
 *     "Just Exploring" default but the user hasn't confirmed it yet.
 *
 * Emits:
 *   - `posture-change` on selection change. detail: { value: <key> }
 *
 * No slots — the chip set is the design, not configurable.
 */

interface Posture {
  key: string;
  label: string;
  subhead: string;
}

const POSTURES: Posture[] = [
  { key: 'just-starting', label: 'Just Starting', subhead: 'Idea-stage, entity formation, business basics' },
  { key: 'growing',       label: 'Growing',       subhead: 'Customers, hiring, working capital' },
  { key: 'raising',       label: 'Raising',       subhead: 'Equity, investors, accelerators' },
  { key: 'scaling',       label: 'Scaling',       subhead: 'Late-stage, exports, growth capital' },
];

const EXPLORING: Posture = {
  key: 'just-exploring',
  label: 'Just Exploring',
  subhead: "Show me what's out there",
};

export class PostureChipGrid extends LitElement {
  static properties = {
    value: { type: String, reflect: true },
  };

  declare value: string | null;

  constructor() {
    super();
    this.value = null;
  }

  static styles = css`
    :host {
      /* ── Theming surface (token first, hex fallback) ───────────────── */
      --posture-chip-grid-bg-deep:        var(--bg, #0d192d);
      --posture-chip-grid-text:           var(--text, #ffffff);
      --posture-chip-grid-text-muted:     var(--text-muted, #a8b2d1);
      --posture-chip-grid-brand:          var(--brand-green, #11df81);
      --posture-chip-grid-brand-light:    var(--brand-green-light, #a3f0ae);
      --posture-chip-grid-brand-dark:     var(--brand-green-dark, #04813e);
      --posture-chip-grid-border-color:   var(--border, #374355);

      /* Layout */
      --posture-chip-grid-max-width:      640px;
      --posture-chip-grid-gap:            16px;

      /* Chip */
      --posture-chip-grid-chip-radius:    24px;
      --posture-chip-grid-chip-border:    2px solid var(--posture-chip-grid-brand);
      --posture-chip-grid-chip-padding:   clamp(20px, 3.2vw, 28px) clamp(20px, 3.6vw, 32px);
      --posture-chip-grid-chip-gap:       6px;

      --posture-chip-grid-label-size:     clamp(1.25rem, 3vw, 1.5rem);
      --posture-chip-grid-subhead-size:   1rem;

      /* Active state */
      --posture-chip-grid-chip-active-bg:        var(--posture-chip-grid-brand);
      --posture-chip-grid-chip-active-label:     var(--posture-chip-grid-bg-deep);
      --posture-chip-grid-chip-active-subhead:   var(--posture-chip-grid-brand-dark);

      /* Focus ring */
      --posture-chip-grid-focus-ring:     3px solid rgba(17, 223, 129, 0.45);
      --posture-chip-grid-focus-offset:   2px;

      display: block;
      color: var(--posture-chip-grid-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
    }

    .grid {
      display: flex;
      flex-direction: column;
      gap: var(--posture-chip-grid-gap);
      width: 100%;
      max-width: var(--posture-chip-grid-max-width);
      margin-left: auto;
      margin-right: auto;
    }

    .chip {
      appearance: none;
      width: 100%;
      box-sizing: border-box;
      cursor: pointer;
      text-align: left;
      font: inherit;
      color: var(--posture-chip-grid-text);
      background: transparent;
      border: var(--posture-chip-grid-chip-border);
      border-radius: var(--posture-chip-grid-chip-radius);
      padding: var(--posture-chip-grid-chip-padding);
      display: flex;
      flex-direction: column;
      gap: var(--posture-chip-grid-chip-gap);
      transition:
        background-color 160ms ease,
        border-color 160ms ease,
        color 160ms ease,
        transform 160ms ease,
        box-shadow 160ms ease;
    }

    .chip:hover {
      border-color: var(--posture-chip-grid-brand-light);
      transform: translateY(-1px);
      box-shadow: 0 6px 18px rgba(17, 223, 129, 0.12);
    }

    .chip:focus-visible {
      outline: var(--posture-chip-grid-focus-ring);
      outline-offset: var(--posture-chip-grid-focus-offset);
    }

    .chip--active {
      background-color: var(--posture-chip-grid-chip-active-bg);
      border-color: var(--posture-chip-grid-chip-active-bg);
      color: var(--posture-chip-grid-chip-active-label);
    }

    .chip--active:hover {
      /* keep the active fill on hover; no lift to avoid jitter on re-tap */
      transform: none;
      box-shadow: 0 6px 18px rgba(17, 223, 129, 0.22);
    }

    .chip__label {
      font-size: var(--posture-chip-grid-label-size);
      font-weight: 700;
      line-height: 1.15;
      letter-spacing: -0.01em;
      color: inherit;
    }

    .chip__subhead {
      font-size: var(--posture-chip-grid-subhead-size);
      line-height: 1.4;
      color: var(--posture-chip-grid-text-muted);
    }

    .chip--active .chip__subhead {
      color: var(--posture-chip-grid-chip-active-subhead);
      font-weight: 600;
    }

    /* ── "or" divider ────────────────────────────────────────────────── */
    .divider {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 4px 0;
      color: var(--posture-chip-grid-text-muted);
    }

    .divider__line {
      flex: 1;
      height: 1px;
      background: var(--posture-chip-grid-border-color);
    }

    .divider__or {
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
    }

    /* ── Desktop refinements ─────────────────────────────────────────── */
    @media (min-width: 720px) {
      :host {
        --posture-chip-grid-gap:          20px;
        --posture-chip-grid-chip-padding: 32px 36px;
        --posture-chip-grid-label-size:   1.5rem;
      }
    }
  `;

  private _select(key: string): void {
    if (this.value === key) return;       // single-select; same chip is a no-op
    this.value = key;
    this.dispatchEvent(new CustomEvent('posture-change', {
      detail: { value: key },
      bubbles: true,
      composed: true,
    }));
  }

  private _renderChip(p: Posture) {
    const active = this.value === p.key;
    return html`
      <button
        type="button"
        class=${'chip' + (active ? ' chip--active' : '')}
        role="radio"
        aria-checked=${active ? 'true' : 'false'}
        data-posture=${p.key}
        @click=${() => this._select(p.key)}
      >
        <span class="chip__label">${p.label}</span>
        <span class="chip__subhead">${p.subhead}</span>
      </button>
    `;
  }

  render() {
    return html`
      <div class="grid" role="radiogroup" aria-label="Where are you in your journey?">
        ${POSTURES.map((p) => this._renderChip(p))}
        <div class="divider" aria-hidden="true">
          <span class="divider__line"></span>
          <span class="divider__or">or</span>
          <span class="divider__line"></span>
        </div>
        ${this._renderChip(EXPLORING)}
      </div>
    `;
  }
}

customElements.define('posture-chip-grid', PostureChipGrid);
