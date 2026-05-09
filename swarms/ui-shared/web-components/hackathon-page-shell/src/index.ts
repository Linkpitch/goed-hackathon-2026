import { LitElement, html, css } from 'alera--shared-js--lit';

// Side-effect imports — bring header & footer custom elements into the registry
// when the shell is bundled or imported individually.
import 'hackathon--ui-shared--hackathon-site-header';
import 'hackathon--ui-shared--hackathon-site-footer';

export class HackathonPageShell extends LitElement {
  static properties = {
    currentPage: { type: String, attribute: 'current-page', reflect: true },
    // When set, the shell's .content wrapper is rendered without a max-width
    // or horizontal padding, so the slotted page can do its own full-bleed
    // banding (alternating section backgrounds, edge-to-edge hero, etc.).
    // Page-side CSS is responsible for its own container widths in this mode.
    fullBleed:   { type: Boolean, attribute: 'full-bleed', reflect: true },
  };

  declare currentPage: string;
  declare fullBleed: boolean;

  constructor() {
    super();
    this.currentPage = '';
    this.fullBleed = false;
  }

  static styles = css`
    :host {
      --hackathon-page-shell-bg: var(--bg, #0d192d);
      --hackathon-page-shell-text: var(--text, #ffffff);
      --hackathon-page-shell-font-size: var(--font-size-base, 18px);
      --hackathon-page-shell-line-height: var(--line-height-base, 1.55);
      --hackathon-page-shell-max-width: 1200px;
      --hackathon-page-shell-padding-x: 32px;
      --hackathon-page-shell-section-rhythm: 65px;
      --hackathon-page-shell-font-family: var(
        --font-family-base,
        system-ui, -apple-system, sans-serif
      );

      display: flex;
      flex-direction: column;
      min-height: 100vh;
      background: var(--hackathon-page-shell-bg);
      color: var(--hackathon-page-shell-text);
      font-family: var(--hackathon-page-shell-font-family);
      font-size: var(--hackathon-page-shell-font-size);
      line-height: var(--hackathon-page-shell-line-height);
    }

    main {
      flex: 1;
      width: 100%;
      box-sizing: border-box;
    }

    .content {
      max-width: var(--hackathon-page-shell-max-width);
      margin: 0 auto;
      padding-left: var(--hackathon-page-shell-padding-x);
      padding-right: var(--hackathon-page-shell-padding-x);
      padding-top: var(--hackathon-page-shell-section-rhythm);
      padding-bottom: var(--hackathon-page-shell-section-rhythm);
      box-sizing: border-box;
    }

    /* Full-bleed mode: page owns its own width + padding for editorial
       layouts that need alternating full-width bands. */
    :host([full-bleed]) .content {
      max-width: none;
      padding: 0;
    }

    @media (max-width: 720px) {
      :host {
        --hackathon-page-shell-padding-x: 18px;
        --hackathon-page-shell-section-rhythm: 40px;
      }
    }
  `;

  render() {
    return html`
      <hackathon-site-header
        current-page=${this.currentPage}
        part="header"
      ></hackathon-site-header>
      <main part="main">
        <div class="content" part="content">
          <slot></slot>
        </div>
      </main>
      <hackathon-site-footer part="footer"></hackathon-site-footer>
    `;
  }
}

customElements.define('hackathon-page-shell', HackathonPageShell);
