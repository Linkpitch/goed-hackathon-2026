import { LitElement, html, css } from 'alera--shared-js--lit';

export class HackathonSiteFooter extends LitElement {
  static styles = css`
    :host {
      --hackathon-site-footer-bg: var(--bg, #0d192d);
      --hackathon-site-footer-bg-deep: #07101f;
      --hackathon-site-footer-bg-utah: #2a2a2a;
      --hackathon-site-footer-connect-bg: #182438;
      --hackathon-site-footer-text: var(--text, #ffffff);
      --hackathon-site-footer-text-muted: var(--text-muted, #a8b2d1);
      --hackathon-site-footer-brand-green: var(--brand-green, #11df81);
      --hackathon-site-footer-border: var(--border, #374355);
      --hackathon-site-footer-padding-x: 32px;
      --hackathon-site-footer-max-width: 1200px;
      --hackathon-site-footer-font-size: var(--font-size-base, 18px);

      display: block;
      color: var(--hackathon-site-footer-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
      font-size: var(--hackathon-site-footer-font-size);
    }

    .container {
      max-width: var(--hackathon-site-footer-max-width);
      margin: 0 auto;
      padding-left: var(--hackathon-site-footer-padding-x);
      padding-right: var(--hackathon-site-footer-padding-x);
    }

    /* "Let's connect" thin bar */
    .connect-bar {
      background: var(--hackathon-site-footer-connect-bg);
    }
    .connect-bar .container {
      display: flex;
      align-items: center;
      gap: 18px;
      padding-top: 10px;
      padding-bottom: 10px;
      font-size: 0.95rem;
    }
    .connect-bar .label {
      color: var(--hackathon-site-footer-text);
      font-weight: 600;
      margin-right: 6px;
    }
    .connect-bar .icons {
      display: inline-flex;
      align-items: center;
      gap: 16px;
    }
    .connect-bar a {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--hackathon-site-footer-text);
      width: 22px;
      height: 22px;
    }
    .connect-bar a:hover { color: var(--hackathon-site-footer-brand-green); }
    .connect-bar svg {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }

    /* Main footer */
    .main {
      background: var(--hackathon-site-footer-bg-deep);
    }
    .main .container {
      display: grid;
      grid-template-columns: 1.4fr 1.2fr 1fr;
      gap: 48px;
      padding-top: 48px;
      padding-bottom: 48px;
    }

    .col h3 {
      margin: 0 0 14px;
      font-size: 0.85rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--hackathon-site-footer-text);
    }

    .brand-mark {
      display: inline-flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 18px;
    }
    .brand-mark svg {
      width: 40px;
      height: 40px;
      color: var(--hackathon-site-footer-brand-green);
    }
    .brand-mark .wordmark {
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      font-size: 1.1rem;
      line-height: 1.1;
      color: var(--hackathon-site-footer-text);
    }
    .brand-mark .wordmark .sub {
      display: block;
      font-size: 0.85rem;
      letter-spacing: 0.18em;
      color: var(--hackathon-site-footer-text-muted);
      font-weight: 600;
    }

    .attribution {
      color: var(--hackathon-site-footer-text-muted);
      line-height: 1.55;
      font-size: 0.95rem;
    }
    .attribution a {
      color: var(--hackathon-site-footer-brand-green);
      font-weight: 600;
      text-decoration: underline;
      text-decoration-thickness: 2px;
      text-underline-offset: 3px;
    }
    .attribution p { margin: 0 0 10px; }

    .links {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .links li { margin-bottom: 10px; }
    .links a {
      color: var(--hackathon-site-footer-text);
      font-weight: 600;
      text-decoration: none;
      font-size: 0.95rem;
    }
    .links a:hover {
      color: var(--hackathon-site-footer-brand-green);
      text-decoration: underline;
      text-decoration-thickness: 3px;
      text-underline-offset: 4px;
    }

    /* Utah.gov bottom bar */
    .utah-bar {
      background: var(--hackathon-site-footer-bg-utah);
      border-top: 1px solid var(--hackathon-site-footer-border);
    }
    .utah-bar .container {
      display: flex;
      align-items: center;
      gap: 28px;
      flex-wrap: wrap;
      padding-top: 16px;
      padding-bottom: 16px;
      font-size: 0.85rem;
      color: var(--hackathon-site-footer-text-muted);
    }
    .utah-bar .wordmark {
      font-weight: 800;
      letter-spacing: 0.18em;
      color: var(--hackathon-site-footer-text);
      font-size: 1rem;
    }
    .utah-bar .official { color: var(--hackathon-site-footer-text-muted); }
    .utah-bar .stat-links {
      list-style: none;
      padding: 0;
      margin: 0 0 0 auto;
      display: inline-flex;
      flex-wrap: wrap;
      gap: 18px;
    }
    .utah-bar .stat-links a {
      color: var(--hackathon-site-footer-text-muted);
      text-decoration: none;
    }
    .utah-bar .stat-links a:hover {
      color: var(--hackathon-site-footer-text);
      text-decoration: underline;
      text-decoration-thickness: 2px;
      text-underline-offset: 3px;
    }

    @media (max-width: 720px) {
      .main .container {
        grid-template-columns: 1fr;
        gap: 32px;
        padding-top: 32px;
        padding-bottom: 32px;
      }
      .utah-bar .container {
        gap: 14px;
      }
      .utah-bar .stat-links { margin-left: 0; gap: 12px; }
    }
  `;

