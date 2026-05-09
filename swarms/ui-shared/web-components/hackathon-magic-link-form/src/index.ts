import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import { apiFetch } from 'webapp-core--webapp-core';

export class HackathonMagicLinkForm extends LitElement {
  static properties = {
    redirectUri: { type: String, attribute: 'redirect-uri' },
    _email: { state: true },
    _loading: { state: true },
    _sent: { state: true },
    _error: { state: true },
  };

  declare redirectUri: string;
  declare _email: string;
  declare _loading: boolean;
  declare _sent: boolean;
  declare _error: string;

  constructor() {
    super();
    this.redirectUri = '';
    this._email = '';
    this._loading = false;
    this._sent = false;
    this._error = '';
  }

  static styles = css`
    :host {
      --hackathon-magic-link-form-bg: var(--bg-elevated, #182438);
      --hackathon-magic-link-form-border: var(--border, #374355);
      --hackathon-magic-link-form-text: var(--text, #ffffff);
      --hackathon-magic-link-form-text-muted: var(--text-muted, #a8b2d1);
      --hackathon-magic-link-form-brand-green: var(--brand-green, #11df81);
      --hackathon-magic-link-form-brand-green-dark: var(--brand-green-dark, #04813e);
      --hackathon-magic-link-form-input-bg: var(--input-bg, #242d3d);
      --hackathon-magic-link-form-input-text: var(--input-text-dark, #ffffff);
      --hackathon-magic-link-form-error: #ff6b6b;
      --hackathon-magic-link-form-radius: 12px;
      --hackathon-magic-link-form-padding: 32px;
      --hackathon-magic-link-form-max-width: 440px;
      --hackathon-magic-link-form-font-size: var(--font-size-base, 18px);
      --hackathon-magic-link-form-font-family: var(
        --font-family-base,
        system-ui, -apple-system, sans-serif
      );

      display: block;
      font-family: var(--hackathon-magic-link-form-font-family);
      font-size: var(--hackathon-magic-link-form-font-size);
      color: var(--hackathon-magic-link-form-text);
    }

    .card {
      max-width: var(--hackathon-magic-link-form-max-width);
      margin: 0 auto;
      background: var(--hackathon-magic-link-form-bg);
      border: 1px solid var(--hackathon-magic-link-form-border);
      border-radius: var(--hackathon-magic-link-form-radius);
      padding: var(--hackathon-magic-link-form-padding);
      box-sizing: border-box;
    }

    h2 {
      margin: 0 0 8px;
      font-size: 1.4rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      color: var(--hackathon-magic-link-form-text);
    }

    p.lead {
      margin: 0 0 24px;
      color: var(--hackathon-magic-link-form-text-muted);
      font-size: 0.95rem;
      line-height: 1.5;
    }

    label {
      display: block;
      margin-bottom: 8px;
      font-weight: 600;
      font-size: 0.9rem;
      color: var(--hackathon-magic-link-form-text);
    }

    input[type='email'] {
      width: 100%;
      padding: 12px 16px;
      box-sizing: border-box;
      background: var(--hackathon-magic-link-form-input-bg);
      color: var(--hackathon-magic-link-form-input-text);
      border: 1px solid var(--hackathon-magic-link-form-border);
      border-radius: 8px;
      font-size: 1rem;
      font-family: inherit;
      outline: none;
    }

    input[type='email']:focus {
      border-color: var(--hackathon-magic-link-form-brand-green);
      box-shadow: 0 0 0 3px rgba(17, 223, 129, 0.18);
    }

    input[type='email']::placeholder {
      color: var(--hackathon-magic-link-form-text-muted);
    }

    button.submit {
      margin-top: 18px;
      width: 100%;
      padding: 12px 20px;
      background: var(--hackathon-magic-link-form-brand-green);
      color: var(--bg, #0d192d);
      border: 2px solid var(--hackathon-magic-link-form-brand-green);
      border-radius: 9999px;
      font-weight: 700;
      font-size: 1rem;
      letter-spacing: 0.02em;
      cursor: pointer;
      font-family: inherit;
    }

    button.submit:hover:not(:disabled) {
      background: var(--hackathon-magic-link-form-brand-green-dark, #0fa867);
      border-color: var(--hackathon-magic-link-form-brand-green-dark, #0fa867);
    }

    button.submit:disabled {
      opacity: 0.7;
      cursor: not-allowed;
    }

    .error {
      margin-top: 12px;
      padding: 10px 14px;
      background: rgba(255, 107, 107, 0.08);
      border: 1px solid rgba(255, 107, 107, 0.4);
      border-radius: 8px;
      color: var(--hackathon-magic-link-form-error);
      font-size: 0.9rem;
    }

    .success {
      text-align: center;
    }
    .success .check {
      width: 56px;
      height: 56px;
      margin: 0 auto 18px;
      color: var(--hackathon-magic-link-form-brand-green);
      display: block;
    }
    .success h2 {
      font-size: 1.5rem;
    }
    .success p {
      color: var(--hackathon-magic-link-form-text-muted);
      line-height: 1.55;
      margin: 0 0 18px;
    }
    .success .email-highlight {
      color: var(--hackathon-magic-link-form-text);
      font-weight: 600;
      word-break: break-all;
    }
    .success .resend {
      background: none;
      border: none;
      color: var(--hackathon-magic-link-form-brand-green);
      font-weight: 600;
      cursor: pointer;
      font-family: inherit;
      font-size: 0.9rem;
      padding: 4px 8px;
      text-decoration: underline;
      text-decoration-thickness: 3px;
      text-underline-offset: 4px;
    }
    .success .resend:hover { color: var(--hackathon-magic-link-form-brand-green-dark, #0fa867); }
  `;

