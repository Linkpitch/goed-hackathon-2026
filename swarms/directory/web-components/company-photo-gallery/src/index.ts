import { LitElement, html, css, nothing } from 'alera--shared-js--lit';

/**
 * <company-photo-gallery>
 *
 * Full-bleed swipeable carousel of photos for a startup detail page.
 * Renders nothing when `photos` is empty. Single-image case renders
 * the image without dots or arrows.
 *
 * - Native horizontal scroll-snap drives swipe on mobile.
 * - Arrow buttons render only on hover-capable pointer devices.
 * - Dot indicators below the carousel — tap to scroll to slide.
 * - Keyboard left/right when focused.
 * - First image loads eagerly; the rest are `loading="lazy"`.
 * - No auto-rotate, no srcset (v1), no lightbox click-through.
 *
 * Emits `gallery-photo-change` with `{ index, url }` when the active
 * slide changes.
 */
export class CompanyPhotoGallery extends LitElement {
  static properties = {
    photos:        { type: Array },
    _activeIndex:  { type: Number, state: true },
  };

  declare photos: string[];
  declare _activeIndex: number;

  private _scrollEl: HTMLElement | null = null;
  private _scrollHandler = (): void => this._handleScroll();
  private _scrollRaf = 0;

  constructor() {
    super();
    this.photos = [];
    this._activeIndex = 0;
  }

  static styles = css`
    :host {
      --company-photo-gallery-aspect:               16 / 9;
      --company-photo-gallery-radius:               12px;
      --company-photo-gallery-bg:                   var(--bg-elevated, #2f3d5a);

      --company-photo-gallery-dot-active-color:     var(--brand-green, #11df81);
      --company-photo-gallery-dot-inactive-color:   var(--text-muted, #a8b2d1);
      --company-photo-gallery-dot-size:             8px;
      --company-photo-gallery-dot-gap:              10px;
      --company-photo-gallery-dot-row-margin-top:   14px;

      --company-photo-gallery-arrow-bg:             rgba(13, 25, 45, 0.7);
      --company-photo-gallery-arrow-color:          var(--text, #ffffff);
      --company-photo-gallery-arrow-size:           40px;
      --company-photo-gallery-arrow-radius:         50%;
      --company-photo-gallery-arrow-border:         1px solid rgba(255, 255, 255, 0.18);

      display: block;
      width: 100%;
    }

    .root {
      position: relative;
      width: 100%;
      display: flex;
      flex-direction: column;
    }

    .frame {
      position: relative;
      width: 100%;
      aspect-ratio: var(--company-photo-gallery-aspect);
      background: var(--company-photo-gallery-bg);
      border-radius: var(--company-photo-gallery-radius);
      overflow: hidden;
    }

    .track {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: row;
      width: 100%;
      height: 100%;
      overflow-x: auto;
      overflow-y: hidden;
      scroll-snap-type: x mandatory;
      scroll-behavior: smooth;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
    }

    .track::-webkit-scrollbar {
      display: none;
    }

    .slide {
      flex: 0 0 100%;
      width: 100%;
      height: 100%;
      scroll-snap-align: center;
      scroll-snap-stop: always;
      display: block;
    }

    .slide img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .arrow {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      display: none;
      align-items: center;
      justify-content: center;
      width: var(--company-photo-gallery-arrow-size);
      height: var(--company-photo-gallery-arrow-size);
      border-radius: var(--company-photo-gallery-arrow-radius);
      background: var(--company-photo-gallery-arrow-bg);
      color: var(--company-photo-gallery-arrow-color);
      border: var(--company-photo-gallery-arrow-border);
      cursor: pointer;
      font: inherit;
      padding: 0;
      backdrop-filter: blur(8px);
      transition: opacity 0.15s ease, transform 0.15s ease;
    }

    .arrow:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .arrow:focus-visible {
      outline: 2px solid var(--company-photo-gallery-dot-active-color);
      outline-offset: 2px;
    }

    .arrow svg {
      width: 18px;
      height: 18px;
    }

    .arrow--prev { left: 12px; }
    .arrow--next { right: 12px; }

    @media (hover: hover) {
      .arrow {
        display: inline-flex;
      }
    }

    .dots {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: var(--company-photo-gallery-dot-gap);
      margin-top: var(--company-photo-gallery-dot-row-margin-top);
      padding: 0;
      list-style: none;
    }

    .dot {
      width: var(--company-photo-gallery-dot-size);
      height: var(--company-photo-gallery-dot-size);
      border-radius: 50%;
      border: 1px solid var(--company-photo-gallery-dot-inactive-color);
      background: transparent;
      padding: 0;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
    }

    .dot[aria-current="true"] {
      background: var(--company-photo-gallery-dot-active-color);
      border-color: var(--company-photo-gallery-dot-active-color);
      transform: scale(1.15);
    }

    .dot:focus-visible {
      outline: 2px solid var(--company-photo-gallery-dot-active-color);
      outline-offset: 3px;
    }
  `;