  private _renderConnectIcons() {
    return html`
      <a href="https://www.facebook.com/businessutah" aria-label="Facebook" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 24 24"><path d="M13.5 21v-7.5h2.55l.4-3h-2.95V8.6c0-.86.27-1.45 1.5-1.45H16.6V4.5c-.3-.05-1.34-.13-2.55-.13-2.52 0-4.25 1.54-4.25 4.36V10.5H7v3h2.8V21h3.7z"/></svg>
      </a>
      <a href="https://www.instagram.com/businessutah" aria-label="Instagram" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 24 24"><path d="M12 2.2c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.06.41 2.23.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.23-.22.56-.48.96-.9 1.38-.42.42-.82.68-1.38.9-.42.16-1.06.36-2.23.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.23-.41a3.7 3.7 0 0 1-1.38-.9 3.7 3.7 0 0 1-.9-1.38c-.16-.42-.36-1.06-.41-2.23C2.21 15.58 2.2 15.2 2.2 12s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.06-.36 2.23-.41C8.42 2.21 8.8 2.2 12 2.2zM12 0C8.74 0 8.33.01 7.05.07 5.78.13 4.9.33 4.14.63a5.9 5.9 0 0 0-2.13 1.38A5.9 5.9 0 0 0 .63 4.14C.33 4.9.13 5.78.07 7.05.01 8.33 0 8.74 0 12s.01 3.67.07 4.95c.06 1.27.26 2.15.56 2.91.31.79.73 1.46 1.38 2.13.67.65 1.34 1.07 2.13 1.38.76.3 1.64.5 2.91.56C8.33 23.99 8.74 24 12 24s3.67-.01 4.95-.07c1.27-.06 2.15-.26 2.91-.56a5.9 5.9 0 0 0 2.13-1.38 5.9 5.9 0 0 0 1.38-2.13c.3-.76.5-1.64.56-2.91.06-1.28.07-1.69.07-4.95s-.01-3.67-.07-4.95c-.06-1.27-.26-2.15-.56-2.91a5.9 5.9 0 0 0-1.38-2.13A5.9 5.9 0 0 0 19.86.63c-.76-.3-1.64-.5-2.91-.56C15.67.01 15.26 0 12 0zm0 5.84a6.16 6.16 0 1 0 0 12.32 6.16 6.16 0 0 0 0-12.32zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.85a1.44 1.44 0 1 0 0 2.88 1.44 1.44 0 0 0 0-2.88z"/></svg>
      </a>
      <a href="https://x.com/businessutah" aria-label="X" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 24 24"><path d="M23 4.6c-.8.36-1.7.6-2.6.7a4.6 4.6 0 0 0 2-2.5c-.9.5-1.8.9-2.8 1.1a4.5 4.5 0 0 0-7.7 4.1A12.8 12.8 0 0 1 1.7 3.2a4.5 4.5 0 0 0 1.4 6.1c-.7 0-1.4-.2-2-.5v.1c0 2.2 1.5 4 3.6 4.4-.4.1-.8.2-1.2.2-.3 0-.6 0-.9-.1.6 1.8 2.3 3.1 4.3 3.1A9 9 0 0 1 1 18.4 12.7 12.7 0 0 0 7.9 20.4c8.3 0 12.8-6.9 12.8-12.8v-.6c.9-.6 1.7-1.4 2.3-2.4z"/></svg>
      </a>
      <a href="https://www.linkedin.com/company/businessutah/" aria-label="LinkedIn" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 24 24"><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.05-1.86-3.05-1.86 0-2.15 1.45-2.15 2.95v5.67H9.34V9h3.41v1.56h.05a3.74 3.74 0 0 1 3.36-1.84c3.6 0 4.26 2.37 4.26 5.45v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45C23.2 24 24 23.23 24 22.28V1.72C24 .77 23.2 0 22.22 0z"/></svg>
      </a>
      <a href="https://www.youtube.com/channel/UC8Ombh9mGzeKq_KzKyA1oeA" aria-label="YouTube" target="_blank" rel="noreferrer">
        <svg viewBox="0 0 24 24"><path d="M23.5 6.5a3 3 0 0 0-2.1-2.1C19.5 4 12 4 12 4s-7.5 0-9.4.4A3 3 0 0 0 .5 6.5C.1 8.4.1 12 .1 12s0 3.6.4 5.5c.2 1 .9 1.8 2.1 2.1C4.5 20 12 20 12 20s7.5 0 9.4-.4a3 3 0 0 0 2.1-2.1c.4-1.9.4-5.5.4-5.5s0-3.6-.4-5.5zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>
      </a>
      <a href="mailto:startup@utah.gov" aria-label="Email">
        <svg viewBox="0 0 24 24"><path d="M22 6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6zm-2 0l-8 5-8-5h16zm0 12H4V8l8 5 8-5v10z"/></svg>
      </a>
      <a href="tel:+18015388680" aria-label="Phone">
        <svg viewBox="0 0 24 24"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A18 18 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.24.2 2.45.57 3.57a1 1 0 0 1-.24 1.02l-2.21 2.2z"/></svg>
      </a>
    `;
  }