  private async _onSubmit(e: Event) {
    e.preventDefault();
    if (this._loading) return;
    this._error = '';

    const input = this.shadowRoot!.querySelector<HTMLInputElement>('input[type="email"]');
    const email = (input?.value ?? '').trim();
    if (!email) {
      this._error = 'Please enter your email.';
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this._error = 'Please enter a valid email address.';
      return;
    }

    this._email = email;
    this._loading = true;

    const body: Record<string, unknown> = { email };
    if (this.redirectUri) body.redirectTo = this.redirectUri;

    try {
      await apiFetch('/webapp-core/auth/send-magic-link', {
        method: 'POST',
        body,
      });
      this._sent = true;
      this._loading = false;
      this.dispatchEvent(new CustomEvent('magic-link-sent', {
        detail: { email },
        bubbles: true,
        composed: true,
      }));
    } catch (err) {
      const message = (err as Error)?.message || 'Failed to send magic link. Please try again.';
      this._error = message;
      this._loading = false;
      this.dispatchEvent(new CustomEvent('magic-link-error', {
        detail: { message },
        bubbles: true,
        composed: true,
      }));
    }
  }

  private _onResend() {
    this._sent = false;
    this._error = '';
  }

  private _renderForm() {
    return html`
      <h2>Sign in</h2>
      <p class="lead">
        Enter your email and we'll send you a magic link to sign in.
      </p>
      <form @submit=${this._onSubmit} novalidate part="form">
        <label for="hackathon-magic-link-email">Email</label>
        <input
          id="hackathon-magic-link-email"
          type="email"
          autocomplete="email"
          required
          placeholder="you@example.com"
          ?disabled=${this._loading}
          part="input"
        />
        <button
          type="submit"
          class="submit"
          ?disabled=${this._loading}
          part="submit-button"
        >
          ${this._loading ? 'Sending…' : 'Send magic link'}
        </button>
        ${this._error
          ? html`<div class="error" role="alert" part="error">${this._error}</div>`
          : nothing}
      </form>
    `;
  }

  private _renderSuccess() {
    return html`
      <div class="success" part="success">
        <svg class="check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
        </svg>
        <h2>Check your inbox</h2>
        <p>
          We sent a sign-in link to
          <span class="email-highlight">${this._email}</span>.
          Click the link in your email to finish signing in.
        </p>
        <button class="resend" type="button" @click=${this._onResend} part="resend-button">
          Use a different email
        </button>
      </div>
    `;
  }

  render() {
    return html`
      <div class="card" part="card">
        ${this._sent ? this._renderSuccess() : this._renderForm()}
      </div>
    `;
  }
}

customElements.define('hackathon-magic-link-form', HackathonMagicLinkForm);