  // ----------------------------------------------------------
  // Lifecycle
  // ----------------------------------------------------------

  connectedCallback(): void {
    super.connectedCallback();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._scrollEl) {
      this._scrollEl.removeEventListener('scroll', this._scrollHandler);
      this._scrollEl = null;
    }
    if (this._scrollRaf) {
      cancelAnimationFrame(this._scrollRaf);
      this._scrollRaf = 0;
    }
  }

  updated(changedProps: Map<string, unknown>): void {
    if (changedProps.has('photos')) {
      this._activeIndex = 0;
      // Reset scroll position to slide 0 when photos change.
      const track = this.renderRoot.querySelector('.track') as HTMLElement | null;
      if (track) track.scrollLeft = 0;
    }

    // Bind scroll listener whenever the track exists.
    const track = this.renderRoot.querySelector('.track') as HTMLElement | null;
    if (track && track !== this._scrollEl) {
      if (this._scrollEl) {
        this._scrollEl.removeEventListener('scroll', this._scrollHandler);
      }
      this._scrollEl = track;
      track.addEventListener('scroll', this._scrollHandler, { passive: true });
    } else if (!track && this._scrollEl) {
      this._scrollEl.removeEventListener('scroll', this._scrollHandler);
      this._scrollEl = null;
    }
  }

  // ----------------------------------------------------------
  // Behavior
  // ----------------------------------------------------------

  private _handleScroll(): void {
    if (this._scrollRaf) return;
    this._scrollRaf = requestAnimationFrame(() => {
      this._scrollRaf = 0;
      const track = this._scrollEl;
      if (!track) return;
      const slideWidth = track.clientWidth;
      if (slideWidth <= 0) return;
      const index = Math.round(track.scrollLeft / slideWidth);
      if (index !== this._activeIndex && index >= 0 && index < this.photos.length) {
        this._activeIndex = index;
        this._emitChange(index);
      }
    });
  }

  private _emitChange(index: number): void {
    const url = this.photos[index];
    if (!url) return;
    this.dispatchEvent(new CustomEvent('gallery-photo-change', {
      detail: { index, url },
      bubbles: true,
      composed: true,
    }));
  }

  private _scrollTo(index: number): void {
    const track = this.renderRoot.querySelector('.track') as HTMLElement | null;
    if (!track) return;
    const clamped = Math.max(0, Math.min(this.photos.length - 1, index));
    track.scrollTo({
      left: clamped * track.clientWidth,
      behavior: 'smooth',
    });
  }

  private _onPrev = (): void => this._scrollTo(this._activeIndex - 1);
  private _onNext = (): void => this._scrollTo(this._activeIndex + 1);

  private _onDotClick = (e: Event): void => {
    const idx = Number((e.currentTarget as HTMLElement).dataset.index);
    if (Number.isFinite(idx)) this._scrollTo(idx);
  };

  private _onKeydown = (e: KeyboardEvent): void => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this._scrollTo(this._activeIndex - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      this._scrollTo(this._activeIndex + 1);
    }
  };

  // ----------------------------------------------------------
  // Render
  // ----------------------------------------------------------

  render() {
    if (!Array.isArray(this.photos) || this.photos.length === 0) return nothing;

    const photos = this.photos;
    const single = photos.length === 1;
    const atStart = this._activeIndex <= 0;
    const atEnd = this._activeIndex >= photos.length - 1;

    return html`
      <div
        class="root"
        role="region"
        aria-roledescription="carousel"
        aria-label="Company photo gallery"
        tabindex="0"
        @keydown=${this._onKeydown}
      >
        <div class="frame">
          <div class="track">
            ${photos.map((url, i) => html`
              <div
                class="slide"
                role="group"
                aria-roledescription="slide"
                aria-label=${`Photo ${i + 1} of ${photos.length}`}
              >
                <img
                  src=${url}
                  alt=""
                  loading=${i === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  sizes="100vw"
                />
              </div>
            `)}
          </div>

          ${single ? nothing : html`
            <button
              class="arrow arrow--prev"
              type="button"
              aria-label="Previous photo"
              ?disabled=${atStart}
              @click=${this._onPrev}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="15 18 9 12 15 6"></polyline>
              </svg>
            </button>
            <button
              class="arrow arrow--next"
              type="button"
              aria-label="Next photo"
              ?disabled=${atEnd}
              @click=${this._onNext}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </button>
          `}
        </div>

        ${single ? nothing : html`
          <ol class="dots" role="tablist" aria-label="Photo navigation">
            ${photos.map((_, i) => html`
              <li>
                <button
                  class="dot"
                  type="button"
                  role="tab"
                  data-index=${i}
                  aria-current=${i === this._activeIndex ? 'true' : 'false'}
                  aria-label=${`Go to photo ${i + 1}`}
                  @click=${this._onDotClick}
                ></button>
              </li>
            `)}
          </ol>
        `}
      </div>
    `;
  }
}

customElements.define('company-photo-gallery', CompanyPhotoGallery);