  render() {
    return html`
      <footer part="footer">
        <div class="connect-bar" part="connect-bar">
          <div class="container">
            <span class="label">Let's connect</span>
            <span class="icons">${this._renderConnectIcons()}</span>
          </div>
        </div>

        <div class="main" part="main">
          <div class="container">
            <div class="col">
              <div class="brand-mark">
                <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
                  <polygon points="2,4 30,4 16,28" />
                </svg>
                <span class="wordmark">
                  Startup
                  <span class="sub">State</span>
                </span>
              </div>
              <div class="attribution">
                <p>
                  Utah Governor's Office of<br />
                  Economic Opportunity (GOEO)<br />
                  60 East South Temple, Suite 300<br />
                  Salt Lake City, Utah 84111-1041
                </p>
                <p><a href="mailto:startup@utah.gov">startup@utah.gov</a></p>
              </div>
            </div>

            <div class="col">
              <h3>Journey</h3>
              <ul class="links">
                <li><a href="/hackathon/resources">Startup Resources</a></li>
                <li><a href="/hackathon/directory">Startup Directory</a></li>
              </ul>
            </div>

            <div class="col">
              <h3>About</h3>
              <div class="attribution">
                <p>
                  This site augments
                  <a href="https://startup.utah.gov" target="_blank" rel="noreferrer">startup.utah.gov</a>
                  with founder-focused tools.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div class="utah-bar" part="utah-bar">
          <div class="container">
            <span class="wordmark">UTAH</span>
            <span class="official">An official state of Utah website</span>
            <ul class="stat-links">
              <li><a href="https://utah.gov" target="_blank" rel="noreferrer">Utah.gov</a></li>
              <li><a href="https://utah.gov/index.html" target="_blank" rel="noreferrer">Home</a></li>
              <li><a href="https://startup.utah.gov/brand/" target="_blank" rel="noreferrer">Media and Press</a></li>
              <li><a href="https://utah.gov/disclaimer.html" target="_blank" rel="noreferrer">Terms of Use</a></li>
              <li><a href="https://utah.gov/privacypolicy.html" target="_blank" rel="noreferrer">Privacy Policy</a></li>
              <li><a href="https://utah.gov/accessibility.html" target="_blank" rel="noreferrer">Accessibility Policy</a></li>
              <li><a href="https://www.utah.gov/support/translate.html" target="_blank" rel="noreferrer">Translate</a></li>
            </ul>
          </div>
        </div>
      </footer>
    `;
  }
}

customElements.define('hackathon-site-footer', HackathonSiteFooter);
