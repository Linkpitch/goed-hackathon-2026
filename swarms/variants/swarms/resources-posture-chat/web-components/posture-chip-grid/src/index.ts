import { LitElement, html, css } from 'alera--shared-js--lit';

/**
 * <posture-chip-grid>
 *
 * Identity-by-posture chip grid for the Resources Navigator
 * (posture + chat variant). Renders five tall, breathable, single-
 * select chips with one-line subheads. The first four are the
 * postures (Just Starting / Growing / Raising / Scaling); the
 * fifth — "Just Exploring" — is rendered as a peer chip below an
 * "──── or ────" divider, the implicit default before any chip is
 * tapped.
 *
 * In this variant the chips serve double duty: a manual decision
 * surface AND a visible record of what the chat LLM just decided.
 * Active state is animated (300ms transition) so LLM-driven changes
 * are immediately legible, and a public `pulseChip(key)` method
 * triggers a brief scale + ring pulse to draw the eye to the chip
 * the LLM just touched.
 *
 * Tap behavior:
 *   - Tap a different chip → updates `value`, dispatches
 *     `posture-change` { detail: { value, source: 'user' } }.
 *   - Tap the currently selected chip → no-op (no event, no toggle).
 *
 * The LLM path is property-driven: the page sets `value` directly
 * and (optionally) calls `pulseChip(key)` to surface the change.
 * It does NOT dispatch `posture-change` — the `source: 'user'`
 * field on the event is what the page uses to distinguish the two.
 */

export type PostureKey =
  | 'just-starting'
  | 'growing'
  | 'raising'
  | 'scaling'
  | 'just-exploring';

interface PostureSpec {
  key: PostureKey;
  label: string;
  subhead: string;
}

const POSTURES: PostureSpec[] = [
  { key: 'just-starting',  label: 'Just Starting',  subhead: 'Idea-stage, entity formation, business basics' },
  { key: 'growing',        label: 'Growing',        subhead: 'Customers, hiring, working capital' },
  { key: 'raising',        label: 'Raising',        subhead: 'Equity, investors, accelerators' },
  { key: 'scaling',        label: 'Scaling',        subhead: 'Late-stage, exports, growth capital' },
];

const EXPLORING: PostureSpec = {
  key: 'just-exploring',
  label: 'Just Exploring',
  subhead: 'Show me what\u2019s out there',
};

const PULSE_DURATION_MS = 600;

export class PostureChipGrid extends LitElement {
  static properties = {
    value:     { type: String, reflect: true },
    _pulseKey: { state: true },
  };

  declare value: PostureKey | null;
  declare _pulseKey: PostureKey | null;

  private _pulseTimer: number | null = null;

