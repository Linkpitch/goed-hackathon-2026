// ============================================================
// chip-chat-input
// ------------------------------------------------------------
// Sticky-bottom chat input for the Resources — Posture & Chat
// variant. The structured-state-chat pattern: this component
// does NOT generate results, does NOT call an LLM, does NOT
// touch the API. It just emits `chat-submit` with the typed
// text + current chip-filter state, and exposes a public
// `showReceipt(text, kind?)` method that the host page calls
// after it (or its stub) has resolved the new chip state.
//
// STUBBABLE SEAM — /hackathon/api does not (yet) expose a
// chat→chip-state routine. v1 host pages should wire a local
// stub to handle `chat-submit`, mutate chip state directly,
// pulse any newly-set chips on the posture-chip-grid, then
// call `chatInput.showReceipt('Set: Veteran, Manufacturing,
// Ogden')`. When the API endpoint lands, swap the stub for an
// `apiFetch(...)` call. Nothing in this component changes.
// ============================================================

import { LitElement, html, css, nothing } from 'alera--shared-js--lit';

const RECEIPT_DISMISS_MS = 6000;

type ReceiptKind = 'info' | 'error';

interface Receipt {
  text: string;
  kind: ReceiptKind;
}

export class ChipChatInput extends LitElement {
  static properties = {
    placeholder: { type: String },
    currentFilter: { attribute: false },
    pending: { type: Boolean, reflect: true },
    _text: { state: true },
    _receipt: { state: true },
  };

  declare placeholder: string;
  declare currentFilter: Record<string, unknown>;
  declare pending: boolean;
  declare _text: string;
  declare _receipt: Receipt | null;

  private _receiptTimer: number | null = null;

  constructor() {
    super();
    this.placeholder = 'Tell us about you, or what you need…';
    this.currentFilter = {};
    this.pending = false;
    this._text = '';
    this._receipt = null;
  }

  static styles = css`
    :host {
      --chip-chat-input-bg: #1a2740;
      --chip-chat-input-border: var(--border, #374355);
      --chip-chat-input-text: var(--text, #ffffff);
      --chip-chat-input-text-muted: var(--text-muted, #a8b2d1);
      --chip-chat-input-input-bg: var(--input-bg, #242d3d);
      --chip-chat-input-input-text: var(--input-text-dark, #ffffff);
      --chip-chat-input-input-radius: 9999px;
      --chip-chat-input-brand-green: var(--brand-green, #11df81);
      --chip-chat-input-brand-green-hover: var(--brand-green-light, #a3f0ae);
      --chip-chat-input-font-family: var(
        --font-family-base,
        system-ui, -apple-system, sans-serif
      );
      --chip-chat-input-font-size: var(--font-size-base, 18px);
      --chip-chat-input-padding-y: 12px;
      --chip-chat-input-padding-x: 16px;
      --chip-chat-input-gap: 10px;
      --chip-chat-input-z-index: 100;
      --chip-chat-input-error: #ff6b6b;
      --chip-chat-input-receipt-text: var(--text-muted, #a8b2d1);

      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      z-index: var(--chip-chat-input-z-index);

      display: block;
      background: var(--chip-chat-input-bg);
      border-top: 1px solid var(--chip-chat-input-border);

      font-family: var(--chip-chat-input-font-family);
      font-size: var(--chip-chat-input-font-size);
      color: var(--chip-chat-input-text);

      padding-bottom: env(safe-area-inset-bottom, 0px);
    }

    .strip {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding:
        var(--chip-chat-input-padding-y)
        var(--chip-chat-input-padding-x);
      max-width: var(--container-max, 1200px);
      margin: 0 auto;
      box-sizing: border-box;
    }

    @keyframes chip-chat-input-receipt-in {
      from { opacity: 0; transform: translateY(2px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .receipt {
      font-size: 0.85rem;
      line-height: 1.3;
      color: var(--chip-chat-input-receipt-text);
      animation: chip-chat-input-receipt-in 180ms ease-out;
      padding: 0 4px;
      min-height: 1.1em;
    }

    .receipt.error {
      color: var(--chip-chat-input-error);
    }

    .row {
      display: flex;
      align-items: center;
      gap: var(--chip-chat-input-gap);
    }

    input[type='text'] {
      flex: 1 1 auto;
      min-width: 0;
      padding: 12px 18px;
      background: var(--chip-chat-input-input-bg);
      color: var(--chip-chat-input-input-text);
      border: 1px solid transparent;
      border-radius: var(--chip-chat-input-input-radius);
      font-size: 1rem;
      font-family: inherit;
      outline: none;
      box-sizing: border-box;
    }

    input[type='text']::placeholder {
      color: var(--chip-chat-input-text-muted);
    }

    input[type='text']:focus {
      border-color: var(--chip-chat-input-brand-green);
      box-shadow: 0 0 0 3px rgba(17, 223, 129, 0.18);
    }

    input[type='text']:disabled {
      opacity: 0.7;
      cursor: not-allowed;
    }

    button.send {
      flex: 0 0 auto;
      padding: 10px 22px;
      background: var(--chip-chat-input-brand-green);
      color: var(--bg, #0d192d);
      border: 2px solid var(--chip-chat-input-brand-green);
      border-radius: 9999px;
      font-weight: 700;
      font-size: 1rem;
      letter-spacing: 0.02em;
      cursor: pointer;
      font-family: inherit;
      line-height: 1;
      white-space: nowrap;
      transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
    }

    button.send:hover:not(:disabled) {
      background: var(--chip-chat-input-brand-green-hover);
      border-color: var(--chip-chat-input-brand-green-hover);
    }

    button.send:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    /* Subtle in-flight indicator: animated dots after the label */
    @keyframes chip-chat-input-pending-dots {
      0%, 20%   { content: '·'; }
      40%       { content: '··'; }
      60%, 100% { content: '···'; }
    }

    :host([pending]) button.send::after {
      content: '·';
      display: inline-block;
      width: 1.5em;
      text-align: left;
      animation: chip-chat-input-pending-dots 1.2s steps(1, end) infinite;
    }
  `;

