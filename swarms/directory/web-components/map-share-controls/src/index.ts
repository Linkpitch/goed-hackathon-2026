/**
 * map-share-controls — Share / QR / presenter row for the Directory map.
 *
 * Three actions, host-owned URL:
 *   1. Share        → copy `currentUrl` to clipboard, brief toast, emit `share-copy`.
 *   2. QR           → modal with inline-SVG QR of `currentUrl`.
 *   3. Presenter    → emits `presenter-toggle`; host updates URL + presenter prop.
 *
 * Component does NOT pushState. It emits intent; the host owns state.
 */

import { LitElement, html, css, type TemplateResult } from 'alera--shared-js--lit';
// qrcode-svg is CommonJS — its single export is the QRCode constructor.
import QRCode from 'qrcode-svg';

const TOAST_VISIBLE_MS = 2000;

export class MapShareControls extends LitElement {
  static properties = {
    currentUrl:     { type: String, attribute: 'current-url' },
    presenter:      { type: Boolean, attribute: 'presenter', reflect: true },
    label:          { type: String, attribute: 'label' },

    _qrOpen:        { state: true },
    _toastMessage:  { state: true },
    _toastIsError:  { state: true },
    _fallbackUrl:   { state: true },
  };

  declare currentUrl: string;
  declare presenter: boolean;
  declare label: string;

  declare _qrOpen: boolean;
  declare _toastMessage: string;
  declare _toastIsError: boolean;
  /** When clipboard fails (insecure context, denied permission), we surface
   *  the URL inline in a readonly input so the user can ⌘C manually. */
  declare _fallbackUrl: string;

  private _toastTimer: number | null = null;

  constructor() {
    super();
    this.currentUrl = '';
    this.presenter = false;
    this.label = 'Share this view';
    this._qrOpen = false;
    this._toastMessage = '';
    this._toastIsError = false;
    this._fallbackUrl = '';
  }