  constructor() {
    super();
    this.value = null;
    this._pulseKey = null;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._pulseTimer != null) {
      clearTimeout(this._pulseTimer);
      this._pulseTimer = null;
    }
  }

  /**
   * Briefly pulse a chip to draw attention to it. Intended to be
   * called by the page after the LLM mutates `value` via chat, so
   * the user can see what just changed. Safe to call on a chip key
   * that is NOT currently selected (e.g. when the LLM clears or
   * switches the value) — the pulse renders on whichever chip the
   * key names. Re-calling for the same key restarts the animation.
   */
  pulseChip(key: PostureKey): void {
    // Restart cleanly: clear the class, force a reflow, then re-set.
    this._pulseKey = null;
    if (this._pulseTimer != null) {
      clearTimeout(this._pulseTimer);
      this._pulseTimer = null;
    }
    // requestAnimationFrame ensures Lit commits the cleared state
    // before we re-set it, so the keyframe animation re-fires.
    requestAnimationFrame(() => {
      this._pulseKey = key;
      this._pulseTimer = window.setTimeout(() => {
        this._pulseKey = null;
        this._pulseTimer = null;
      }, PULSE_DURATION_MS);
    });
  }

  static styles = css`
    :host {
      /* ---- Theming surface (all values overridable) ---------- */
      --posture-chip-grid-gap:                 16px;
      --posture-chip-grid-max-width:           560px;
      --posture-chip-grid-divider-margin:      8px 0;
      --posture-chip-grid-divider-color:       var(--text-muted, #a8b2d1);
      --posture-chip-grid-divider-size:        0.85rem;
      --posture-chip-grid-divider-tracking:    0.12em;

      --posture-chip-padding:                  22px 28px;
      --posture-chip-radius:                   9999px;
      --posture-chip-border-width:             2px;
      --posture-chip-border-color:             var(--brand-green, #11DF81);
      --posture-chip-bg:                       transparent;
      --posture-chip-bg-hover:                 rgba(17, 223, 129, 0.08);
      --posture-chip-label-color:              var(--text, #ffffff);
      --posture-chip-subhead-color:            var(--text-muted, #a8b2d1);

      --posture-chip-active-bg:                var(--brand-green, #11DF81);
      --posture-chip-active-bg-hover:          var(--brand-green-light, #A3F0AE);
      --posture-chip-active-border-color:      var(--brand-green, #11DF81);
      --posture-chip-active-label-color:       var(--bg, #0D192D);
      --posture-chip-active-subhead-color:     rgba(13, 25, 45, 0.78);

      --posture-chip-label-size:               1.125rem;
      --posture-chip-label-weight:             700;
      --posture-chip-label-tracking:           0.01em;
      --posture-chip-subhead-size:             0.95rem;
      --posture-chip-subhead-weight:           400;

      --posture-chip-transition-duration:      300ms;
      --posture-chip-transition-easing:        cubic-bezier(0.4, 0.0, 0.2, 1);

      --posture-chip-pulse-color:              rgba(17, 223, 129, 0.55);
      --posture-chip-pulse-scale:              1.025;

      --posture-chip-focus-ring-color:         var(--brand-green-light, #A3F0AE);
      --posture-chip-focus-ring-width:         3px;

      display: block;
    }

    .group {
      display: flex;
      flex-direction: column;
      gap: var(--posture-chip-grid-gap);
      width: 100%;
      max-width: var(--posture-chip-grid-max-width);
      margin: 0 auto;
    }

    .primary {
      display: flex;
      flex-direction: column;
      gap: var(--posture-chip-grid-gap);
    }

    /* On wider viewports, the four primary postures can sit in a
       2x2 grid — still tall and breathable, just less scrolly. */
    @media (min-width: 768px) {
      :host {
        --posture-chip-grid-max-width: 720px;
      }
      .primary {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: var(--posture-chip-grid-gap);
      }
    }

    .divider {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: var(--posture-chip-grid-divider-margin);
      color: var(--posture-chip-grid-divider-color);
      font-size: var(--posture-chip-grid-divider-size);
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: var(--posture-chip-grid-divider-tracking);
      user-select: none;
    }

    .divider::before,
    .divider::after {
      content: "";
      flex: 1;
      height: 1px;
      background: currentColor;
      opacity: 0.4;
    }

    .chip {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      gap: 6px;
      width: 100%;
      box-sizing: border-box;
      padding: var(--posture-chip-padding);
      background: var(--posture-chip-bg);
      color: var(--posture-chip-label-color);
      border: var(--posture-chip-border-width) solid var(--posture-chip-border-color);
      border-radius: var(--posture-chip-radius);
      font-family: inherit;
      text-align: left;
      cursor: pointer;
      appearance: none;
      -webkit-appearance: none;
      transition:
        background-color var(--posture-chip-transition-duration) var(--posture-chip-transition-easing),
        border-color     var(--posture-chip-transition-duration) var(--posture-chip-transition-easing),
        color            var(--posture-chip-transition-duration) var(--posture-chip-transition-easing),
        transform        var(--posture-chip-transition-duration) var(--posture-chip-transition-easing),
        box-shadow       var(--posture-chip-transition-duration) var(--posture-chip-transition-easing);
    }

    .chip:hover {
      background: var(--posture-chip-bg-hover);
    }

    .chip:focus-visible {
      outline: none;
      box-shadow: 0 0 0 var(--posture-chip-focus-ring-width) var(--posture-chip-focus-ring-color);
    }

    .chip[aria-pressed="true"] {
      background: var(--posture-chip-active-bg);
      border-color: var(--posture-chip-active-border-color);
      color: var(--posture-chip-active-label-color);
    }

    .chip[aria-pressed="true"]:hover {
      background: var(--posture-chip-active-bg-hover);
      border-color: var(--posture-chip-active-bg-hover);
    }

    .chip[aria-pressed="true"] .subhead {
      color: var(--posture-chip-active-subhead-color);
    }

    .label {
      font-size: var(--posture-chip-label-size);
      font-weight: var(--posture-chip-label-weight);
      letter-spacing: var(--posture-chip-label-tracking);
      line-height: 1.2;
    }

    .subhead {
      font-size: var(--posture-chip-subhead-size);
      font-weight: var(--posture-chip-subhead-weight);
      color: var(--posture-chip-subhead-color);
      line-height: 1.35;
      transition: color var(--posture-chip-transition-duration) var(--posture-chip-transition-easing);
    }

    /* Pulse — a brief scale + green ring to flag a just-changed chip,
       typically driven by the LLM via pulseChip(key). */
    @keyframes posture-chip-pulse {
      0% {
        box-shadow: 0 0 0 0 var(--posture-chip-pulse-color);
        transform: scale(1);
      }
      35% {
        box-shadow: 0 0 0 8px var(--posture-chip-pulse-color);
        transform: scale(var(--posture-chip-pulse-scale));
      }
      100% {
        box-shadow: 0 0 0 0 transparent;
        transform: scale(1);
      }
    }

    .chip.pulsing {
      animation: posture-chip-pulse ${PULSE_DURATION_MS}ms cubic-bezier(0.4, 0.0, 0.2, 1);
    }

    @media (prefers-reduced-motion: reduce) {
      .chip {
        transition: background-color 0ms, border-color 0ms, color 0ms;
      }
      .chip.pulsing {
        animation: none;
      }
    }
  `;

  private _onChipClick(key: PostureKey): void {
    if (this.value === key) {
      // Single-select; tapping the same chip is a no-op.
      return;
    }
    this.value = key;
    this.dispatchEvent(new CustomEvent('posture-change', {
      detail: { value: key, source: 'user' },
      bubbles: true,
      composed: true,
    }));
  }

  private _renderChip(spec: PostureSpec) {
    const isActive = this.value === spec.key;
    const isPulsing = this._pulseKey === spec.key;
    const classes = ['chip'];
    if (isPulsing) classes.push('pulsing');

    return html`
      <button
        type="button"
        class=${classes.join(' ')}
        role="radio"
        aria-checked=${isActive ? 'true' : 'false'}
        aria-pressed=${isActive ? 'true' : 'false'}
        data-posture-key=${spec.key}
        @click=${() => this._onChipClick(spec.key)}
      >
        <span class="label">${spec.label}</span>
        <span class="subhead">${spec.subhead}</span>
      </button>
    `;
  }

  render() {
    return html`
      <div
        class="group"
        role="radiogroup"
        aria-label="Where are you?"
      >
        <div class="primary">
          ${POSTURES.map((p) => this._renderChip(p))}
        </div>
        <div class="divider" aria-hidden="true">
          <span>or</span>
        </div>
        ${this._renderChip(EXPLORING)}
      </div>
    `;
  }
}

customElements.define('posture-chip-grid', PostureChipGrid);
