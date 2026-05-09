import { LitElement, html, css } from 'alera--shared-js--lit';

/**
 * <hackathon-loading-state>
 *
 * Branded loading indicator. Two variants:
 *   - spinner  (default): brand-green logo motif with a soft pulsing
 *                         scale + opacity animation (logo-pulse).
 *   - skeleton: N rounded rectangle placeholders with a shimmer.
 *
 * Consumes theme tokens: --brand-green, --bg-elevated, --border.
 */
export class HackathonLoadingState extends LitElement {
  static properties = {
    variant: { type: String, reflect: true },
    lines:   { type: Number },
  };

  declare variant: 'spinner' | 'skeleton';
  declare lines: number;

  constructor() {
    super();
    this.variant = 'spinner';
    this.lines = 3;
  }

  static styles = css`
    :host {
      /* Theming surface — defaults pull from the global theme tokens
         set by /hackathon/ui-shared/theme, with fallbacks matching
         the Startup-State palette in the style guide. */
      --hackathon-loading-state-color:           var(--brand-green, #11df81);
      --hackathon-loading-state-skeleton-bg:     var(--bg-elevated, #1a2540);
      --hackathon-loading-state-skeleton-shimmer: var(--border, #374355);
      --hackathon-loading-state-size:            48px;
      --hackathon-loading-state-line-height:     14px;
      --hackathon-loading-state-line-gap:        12px;
      --hackathon-loading-state-line-radius:     4px;
      --hackathon-loading-state-padding:         24px;

      display: block;
      box-sizing: border-box;
      padding: var(--hackathon-loading-state-padding);
    }

    /* ---- Spinner variant -------------------------------------- */
    .spinner {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
    }

    .spinner svg {
      width: var(--hackathon-loading-state-size);
      height: var(--hackathon-loading-state-size);
      color: var(--hackathon-loading-state-color);
      animation: logo-pulse 2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
      transform-origin: center;
    }

    @keyframes logo-pulse {
      0%   { transform: scale(0.92); opacity: 0.55; filter: drop-shadow(0 0 0 currentColor); }
      50%  { transform: scale(1.0);  opacity: 1.0;  filter: drop-shadow(0 0 8px currentColor); }
      100% { transform: scale(0.92); opacity: 0.55; filter: drop-shadow(0 0 0 currentColor); }
    }

    /* ---- Skeleton variant ------------------------------------- */
    .skeleton {
      display: flex;
      flex-direction: column;
      gap: var(--hackathon-loading-state-line-gap);
      width: 100%;
    }

    .skeleton-line {
      height: var(--hackathon-loading-state-line-height);
      border-radius: var(--hackathon-loading-state-line-radius);
      background: linear-gradient(
        90deg,
        var(--hackathon-loading-state-skeleton-bg) 0%,
        var(--hackathon-loading-state-skeleton-shimmer) 50%,
        var(--hackathon-loading-state-skeleton-bg) 100%
      );
      background-size: 200% 100%;
      animation: shimmer 1.6s ease-in-out infinite;
    }

    /* Stagger widths so the skeleton looks like a paragraph,
       not a row of identical bars. The last line is always shorter. */
    .skeleton-line:nth-child(3n + 1) { width: 100%; }
    .skeleton-line:nth-child(3n + 2) { width: 92%; }
    .skeleton-line:nth-child(3n)     { width: 78%; }
    .skeleton-line:last-child        { width: 60%; }

    @keyframes shimmer {
      0%   { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }

    /* Honor users who'd rather not have motion. */
    @media (prefers-reduced-motion: reduce) {
      .spinner svg,
      .skeleton-line {
        animation-duration: 0s;
        animation-iteration-count: 1;
      }
    }
  `;

  render() {
    if (this.variant === 'skeleton') {
      const count = Math.max(1, this.lines | 0);
      const lines = Array.from({ length: count });
      return html`
        <div
          class="skeleton"
          role="status"
          aria-live="polite"
          aria-label="Loading"
        >
          ${lines.map(() => html`<div class="skeleton-line"></div>`)}
        </div>
      `;
    }

    // Spinner — Startup-State inverted-triangle logo motif.
    return html`
      <div
        class="spinner"
        role="status"
        aria-live="polite"
        aria-label="Loading"
      >
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <polygon
            points="24,4 44,40 4,40"
            fill="none"
            stroke="currentColor"
            stroke-width="3"
            stroke-linejoin="round"
          />
          <polygon
            points="24,16 34,34 14,34"
            fill="currentColor"
          />
        </svg>
      </div>
    `;
  }
}

customElements.define('hackathon-loading-state', HackathonLoadingState);
