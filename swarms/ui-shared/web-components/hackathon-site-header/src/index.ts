import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import {
  init as webappCoreInit,
  getUser,
  refreshUser,
  logout,
  type AuthUser,
} from 'webapp-core--webapp-core';

export class HackathonSiteHeader extends LitElement {
  static properties = {
    currentPage: { type: String, attribute: 'current-page', reflect: true },
    _user: { state: true },
    _menuOpen: { state: true },
  };

  declare currentPage: string;
  declare _user: AuthUser | null;
  declare _menuOpen: boolean;

  private _authChangedHandler: (() => void) | null = null;
  private _docClickHandler: ((e: MouseEvent) => void) | null = null;

  constructor() {
    super();
    this.currentPage = '';
    this._user = null;
    this._menuOpen = false;
  }

  static styles = css`
    :host {
      /* Theme tokens with sensible fallbacks */
      --hackathon-site-header-bg: var(--bg, #0d192d);
      --hackathon-site-header-border: var(--border, #374355);
      --hackathon-site-header-text: var(--text, #ffffff);
      --hackathon-site-header-text-muted: var(--text-muted, #a8b2d1);
      --hackathon-site-header-brand-green: var(--brand-green, #11df81);
      --hackathon-site-header-brand-green-dark: var(--brand-green-dark, #04813e);
      --hackathon-site-header-elevated: var(--bg-elevated, #1a2740);
      --hackathon-site-header-font-size: var(--font-size-base, 18px);
      --hackathon-site-header-padding-y: 18px;
      --hackathon-site-header-padding-x: 32px;
      --hackathon-site-header-max-width: 1200px;
      --hackathon-site-header-active-underline: var(--brand-green, #11df81);

      display: block;
      background: var(--hackathon-site-header-bg);
      border-bottom: 1px solid var(--hackathon-site-header-border);
      color: var(--hackathon-site-header-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
      font-size: var(--hackathon-site-header-font-size);
    }

    .bar {
      max-width: var(--hackathon-site-header-max-width);
      margin: 0 auto;
      padding: var(--hackathon-site-header-padding-y) var(--hackathon-site-header-padding-x);
      display: flex;
      align-items: center;
      gap: 32px;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      color: var(--hackathon-site-header-text);
      text-decoration: none;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      font-size: 0.95rem;
    }

    .brand:hover { color: var(--hackathon-site-header-brand-green); }

    .brand-mark {
      width: 28px;
      height: 28px;
      flex-shrink: 0;
      color: var(--hackathon-site-header-brand-green);
    }

    nav.product-nav {
      display: flex;
      align-items: center;
      gap: 28px;
      flex: 1;
    }

    nav.product-nav a {
      color: var(--hackathon-site-header-text);
      text-decoration: none;
      font-weight: 600;
      font-size: 0.95rem;
      padding: 6px 0;
      border-bottom: 2px solid transparent;
      transition: border-color 0.15s ease, color 0.15s ease;
    }

    nav.product-nav a:hover {
      color: var(--hackathon-site-header-brand-green);
    }

    nav.product-nav a.active {
      color: var(--hackathon-site-header-brand-green);
      border-bottom-color: var(--hackathon-site-header-active-underline);
    }

    .extra {
      display: inline-flex;
      align-items: center;
      gap: 16px;
    }

    .auth {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      position: relative;
    }

    /* Filled-pill primary button */
    button.login-pill {
      background: var(--hackathon-site-header-brand-green);
      color: var(--hackathon-site-header-bg);
      border: 2px solid var(--hackathon-site-header-brand-green);
      border-radius: 9999px;
      padding: 8px 22px;
      font-weight: 700;
      font-size: 0.95rem;
      cursor: pointer;
      font-family: inherit;
      letter-spacing: 0.02em;
    }
    button.login-pill:hover {
      background: var(--hackathon-site-header-brand-green-dark, #0fa867);
      border-color: var(--hackathon-site-header-brand-green-dark, #0fa867);
    }

    /* User menu trigger — subdued */
    button.user-trigger {
      background: transparent;
      color: var(--hackathon-site-header-text);
      border: 1px solid var(--hackathon-site-header-border);
      border-radius: 9999px;
      padding: 6px 14px;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      max-width: 240px;
    }
    button.user-trigger:hover {
      border-color: var(--hackathon-site-header-brand-green);
    }
    button.user-trigger .email {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 180px;
    }
    button.user-trigger .chevron {
      width: 14px;
      height: 14px;
      color: var(--hackathon-site-header-text-muted);
      flex-shrink: 0;
    }

    .menu {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      min-width: 220px;
      background: var(--hackathon-site-header-elevated);
      border: 1px solid var(--hackathon-site-header-border);
      border-radius: 8px;
      box-shadow: 0 10px 30px -8px rgba(0, 0, 0, 0.6);
      padding: 6px;
      z-index: 50;
    }
    .menu a, .menu button {
      display: block;
      width: 100%;
      text-align: left;
      padding: 9px 12px;
      background: none;
      border: none;
      color: var(--hackathon-site-header-text);
      font-size: 0.95rem;
      font-weight: 600;
      font-family: inherit;
      text-decoration: none;
      border-radius: 4px;
      cursor: pointer;
    }
    .menu a:hover, .menu button:hover {
      background: rgba(17, 223, 129, 0.1);
      color: var(--hackathon-site-header-brand-green);
    }
    .menu .divider {
      height: 1px;
      background: var(--hackathon-site-header-border);
      margin: 4px 0;
    }
    .menu .header-email {
      padding: 8px 12px;
      color: var(--hackathon-site-header-text-muted);
      font-size: 0.8rem;
      font-weight: 500;
      word-break: break-all;
    }

    @media (max-width: 720px) {
      .bar {
        flex-wrap: wrap;
        gap: 16px;
        padding: 14px 18px;
      }
      nav.product-nav {
        order: 3;
        flex-basis: 100%;
        gap: 18px;
      }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    // Init webapp-core (idempotent — duplicate init() is a no-op with a warning).
    webappCoreInit({ autoCheckAuth: true }).then(() => {
      this._user = getUser();
    }).catch(() => {
      this._user = null;
    });

    this._authChangedHandler = () => {
      this._user = getUser();
    };
    document.addEventListener('webapp-core:auth-changed', this._authChangedHandler);
    window.addEventListener('auth-state-changed', this._handleExternalAuthChange);

    this._docClickHandler = (e: MouseEvent) => {
      if (!this._menuOpen) return;
      const path = e.composedPath();
      if (!path.includes(this)) {
        this._menuOpen = false;
      }
    };
    document.addEventListener('click', this._docClickHandler);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._authChangedHandler) {
      document.removeEventListener('webapp-core:auth-changed', this._authChangedHandler);
    }
    window.removeEventListener('auth-state-changed', this._handleExternalAuthChange);
    if (this._docClickHandler) {
      document.removeEventListener('click', this._docClickHandler);
    }
  }

  private _handleExternalAuthChange = async () => {
    await refreshUser();
    this._user = getUser();
  };

  private _onLoginClick(e: Event) {
    e.preventDefault();
    this.dispatchEvent(new CustomEvent('header-login-click', {
      bubbles: true,
      composed: true,
      detail: {},
    }));
  }

  private _toggleMenu(e: Event) {
    e.stopPropagation();
    this._menuOpen = !this._menuOpen;
  }

  private async _onLogout(e: Event) {
    e.preventDefault();
    this._menuOpen = false;
    await logout();
    this._user = null;
  }

  private _renderBrandMark() {
    // Inverted-triangle Startup State motif.
    return html`
      <svg class="brand-mark" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
        <polygon points="2,4 30,4 16,28" />
      </svg>
    `;
  }

  private _renderAuth() {
    if (!this._user) {
      return html`
        <button class="login-pill" @click=${this._onLoginClick} part="login-button">
          Login
        </button>
      `;
    }
    const email = this._user.email;
    return html`
      <button
        class="user-trigger"
        @click=${this._toggleMenu}
        aria-expanded=${this._menuOpen ? 'true' : 'false'}
        aria-haspopup="menu"
        part="user-trigger"
      >
        <span class="email">${email}</span>
        <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>
      ${this._menuOpen
        ? html`
            <div class="menu" role="menu" part="user-menu">
              <div class="header-email">${email}</div>
              <div class="divider"></div>
              <a href="/hackathon/my-startups" role="menuitem">My Startups</a>
              <div class="divider"></div>
              <button @click=${this._onLogout} role="menuitem" part="logout-button">Logout</button>
            </div>
          `
        : nothing}
    `;
  }

  render() {
    const isResources = this.currentPage === 'resources';
    const isDirectory = this.currentPage === 'directory';
    return html`
      <div class="bar" part="bar">
        <a class="brand" href="/" part="brand">
          ${this._renderBrandMark()}
          <span>Startup State</span>
        </a>
        <nav class="product-nav" part="nav" aria-label="Product navigation">
          <a
            href="/hackathon/resources"
            class=${isResources ? 'active' : ''}
            aria-current=${isResources ? 'page' : 'false'}
          >Resources</a>
          <a
            href="/hackathon/directory"
            class=${isDirectory ? 'active' : ''}
            aria-current=${isDirectory ? 'page' : 'false'}
          >Directory</a>
        </nav>
        <div class="extra"><slot></slot></div>
        <div class="auth" part="auth">${this._renderAuth()}</div>
      </div>
    `;
  }
}

customElements.define('hackathon-site-header', HackathonSiteHeader);