  static styles = css`
    :host {
      /* Layout */
      --map-share-controls-gap: 10px;
      --map-share-controls-bg: var(--bg-elevated, #2f3d5a);
      --map-share-controls-color: var(--text, #ffffff);
      --map-share-controls-radius: 9999px;
      --map-share-controls-padding: 10px 14px;

      /* Buttons */
      --map-share-controls-btn-bg: transparent;
      --map-share-controls-btn-bg-hover: rgba(17, 223, 129, 0.12);
      --map-share-controls-btn-color: var(--text, #ffffff);
      --map-share-controls-btn-border: 1px solid var(--border, #374355);
      --map-share-controls-btn-radius: 9999px;
      --map-share-controls-btn-padding: 8px 14px;
      --map-share-controls-btn-size: 0.85rem;
      --map-share-controls-btn-weight: 700;
      --map-share-controls-btn-tracking: 0.06em;

      --map-share-controls-btn-active-bg: var(--brand-green, #11df81);
      --map-share-controls-btn-active-color: var(--bg, #0d192d);
      --map-share-controls-btn-active-border: 1px solid var(--brand-green, #11df81);

      /* Toast */
      --map-share-controls-toast-bg: var(--brand-green, #11df81);
      --map-share-controls-toast-color: var(--bg, #0d192d);
      --map-share-controls-toast-radius: 8px;
      --map-share-controls-toast-padding: 8px 14px;
      --map-share-controls-toast-shadow: 0 8px 18px rgba(0, 0, 0, 0.35);
      --map-share-controls-toast-error-bg: #c0394a;
      --map-share-controls-toast-error-color: #ffffff;

      /* Modal */
      --map-share-controls-overlay: rgba(13, 25, 45, 0.85);
      --map-share-controls-modal-bg: var(--bg-elevated, #2f3d5a);
      --map-share-controls-modal-color: var(--text, #ffffff);
      --map-share-controls-modal-radius: 16px;
      --map-share-controls-modal-padding: 28px;
      --map-share-controls-modal-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);

      /* QR */
      --map-share-controls-qr-fg: #0d192d;
      --map-share-controls-qr-bg: #ffffff;
      --map-share-controls-qr-size: 240px;
      --map-share-controls-qr-padding: 18px;

      display: inline-block;
      position: relative;
      font-family: inherit;
    }

    .row {
      display: inline-flex;
      align-items: center;
      gap: var(--map-share-controls-gap);
      background: var(--map-share-controls-bg);
      color: var(--map-share-controls-color);
      border-radius: var(--map-share-controls-radius);
      padding: var(--map-share-controls-padding);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
    }

    .label {
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: var(--text-muted, #a8b2d1);
      padding-right: 4px;
      user-select: none;
    }

    button.btn {
      background: var(--map-share-controls-btn-bg);
      color: var(--map-share-controls-btn-color);
      border: var(--map-share-controls-btn-border);
      border-radius: var(--map-share-controls-btn-radius);
      padding: var(--map-share-controls-btn-padding);
      font-size: var(--map-share-controls-btn-size);
      font-weight: var(--map-share-controls-btn-weight);
      letter-spacing: var(--map-share-controls-btn-tracking);
      text-transform: uppercase;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
      font-family: inherit;
    }
    button.btn:hover {
      background: var(--map-share-controls-btn-bg-hover);
    }
    button.btn:focus-visible {
      outline: 2px solid var(--brand-green, #11df81);
      outline-offset: 2px;
    }
    button.btn[aria-pressed="true"] {
      background: var(--map-share-controls-btn-active-bg);
      color: var(--map-share-controls-btn-active-color);
      border: var(--map-share-controls-btn-active-border);
    }

    .icon {
      width: 14px;
      height: 14px;
      display: inline-block;
      vertical-align: middle;
    }

    /* Toast */
    .toast {
      position: absolute;
      left: 50%;
      top: -44px;
      transform: translateX(-50%);
      background: var(--map-share-controls-toast-bg);
      color: var(--map-share-controls-toast-color);
      padding: var(--map-share-controls-toast-padding);
      border-radius: var(--map-share-controls-toast-radius);
      font-size: 0.8rem;
      font-weight: 700;
      box-shadow: var(--map-share-controls-toast-shadow);
      pointer-events: none;
      white-space: nowrap;
      animation: toast-fade 2s ease forwards;
      z-index: 5;
    }
    .toast.error {
      background: var(--map-share-controls-toast-error-bg);
      color: var(--map-share-controls-toast-error-color);
    }
    @keyframes toast-fade {
      0%   { opacity: 0; transform: translate(-50%, 4px); }
      15%  { opacity: 1; transform: translate(-50%, 0); }
      85%  { opacity: 1; transform: translate(-50%, 0); }
      100% { opacity: 0; transform: translate(-50%, -4px); }
    }

    /* Fallback URL row when clipboard fails */
    .fallback {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 10px;
      padding: 8px 10px;
      background: rgba(0, 0, 0, 0.25);
      border-radius: 8px;
      font-size: 0.75rem;
    }
    .fallback input {
      flex: 1;
      min-width: 0;
      font: inherit;
      font-size: 0.8rem;
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid var(--border, #374355);
      background: var(--bg, #0d192d);
      color: var(--text, #ffffff);
    }

    /* Modal */
    .overlay {
      position: fixed;
      inset: 0;
      background: var(--map-share-controls-overlay);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      padding: 24px;
    }
    .modal {
      background: var(--map-share-controls-modal-bg);
      color: var(--map-share-controls-modal-color);
      border-radius: var(--map-share-controls-modal-radius);
      padding: var(--map-share-controls-modal-padding);
      box-shadow: var(--map-share-controls-modal-shadow);
      max-width: calc(var(--map-share-controls-qr-size) + 80px);
      width: 100%;
      text-align: center;
      position: relative;
    }
    .modal h3 {
      margin: 0 0 14px;
      font-size: 0.9rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: var(--brand-green, #11df81);
    }
    .modal .qr-frame {
      background: var(--map-share-controls-qr-bg);
      padding: var(--map-share-controls-qr-padding);
      border-radius: 12px;
      display: inline-block;
      line-height: 0;
    }
    .modal .qr-frame svg {
      width: var(--map-share-controls-qr-size);
      height: var(--map-share-controls-qr-size);
      display: block;
    }
    .modal .url {
      margin: 14px 0 0;
      font-size: 0.75rem;
      color: var(--text-muted, #a8b2d1);
      word-break: break-all;
    }
    .modal .close {
      position: absolute;
      top: 8px;
      right: 12px;
      background: transparent;
      border: none;
      color: var(--text-muted, #a8b2d1);
      font-size: 22px;
      line-height: 1;
      cursor: pointer;
      padding: 4px 8px;
    }
    .modal .close:hover { color: var(--text, #ffffff); }
  `;

  // ---------------------------- actions ----------------------------

