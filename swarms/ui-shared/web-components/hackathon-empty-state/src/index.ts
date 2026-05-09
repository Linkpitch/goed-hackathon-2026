import { LitElement, html, css } from 'alera--shared-js--lit';

/**
 * <hackathon-empty-state>
 *
 * Bordered card for "nothing here yet" states. Title is required;
 * description is optional; an `icon` attribute selects from a small
 * enumerated set of inline SVGs (forward-compatible — unknown values
 * render no icon). A `cta` slot accepts a button or link.
 *
 * Card chrome matches style-guide section 6: --bg-elevated background,
 * 1px --border, generous padding, large rounded corners.
 */

type IconName = 'search' | 'inbox' | 'star' | 'compass';

export class HackathonEmptyState extends LitElement {
  static properties = {
    title:       { type: String },
    description: { type: String },
    icon:        { type: String, reflect: true },
  };

  declare title: string;
  declare description: string;
  declare icon: IconName | '';

  constructor() {
    super();
    this.title = '';
    this.description = '';
    this.icon = '';
  }

  static styles = css`
    :host {
      /* Theming surface */
      --hackathon-empty-state-bg:           var(--bg-elevated, #1a2540);
      --hackathon-empty-state-border-color: var(--border, #374355);
      --hackathon-empty-state-border:       1px solid var(--hackathon-empty-state-border-color);
      --hackathon-empty-state-radius:       12px;
      --hackathon-empty-state-padding:      32px;
      --hackathon-empty-state-title-color:  var(--brand-green, #11df81);
      --hackathon-empty-state-text-color:   var(--text-muted, #a8b2d1);
      --hackathon-empty-state-icon-color:   var(--text-muted, #a8b2d1);
      --hackathon-empty-state-icon-size:    48px;
      --hackathon-empty-state-title-size:   1rem;
      --hackathon-empty-state-title-tracking: 0.12em;
      --hackathon-empty-state-gap:          16px;

      display: block;
    }

    .card {
      box-sizing: border-box;
      background: var(--hackathon-empty-state-bg);
      border: var(--hackathon-empty-state-border);
      border-radius: var(--hackathon-empty-state-radius);
      padding: var(--hackathon-empty-state-padding);
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--hackathon-empty-state-gap);
    }

    .icon {
      color: var(--hackathon-empty-state-icon-color);
      width: var(--hackathon-empty-state-icon-size);
      height: var(--hackathon-empty-state-icon-size);
      display: inline-flex;
    }

    .icon svg {
      width: 100%;
      height: 100%;
    }

    /* All-caps + letter-spaced section heading per style guide §2. */
    .title {
      margin: 0;
      color: var(--hackathon-empty-state-title-color);
      font-size: var(--hackathon-empty-state-title-size);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: var(--hackathon-empty-state-title-tracking);
      line-height: 1.3;
    }

    .description {
      margin: 0;
      color: var(--hackathon-empty-state-text-color);
      font-size: 0.95rem;
      line-height: 1.5;
      max-width: 48ch;
    }

    /* Hide the cta wrapper entirely if the slot has no children, so the
       gap above doesn't leave dangling whitespace. */
    .cta-slot {
      margin-top: 8px;
    }

    .cta-slot:empty {
      display: none;
    }

    /* The :empty trick above doesn't work for slots — we fall back to
       toggling a has-cta attribute on the host from a slotchange
       listener, then hide the wrapper when the attribute is absent. */
    :host(:not([has-cta])) .cta-slot {
      display: none;
    }
  `;

  // Track whether the cta slot has any assigned nodes so we can hide
  // the wrapper cleanly.
  private _onSlotChange(e: Event): void {
    const slot = e.target as HTMLSlotElement;
    const hasNodes = slot.assignedNodes({ flatten: true }).some((n) => {
      if (n.nodeType === Node.ELEMENT_NODE) return true;
      if (n.nodeType === Node.TEXT_NODE) return (n.textContent || '').trim().length > 0;
      return false;
    });
    this.toggleAttribute('has-cta', hasNodes);
  }

  private _renderIcon() {
    if (!this.icon) return null;
    const svg = ICONS[this.icon as IconName];
    if (!svg) return null;
    return html`<span class="icon" aria-hidden="true">${svg}</span>`;
  }

  render() {
    return html`
      <div class="card" role="status">
        ${this._renderIcon()}
        ${this.title
          ? html`<h2 class="title">${this.title}</h2>`
          : null}
        ${this.description
          ? html`<p class="description">${this.description}</p>`
          : null}
        <div class="cta-slot">
          <slot name="cta" @slotchange=${this._onSlotChange}></slot>
        </div>
      </div>
    `;
  }
}

// Inline SVGs for the enumerated icon set. Adding a new icon is a
// matter of extending this map; unknown values fall through to no icon.
const ICONS: Record<IconName, ReturnType<typeof html>> = {
  search: html`
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" stroke-linejoin="round">
      <circle cx="11" cy="11" r="7"></circle>
      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
    </svg>
  `,
  inbox: html`
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" stroke-linejoin="round">
      <polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline>
      <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path>
    </svg>
  `,
  star: html`
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" stroke-linejoin="round">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
    </svg>
  `,
  compass: html`
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
         stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon>
    </svg>
  `,
};

customElements.define('hackathon-empty-state', HackathonEmptyState);
