import { LitElement, html, css } from 'alera--shared-js--lit';

/**
 * <hackathon-error-state>
 *
 * Error card sharing card chrome with <hackathon-empty-state>, but
 * with a warning border tone using --accent-amber. When `retryable`
 * is true, an outline-pill amber retry button is rendered and emits
 * `retry-click` (bubbles, composed) on click.
 */
export class HackathonErrorState extends LitElement {
  static properties = {
    title:     { type: String },
    message:   { type: String },
    retryable: { type: Boolean, reflect: true },
  };

  declare title: string;
  declare message: string;
  declare retryable: boolean;

  constructor() {
    super();
    this.title = '';
    this.message = '';
    this.retryable = false;
  }

  static styles = css`
    :host {
      /* Theming surface */
      --hackathon-error-state-bg:           var(--bg-elevated, #1a2540);
      --hackathon-error-state-border-color: var(--accent-amber, #e5a11a);
      --hackathon-error-state-border:       1px solid var(--hackathon-error-state-border-color);
      --hackathon-error-state-radius:       12px;
      --hackathon-error-state-padding:      32px;
      --hackathon-error-state-title-color:  var(--accent-amber, #e5a11a);
      --hackathon-error-state-text-color:   var(--text-muted, #a8b2d1);
      --hackathon-error-state-title-size:   1rem;
      --hackathon-error-state-title-tracking: 0.12em;
      --hackathon-error-state-gap:          16px;

      /* Retry button (outline-pill in amber, per style guide §4 secondary). */
      --hackathon-error-state-button-color:        var(--accent-amber, #e5a11a);
      --hackathon-error-state-button-border:       2px solid var(--hackathon-error-state-button-color);
      --hackathon-error-state-button-radius:       999px;
      --hackathon-error-state-button-padding:      10px 24px;
      --hackathon-error-state-button-bg-hover:     rgba(229, 161, 26, 0.12);
      --hackathon-error-state-button-font-weight:  600;
      --hackathon-error-state-button-tracking:     0.04em;

      display: block;
    }

    .card {
      box-sizing: border-box;
      background: var(--hackathon-error-state-bg);
      border: var(--hackathon-error-state-border);
      border-radius: var(--hackathon-error-state-radius);
      padding: var(--hackathon-error-state-padding);
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--hackathon-error-state-gap);
    }

    .title {
      margin: 0;
      color: var(--hackathon-error-state-title-color);
      font-size: var(--hackathon-error-state-title-size);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: var(--hackathon-error-state-title-tracking);
      line-height: 1.3;
    }

    .message {
      margin: 0;
      color: var(--hackathon-error-state-text-color);
      font-size: 0.95rem;
      line-height: 1.5;
      max-width: 56ch;
    }

    .retry {
      margin-top: 8px;
      background: transparent;
      color: var(--hackathon-error-state-button-color);
      border: var(--hackathon-error-state-button-border);
      border-radius: var(--hackathon-error-state-button-radius);
      padding: var(--hackathon-error-state-button-padding);
      font: inherit;
      font-weight: var(--hackathon-error-state-button-font-weight);
      letter-spacing: var(--hackathon-error-state-button-tracking);
      cursor: pointer;
      transition: background-color 120ms ease;
    }

    .retry:hover,
    .retry:focus-visible {
      background: var(--hackathon-error-state-button-bg-hover);
      outline: none;
    }

    .retry:focus-visible {
      box-shadow: 0 0 0 3px rgba(229, 161, 26, 0.35);
    }
  `;

  private _onRetry(): void {
    this.dispatchEvent(new CustomEvent('retry-click', {
      detail: {},
      bubbles: true,
      composed: true,
    }));
  }

  render() {
    return html`
      <div class="card" role="alert" aria-live="assertive">
        ${this.title
          ? html`<h2 class="title">${this.title}</h2>`
          : null}
        ${this.message
          ? html`<p class="message">${this.message}</p>`
          : null}
        ${this.retryable
          ? html`<button
              type="button"
              class="retry"
              @click=${this._onRetry}
            >Try again</button>`
          : null}
      </div>
    `;
  }
}

customElements.define('hackathon-error-state', HackathonErrorState);