  private async _onShareClick(): Promise<void> {
    const url = this.currentUrl;
    if (!url) return;
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(url);
      this._showToast('Copied!', false);
      this._fallbackUrl = '';
      this._dispatch('share-copy', { url });
    } catch (err) {
      const message = (err as Error).message || 'Copy failed';
      this._showToast('Copy failed', true);
      this._fallbackUrl = url;
      this._dispatch('share-error', { message });
    }
  }

  private _onQrToggle(): void {
    this._qrOpen = !this._qrOpen;
  }

  private _onPresenterToggle(): void {
    const next = !this.presenter;
    // Don't mutate `presenter` here — host re-passes it after URL state updates.
    this._dispatch('presenter-toggle', { presenter: next });
  }

  private _onOverlayClick(e: MouseEvent): void {
    if (e.target === e.currentTarget) this._qrOpen = false;
  }

  private _onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this._qrOpen) {
      this._qrOpen = false;
    }
  };

  connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('keydown', this._onKeyDown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('keydown', this._onKeyDown);
    if (this._toastTimer != null) {
      clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }
  }

  private _showToast(message: string, isError: boolean): void {
    this._toastMessage = message;
    this._toastIsError = isError;
    if (this._toastTimer != null) clearTimeout(this._toastTimer);
    this._toastTimer = window.setTimeout(() => {
      this._toastMessage = '';
      this._toastIsError = false;
      this._toastTimer = null;
    }, TOAST_VISIBLE_MS);
  }

  private _dispatch(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  // ---------------------------- render ----------------------------

  private _renderQRSvg(): TemplateResult {
    let svg = '';
    try {
      const qr = new QRCode({
        content: this.currentUrl || ' ',
        padding: 2,
        // qrcode-svg renders at native module size; we scale via CSS.
        width: 240,
        height: 240,
        color: getComputedStyle(this).getPropertyValue('--map-share-controls-qr-fg').trim() || '#0d192d',
        background: getComputedStyle(this).getPropertyValue('--map-share-controls-qr-bg').trim() || '#ffffff',
        ecl: 'M',
        join: true,
        container: 'svg-viewbox',
      });
      svg = qr.svg();
    } catch (e) {
      svg = '<svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg"><text x="50%" y="50%" text-anchor="middle" fill="#c0394a">QR error</text></svg>';
    }
    // Lit needs `unsafeHTML` to render arbitrary SVG strings; we wrap in a
    // template element instead and import via DOM.
    const tpl = document.createElement('template');
    tpl.innerHTML = svg.trim();
    return html`${tpl.content.cloneNode(true)}`;
  }

  private _renderModal(): TemplateResult | null {
    if (!this._qrOpen) return null;
    return html`
      <div class="overlay" @click=${this._onOverlayClick} role="dialog" aria-modal="true" aria-label="QR code for current map view">
        <div class="modal">
          <button class="close" @click=${() => { this._qrOpen = false; }} aria-label="Close QR modal">×</button>
          <h3>Scan to open this view</h3>
          <div class="qr-frame">
            ${this._renderQRSvg()}
          </div>
          <p class="url">${this.currentUrl}</p>
        </div>
      </div>
    `;
  }

  private _renderFallback(): TemplateResult | null {
    if (!this._fallbackUrl) return null;
    return html`
      <div class="fallback" role="status">
        <span>Press ⌘C to copy:</span>
        <input
          type="text"
          readonly
          .value=${this._fallbackUrl}
          @click=${(e: Event) => (e.target as HTMLInputElement).select()}
        />
      </div>
    `;
  }

  render(): TemplateResult {
    return html`
      <div class="row" role="group" aria-label="${this.label}">
        ${this.label ? html`<span class="label">${this.label}</span>` : ''}
        <button class="btn" type="button" @click=${this._onShareClick} aria-label="Copy link to current map view">
          <svg class="icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M9 1H4.5A1.5 1.5 0 0 0 3 2.5v9A1.5 1.5 0 0 0 4.5 13h7A1.5 1.5 0 0 0 13 11.5V5L9 1z"/>
            <path d="M9 1v4h4" fill="none" stroke="currentColor" stroke-width="0.8"/>
          </svg>
          Share
        </button>
        <button class="btn" type="button" @click=${this._onQrToggle} aria-pressed=${String(this._qrOpen)} aria-label="Show QR code for current map view">
          <svg class="icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <rect x="1" y="1" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.2"/>
            <rect x="10" y="1" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.2"/>
            <rect x="1" y="10" width="5" height="5" fill="none" stroke="currentColor" stroke-width="1.2"/>
            <rect x="3" y="3" width="1" height="1"/>
            <rect x="12" y="3" width="1" height="1"/>
            <rect x="3" y="12" width="1" height="1"/>
            <rect x="9" y="9" width="2" height="2"/>
            <rect x="13" y="9" width="2" height="2"/>
            <rect x="9" y="13" width="2" height="2"/>
            <rect x="13" y="13" width="2" height="2"/>
          </svg>
          QR
        </button>
        <button class="btn" type="button" @click=${this._onPresenterToggle} aria-pressed=${String(this.presenter)} aria-label="Toggle presenter mode">
          <svg class="icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M5 4l7 4-7 4V4z"/>
          </svg>
          Presenter
        </button>
        ${this._toastMessage ? html`
          <div class="toast ${this._toastIsError ? 'error' : ''}" role="status" aria-live="polite">${this._toastMessage}</div>
        ` : ''}
      </div>
      ${this._renderFallback()}
      ${this._renderModal()}
    `;
  }
}

customElements.define('map-share-controls', MapShareControls);