  disconnectedCallback() {
    super.disconnectedCallback();
    this._clearReceiptTimer();
  }

  /**
   * Display a one-line receipt below the input. Auto-dismisses after
   * ~6s, or is cleared on the next submit. Calling again before
   * dismissal replaces the active receipt and resets the timer.
   */
  showReceipt(text: string, kind: ReceiptKind = 'info'): void {
    this._clearReceiptTimer();
    this._receipt = { text, kind };
    this._receiptTimer = window.setTimeout(() => {
      this._receipt = null;
      this._receiptTimer = null;
    }, RECEIPT_DISMISS_MS);
  }

  /** Clear the input field. */
  clear(): void {
    this._text = '';
  }

  private _clearReceiptTimer(): void {
    if (this._receiptTimer !== null) {
      window.clearTimeout(this._receiptTimer);
      this._receiptTimer = null;
    }
  }

  private _onInput(e: Event): void {
    const target = e.target as HTMLInputElement;
    this._text = target.value;
  }

  private _onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      this._submit();
    }
  }

  private _onSendClick(): void {
    this._submit();
  }

  private _submit(): void {
    if (this.pending) return;
    const text = this._text.trim();
    if (!text) return;

    // Clear any active receipt — the next one will reflect this submit.
    this._clearReceiptTimer();
    this._receipt = null;

    this.dispatchEvent(new CustomEvent('chat-submit', {
      detail: { text, currentFilter: this.currentFilter },
      bubbles: true,
      composed: true,
    }));

    this._text = '';
  }

  render() {
    const canSubmit = !this.pending && this._text.trim().length > 0;

    return html`
      <div class="strip" part="strip">
        ${this._receipt
          ? html`
              <div
                class="receipt ${this._receipt.kind === 'error' ? 'error' : ''}"
                role="status"
                aria-live="polite"
                part="receipt"
              >
                ${this._receipt.text}
              </div>
            `
          : nothing}

        <div class="row" part="row">
          <input
            type="text"
            .value=${this._text}
            placeholder=${this.placeholder}
            ?disabled=${this.pending}
            autocomplete="off"
            autocapitalize="sentences"
            spellcheck="true"
            @input=${this._onInput}
            @keydown=${this._onKeydown}
            aria-label="Chat with the resources finder"
            part="input"
          />
          <button
            type="button"
            class="send"
            ?disabled=${!canSubmit}
            @click=${this._onSendClick}
            part="send-button"
          >
            ${this.pending ? 'Thinking' : 'Send'}
          </button>
        </div>
      </div>
    `;
  }
}

customElements.define('chip-chat-input', ChipChatInput);
