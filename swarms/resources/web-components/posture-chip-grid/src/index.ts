import { LitElement, html, css } from 'alera--shared-js--lit';

/**
 * <posture-chip-grid>
 *
 * Posture selector for the Resources Navigator. Two display modes:
 *
 *   default (full hero grid):
 *     2x2 grid of primary postures + "or" divider + Just Exploring chip below.
 *     Used when the user has no posture selected yet and the page is in
 *     "ask the question" mode.
 *
 *   compact (inline horizontal bar): set `compact` attribute.
 *     Single horizontal row of all five postures. Used as a sticky filter
 *     bar above the result list once the user has committed to a posture.
 *     Add a leading "All" pseudo-chip that clears selection.
 *
 * Selection model:
 *   - Single-select. `value` is a PostureKey or null.
 *   - In compact mode, tapping the active chip deselects (returns to
 *     "All" / null).
 *   - In default mode, tapping the active chip is a no-op (matches the
 *     hero "commit to a posture" intent — to clear, you scroll back up
 *     and tap a different chip, or use the compact bar that appears in
 *     the result region).
 *
 * Event:
 *   - `posture-change`, `{ posture: PostureKey | null }`, bubbles + composed.
 *
 * Accessibility:
 *   - Full ARIA radiogroup pattern (default mode).
 *   - Compact mode: arrow-key navigation between chips, Enter/Space to commit.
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
  shortLabel: string;
}

const PRIMARY: PostureSpec[] = [
  { key: 'just-starting', label: 'Just Starting', shortLabel: 'Just Starting', subhead: 'Idea-stage, entity formation, business basics' },
  { key: 'growing',       label: 'Growing',       shortLabel: 'Growing',       subhead: 'Customers, hiring, working capital' },
  { key: 'raising',       label: 'Raising',       shortLabel: 'Raising',       subhead: 'Equity, investors, accelerators' },
  { key: 'scaling',       label: 'Scaling',       shortLabel: 'Scaling',       subhead: 'Late-stage, exports, growth capital' },
];

const EXPLORING: PostureSpec = {
  key: 'just-exploring',
  label: 'Just Exploring',
  shortLabel: 'Exploring',
  subhead: "Show me what's out there",
};

const ALL_KEYS: PostureKey[] = [
  ...PRIMARY.map((p) => p.key),
  EXPLORING.key,
];

export class PostureChipGrid extends LitElement {
  static properties = {
    value:   { type: String, reflect: true },
    compact: { type: Boolean, reflect: true },
  };

  declare value: PostureKey | null;
  declare compact: boolean;

  constructor() {
    super();
    this.value = null;
    this.compact = false;
  }

  static styles = css`
    :host {
      --posture-chip-grid-bg-deep:           var(--bg, #0d192d);
      --posture-chip-grid-text:              var(--text, #ffffff);
      --posture-chip-grid-text-muted:        var(--text-muted, #a8b2d1);
      --posture-chip-grid-brand:             var(--brand-green, #11df81);
      --posture-chip-grid-brand-light:       var(--brand-green-light, #a3f0ae);
      --posture-chip-grid-border-color:      var(--border, #374355);
      --posture-chip-grid-gap:               16px;
      --posture-chip-grid-max-width:         640px;

      /* Chip — base (default/hero mode) */
      --posture-chip-grid-chip-min-height:   120px;
      --posture-chip-grid-chip-padding:      clamp(20px, 3.2vw, 28px) clamp(20px, 3.6vw, 32px);
      --posture-chip-grid-chip-radius:       9999px;
      --posture-chip-grid-chip-border-width: 2px;

      --posture-chip-grid-label-color:       var(--posture-chip-grid-text);
      --posture-chip-grid-label-size:        clamp(1.125rem, 2.6vw, 1.375rem);
      --posture-chip-grid-subhead-size:      0.95rem;

      --posture-chip-grid-chip-bg:           transparent;
      --posture-chip-grid-chip-bg-hover:     rgba(17, 223, 129, 0.08);
      --posture-chip-grid-chip-active-bg:        var(--posture-chip-grid-brand);
      --posture-chip-grid-chip-active-bg-hover:  var(--posture-chip-grid-brand-light);
      --posture-chip-grid-chip-active-label:     var(--posture-chip-grid-bg-deep);
      --posture-chip-grid-chip-active-subhead:   rgba(13, 25, 45, 0.78);

      --posture-chip-grid-focus-ring-color:  var(--posture-chip-grid-brand-light);
      --posture-chip-grid-focus-ring-width:  3px;
      --posture-chip-grid-transition:        200ms cubic-bezier(0.4, 0, 0.2, 1);

      display: block;
      color: var(--posture-chip-grid-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
    }

    /* ─── Default mode (hero) ─────────────────────────────────────── */
    .group { display: flex; flex-direction: column; gap: var(--posture-chip-grid-gap); width: 100%; max-width: var(--posture-chip-grid-max-width); margin: 0 auto; }
    .primary { display: flex; flex-direction: column; gap: var(--posture-chip-grid-gap); }
    .exploring { display: flex; justify-content: center; }
    .exploring .chip { width: 100%; }

    @media (min-width: 768px) {
      :host(:not([compact])) { --posture-chip-grid-max-width: 720px; }
      :host(:not([compact])) .primary { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--posture-chip-grid-gap); }
      .exploring .chip { width: calc(50% - (var(--posture-chip-grid-gap) / 2)); }
    }

    .divider { display: flex; align-items: center; gap: 12px; margin: 8px 0; color: var(--posture-chip-grid-text-muted); font-size: 0.78rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.16em; user-select: none; }
    .divider::before, .divider::after { content: ""; flex: 1; height: 1px; background: var(--posture-chip-grid-border-color); }

    .chip {
      appearance: none; -webkit-appearance: none; box-sizing: border-box; width: 100%;
      min-height: var(--posture-chip-grid-chip-min-height);
      padding: var(--posture-chip-grid-chip-padding);
      background: var(--posture-chip-grid-chip-bg);
      color: var(--posture-chip-grid-label-color);
      border: var(--posture-chip-grid-chip-border-width) solid var(--posture-chip-grid-brand);
      border-radius: var(--posture-chip-grid-chip-radius);
      cursor: pointer; text-align: left; font: inherit;
      display: flex; flex-direction: column; justify-content: center; gap: 6px;
      transition:
        background-color var(--posture-chip-grid-transition),
        border-color     var(--posture-chip-grid-transition),
        color            var(--posture-chip-grid-transition),
        transform        var(--posture-chip-grid-transition),
        box-shadow       var(--posture-chip-grid-transition);
    }

    .chip:hover { background: var(--posture-chip-grid-chip-bg-hover); border-color: var(--posture-chip-grid-brand-light); transform: translateY(-1px); box-shadow: 0 6px 18px rgba(17, 223, 129, 0.14); }
    .chip:focus { outline: none; }
    .chip:focus-visible { outline: none; box-shadow: 0 0 0 var(--posture-chip-grid-focus-ring-width) var(--posture-chip-grid-focus-ring-color); }

    .chip[aria-checked="true"] {
      background: var(--posture-chip-grid-chip-active-bg);
      border-color: var(--posture-chip-grid-brand);
      color: var(--posture-chip-grid-chip-active-label);
    }
    .chip[aria-checked="true"]:hover { background: var(--posture-chip-grid-chip-active-bg-hover); border-color: var(--posture-chip-grid-chip-active-bg-hover); transform: none; box-shadow: 0 6px 18px rgba(17, 223, 129, 0.22); }
    .chip[aria-checked="true"] .subhead { color: var(--posture-chip-grid-chip-active-subhead); font-weight: 600; }

    .label { font-size: var(--posture-chip-grid-label-size); font-weight: 700; letter-spacing: -0.005em; line-height: 1.2; }
    .subhead { font-size: var(--posture-chip-grid-subhead-size); font-weight: 400; color: var(--posture-chip-grid-text-muted); line-height: 1.4; transition: color var(--posture-chip-grid-transition); }

    /* ─── Compact mode (sticky filter bar) ────────────────────────── */
    :host([compact]) .group { max-width: 100%; flex-direction: row; gap: 8px; flex-wrap: wrap; align-items: center; margin: 0; }
    :host([compact]) .primary { display: contents; }
    :host([compact]) .exploring { display: contents; }
    :host([compact]) .divider { display: none; }
    :host([compact]) .chip {
      min-height: 0;
      width: auto;
      padding: 8px 16px;
      border-width: 1px;
      border-color: var(--posture-chip-grid-border-color);
      gap: 0;
    }
    :host([compact]) .chip:hover { transform: none; box-shadow: none; border-color: var(--posture-chip-grid-brand); background: rgba(17, 223, 129, 0.06); }
    :host([compact]) .chip[aria-checked="true"] {
      background: var(--posture-chip-grid-chip-active-bg);
      border-color: var(--posture-chip-grid-brand);
      color: var(--posture-chip-grid-chip-active-label);
    }
    :host([compact]) .chip[aria-checked="true"]:hover { box-shadow: none; }
    :host([compact]) .label { font-size: 0.85rem; font-weight: 600; letter-spacing: 0; }
    :host([compact]) .subhead { display: none; }

    /* "All" pseudo-chip in compact mode */
    .all-chip {
      appearance: none; cursor: pointer; font: inherit;
      padding: 8px 16px;
      border-radius: 9999px;
      border: 1px solid var(--posture-chip-grid-border-color);
      background: transparent;
      color: var(--posture-chip-grid-text);
      font-size: 0.85rem; font-weight: 600;
      transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease;
    }
    .all-chip:hover { border-color: var(--posture-chip-grid-brand); background: rgba(17, 223, 129, 0.06); }
    .all-chip[aria-pressed="true"] { background: var(--posture-chip-grid-text); border-color: var(--posture-chip-grid-text); color: var(--posture-chip-grid-bg-deep); }
    .all-chip:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--posture-chip-grid-focus-ring-color); }

    @media (prefers-reduced-motion: reduce) {
      .chip, .subhead { transition: none; }
      .chip:hover { transform: none; }
    }
  `;

  private _select(key: PostureKey | null): void {
    // In compact mode, tapping the same chip clears.
    let next: PostureKey | null = key;
    if (this.compact && key !== null && this.value === key) {
      next = null;
    } else if (!this.compact && this.value === key) {
      return; // hero mode: same chip is no-op
    }
    if (next === this.value) return;
    this.value = next;
    this.dispatchEvent(
      new CustomEvent('posture-change', {
        detail: { posture: next },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _tabbableKey(): PostureKey {
    if (this.value && (ALL_KEYS as string[]).includes(this.value)) return this.value;
    return ALL_KEYS[0];
  }

  private _focusKey(key: PostureKey): void {
    const el = this.renderRoot.querySelector(`button[data-posture-key="${key}"]`) as HTMLButtonElement | null;
    if (el) el.focus();
  }

  private _onKeydown(evt: KeyboardEvent): void {
    const key = evt.key;
    const active = this.renderRoot.activeElement as HTMLButtonElement | null;
    const currentKey =
      (active?.dataset.postureKey as PostureKey | undefined) ?? this._tabbableKey();

    let nextKey: PostureKey | null = null;
    if (key === 'ArrowDown' || key === 'ArrowRight') {
      const idx = ALL_KEYS.indexOf(currentKey);
      nextKey = ALL_KEYS[(idx + 1) % ALL_KEYS.length];
    } else if (key === 'ArrowUp' || key === 'ArrowLeft') {
      const idx = ALL_KEYS.indexOf(currentKey);
      nextKey = ALL_KEYS[(idx - 1 + ALL_KEYS.length) % ALL_KEYS.length];
    } else if (key === 'Home') {
      nextKey = ALL_KEYS[0];
    } else if (key === 'End') {
      nextKey = ALL_KEYS[ALL_KEYS.length - 1];
    } else if (key === 'Enter' || key === ' ') {
      evt.preventDefault();
      this._select(currentKey);
      return;
    } else {
      return;
    }

    if (nextKey == null) return;
    evt.preventDefault();
    this._select(nextKey);
    this.updateComplete.then(() => this._focusKey(nextKey!));
  }

  private _renderChip(spec: PostureSpec, tabbable: PostureKey) {
    const isActive = this.value === spec.key;
    const label = this.compact ? spec.shortLabel : spec.label;
    return html`
      <button
        type="button"
        class="chip"
        role="radio"
        aria-checked=${isActive ? 'true' : 'false'}
        tabindex=${spec.key === tabbable ? '0' : '-1'}
        data-posture-key=${spec.key}
        @click=${() => this._select(spec.key)}
      >
        <span class="label">${label}</span>
        ${this.compact ? '' : html`<span class="subhead">${spec.subhead}</span>`}
      </button>
    `;
  }

  render() {
    const tabbable = this._tabbableKey();
    return html`
      <div
        class="group"
        role="radiogroup"
        aria-label="Where are you in your journey?"
        @keydown=${this._onKeydown}
      >
        ${this.compact
          ? html`<button
              type="button"
              class="all-chip"
              aria-pressed=${this.value === null ? 'true' : 'false'}
              @click=${() => this._select(null)}
            >All</button>`
          : ''}
        <div class="primary">
          ${PRIMARY.map((p) => this._renderChip(p, tabbable))}
        </div>
        ${this.compact ? '' : html`<div class="divider" aria-hidden="true"><span>or</span></div>`}
        <div class="exploring">
          ${this._renderChip(EXPLORING, tabbable)}
        </div>
      </div>
    `;
  }
}

customElements.define('posture-chip-grid', PostureChipGrid);
