import { LitElement, html, css, nothing } from 'alera--shared-js--lit';
import api from 'hackathon--api--api';

/**
 * <featured-hero-rotation>
 *
 * Full-bleed photo carousel for the Directory homepage hero.
 *
 * Source of slides:
 *   - When `featuredIds` is non-empty, each id (treated as a slug) is
 *     fetched via `api.startups.get({ slug })`. Startups without a
 *     `photo_gallery[0]` are filtered out. Individual 404s are
 *     console-warned and skipped; the rest still render.
 *   - When `featuredIds` is empty, falls back to a deterministic query:
 *     `list-startups` filtered to `has_photo: true`, `claimed_only: true`,
 *     `company_status: ['active','acquired']`, sorted by funding_total_desc,
 *     limit 12.
 *
 * Render gate: when fewer than 3 viable slides are loaded, the
 *   component renders nothing. The host page can drop it in
 *   unconditionally and it will simply disappear when the data is
 *   thin.
 *
 * Behavior:
 *   - Auto-rotates every `interval` ms (default 5000).
 *   - Pauses on hover, focus-within, and when the document is hidden.
 *   - Respects `prefers-reduced-motion: reduce` — disables auto-rotate.
 *   - Mobile: horizontal swipe (touchstart/touchend, threshold 40px).
 *   - Dot indicators below: clickable, `aria-current` on active.
 *   - Whole slide is a link region — click navigates to
 *     `/directory/companies/{slug}`. Self-contained navigation.
 *
 * Events:
 *   - `hero-slide-change` — `{ slug, index }`. Bubbles, composed.
 *
 * The hero owns navigation directly (no `startup-select` indirection)
 * because each slide is bespoke layout, not a `<hackathon-startup-card>`.
 */

interface HeroSlide {
  slug: string;
  name: string;
  sector: string;
  stage: string | null;
  description: string | null;
  city: string | null;
  photo: string;
}

// Inline display maps — independent copy from the card per the
// "each variant owns its own labels" convention.
const SECTOR_DISPLAY: Record<string, string> = {
  'b2b-software':  'B2B Software',
  'bio-medtech':   'Bio-Medtech',
  'consumer':      'Consumer',
  'energy':        'Energy',
  'fintech':       'Fintech',
  'marketplaces':  'Marketplaces',
  'security':      'Security',
};

const STAGE_DISPLAY: Record<string, string> = {
  'bootstrapped':  'Bootstrapped',
  'pre-seed':      'Pre-seed',
  'seed':          'Seed',
  'series-a':      'Series A',
  'series-b':      'Series B',
  'series-c':      'Series C',
  'series-d-plus': 'Series D+',
};

const SWIPE_THRESHOLD_PX = 40;

export class FeaturedHeroRotation extends LitElement {
  static properties = {
    featuredIds: { type: Array, attribute: 'featured-ids' },
    interval:    { type: Number },
    _slides:     { state: true },
    _index:      { type: Number, state: true },
    _loading:    { type: Boolean, state: true },
    _paused:     { type: Boolean, state: true },
  };

  declare featuredIds: string[];
  declare interval: number;
  declare _slides: HeroSlide[];
  declare _index: number;
  declare _loading: boolean;
  declare _paused: boolean;

  private _timer: ReturnType<typeof setInterval> | null = null;
  private _touchStartX = 0;
  private _touchActive = false;
  private _onVisibility = () => {
    if (document.hidden) this._stopTimer();
    else this._startTimer();
  };

  constructor() {
    super();
    this.featuredIds = [];
    this.interval = 5000;
    this._slides = [];
    this._index = 0;
    this._loading = false;
    this._paused = false;
  }

  static styles = css`
    :host {
      --featured-hero-rotation-min-height: clamp(420px, 70vh, 720px);
      --featured-hero-rotation-bg: var(--bg, #0d192d);
      --featured-hero-rotation-text: var(--text, #ffffff);
      --featured-hero-rotation-text-muted: var(--text-muted, #a8b2d1);
      --featured-hero-rotation-brand: var(--brand-green, #11df81);
      --featured-hero-rotation-radius: 12px;

      --featured-hero-rotation-overlay: linear-gradient(
        180deg,
        rgba(13, 25, 45, 0.05) 0%,
        rgba(13, 25, 45, 0.55) 55%,
        rgba(13, 25, 45, 0.92) 100%
      );

      --featured-hero-rotation-name-size: clamp(2rem, 5vw, 3.5rem);
      --featured-hero-rotation-desc-size: clamp(1rem, 1.6vw, 1.2rem);

      --featured-hero-rotation-chip-bg: rgba(13, 25, 45, 0.65);
      --featured-hero-rotation-chip-border: 1px solid var(--brand-green-dark, #04813e);
      --featured-hero-rotation-chip-color: var(--brand-green, #11df81);
      --featured-hero-rotation-chip-radius: 9999px;
      --featured-hero-rotation-chip-padding: 4px 12px;

      --featured-hero-rotation-stage-chip-color: var(--text-muted, #a8b2d1);
      --featured-hero-rotation-stage-chip-border: 1px solid var(--border, #374355);

      --featured-hero-rotation-dot-size: 10px;
      --featured-hero-rotation-dot-bg: rgba(255, 255, 255, 0.35);
      --featured-hero-rotation-dot-active-bg: var(--brand-green, #11df81);

      display: block;
      color: var(--featured-hero-rotation-text);
      font-family: var(--font-family-base, system-ui, -apple-system, sans-serif);
    }

    .hero {
      position: relative;
      width: 100%;
      min-height: var(--featured-hero-rotation-min-height);
      background: var(--featured-hero-rotation-bg);
      border-radius: var(--featured-hero-rotation-radius);
      overflow: hidden;
      isolation: isolate;
    }

    .slides {
      position: absolute;
      inset: 0;
    }

    .slide {
      position: absolute;
      inset: 0;
      display: block;
      cursor: pointer;
      color: inherit;
      text-decoration: none;
      opacity: 0;
      transition: opacity 600ms ease;
      pointer-events: none;
    }

    .slide.is-active {
      opacity: 1;
      pointer-events: auto;
    }

    .slide:focus-visible {
      outline: 3px solid var(--featured-hero-rotation-brand);
      outline-offset: -3px;
    }

    .photo {
      position: absolute;
      inset: 0;
      background-size: cover;
      background-position: center;
      background-color: var(--featured-hero-rotation-bg);
    }

    .overlay {
      position: absolute;
      inset: 0;
      background: var(--featured-hero-rotation-overlay);
    }

    .copy {
      position: absolute;
      left: clamp(20px, 5vw, 60px);
      right: clamp(20px, 5vw, 60px);
      bottom: clamp(60px, 10vh, 110px);
      max-width: 900px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      background: var(--featured-hero-rotation-chip-bg);
      border: var(--featured-hero-rotation-chip-border);
      color: var(--featured-hero-rotation-chip-color);
      border-radius: var(--featured-hero-rotation-chip-radius);
      padding: var(--featured-hero-rotation-chip-padding);
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      white-space: nowrap;
    }

    .chip--stage {
      color: var(--featured-hero-rotation-stage-chip-color);
      border: var(--featured-hero-rotation-stage-chip-border);
    }

    .name {
      margin: 0;
      font-size: var(--featured-hero-rotation-name-size);
      font-weight: 700;
      line-height: 1.05;
      letter-spacing: 0.01em;
      text-transform: uppercase;
      color: var(--featured-hero-rotation-text);
    }

    .desc {
      margin: 0;
      font-size: var(--featured-hero-rotation-desc-size);
      line-height: 1.4;
      color: var(--featured-hero-rotation-text);
      max-width: 720px;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .city {
      font-size: 0.95rem;
      color: var(--featured-hero-rotation-text-muted);
    }

    .dots {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 18px;
      display: flex;
      justify-content: center;
      gap: 10px;
      padding: 0;
      margin: 0;
      list-style: none;
      z-index: 2;
    }

    .dot {
      width: var(--featured-hero-rotation-dot-size);
      height: var(--featured-hero-rotation-dot-size);
      border-radius: 50%;
      background: var(--featured-hero-rotation-dot-bg);
      border: none;
      padding: 0;
      cursor: pointer;
      transition: background-color 160ms ease, transform 160ms ease;
    }

    .dot:hover {
      transform: scale(1.2);
    }

    .dot[aria-current="true"] {
      background: var(--featured-hero-rotation-dot-active-bg);
      transform: scale(1.2);
    }

    .dot:focus-visible {
      outline: 2px solid var(--featured-hero-rotation-brand);
      outline-offset: 2px;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    @media (prefers-reduced-motion: reduce) {
      .slide {
        transition: none;
      }
    }
  `;

  // ── Lifecycle ────────────────────────────────────────────────────

  connectedCallback() {
    super.connectedCallback();
    this._load();
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._stopTimer();
    document.removeEventListener('visibilitychange', this._onVisibility);
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('featuredIds')) {
      this._load();
    }
    if (changed.has('_slides') || changed.has('_paused')) {
      this._restartTimerIfNeeded();
    }
    if (changed.has('interval')) {
      this._restartTimerIfNeeded();
    }
  }

  // ── Data loading ─────────────────────────────────────────────────

  private async _load(): Promise<void> {
    this._loading = true;
    try {
      const slides = (this.featuredIds && this.featuredIds.length > 0)
        ? await this._loadFromIds(this.featuredIds)
        : await this._loadFallback();
      this._slides = slides;
      this._index = 0;
    } catch (err) {
      // Hero is decorative — silent failure preserves layout-less hide.
      console.warn('[featured-hero-rotation] load failed:', err);
      this._slides = [];
    } finally {
      this._loading = false;
    }
  }

  private async _loadFromIds(ids: string[]): Promise<HeroSlide[]> {
    const settled = await Promise.allSettled(
      ids.map((slug) => api.startups.get({ slug }))
    );
    const out: HeroSlide[] = [];
    for (let i = 0; i < settled.length; i++) {
      const result = settled[i];
      if (result.status === 'fulfilled') {
        const slide = this._toSlide(result.value.startup);
        if (slide) out.push(slide);
      } else {
        console.warn(
          `[featured-hero-rotation] slug "${ids[i]}" failed:`,
          result.reason
        );
      }
    }
    return out;
  }

  private async _loadFallback(): Promise<HeroSlide[]> {
    const res = await api.startups.list({
      has_photo: true,
      claimed_only: true,
      company_status: ['active', 'acquired'],
      sort: 'funding_total_desc',
      limit: 12,
    });
    const slides: HeroSlide[] = [];
    for (const s of res.startups) {
      const slide = this._toSlide(s);
      if (slide) slides.push(slide);
    }
    return slides;
  }

  private _toSlide(s: any): HeroSlide | null {
    if (!s || !s.slug || !s.name) return null;
    const photo = Array.isArray(s.photo_gallery) && s.photo_gallery.length > 0
      ? s.photo_gallery[0]
      : null;
    if (!photo) return null;
    return {
      slug: s.slug,
      name: s.name,
      sector: s.sector || '',
      stage: s.stage || null,
      description: s.description || null,
      city: s.city || null,
      photo,
    };
  }

  // ── Timer ────────────────────────────────────────────────────────

  private _restartTimerIfNeeded(): void {
    this._stopTimer();
    this._startTimer();
  }

  private _startTimer(): void {
    if (this._timer) return;
    if (this._paused) return;
    if (!this._slides || this._slides.length < 2) return;
    if (typeof document !== 'undefined' && document.hidden) return;

    // Respect reduced-motion: no auto-advance.
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    const ms = Math.max(1500, this.interval || 5000);
    this._timer = setInterval(() => this._advance(1), ms);
  }

  private _stopTimer(): void {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  private _advance(delta: number): void {
    const n = this._slides.length;
    if (n < 2) return;
    const next = ((this._index + delta) % n + n) % n;
    this._goto(next);
  }

  private _goto(i: number): void {
    if (i === this._index) return;
    this._index = i;
    const slide = this._slides[i];
    if (slide) {
      this.dispatchEvent(new CustomEvent('hero-slide-change', {
        detail: { slug: slide.slug, index: i },
        bubbles: true,
        composed: true,
      }));
    }
  }

  // ── Interaction handlers ─────────────────────────────────────────

  private _onMouseEnter = () => {
    this._paused = true;
  };
  private _onMouseLeave = () => {
    this._paused = false;
  };
  private _onFocusIn = () => {
    this._paused = true;
  };
  private _onFocusOut = (e: FocusEvent) => {
    // Only unpause when focus leaves the host entirely.
    const next = e.relatedTarget as Node | null;
    if (!next || !this.contains(next as Node)) {
      this._paused = false;
    }
  };

  private _onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    this._touchStartX = e.touches[0].clientX;
    this._touchActive = true;
  };

  private _onTouchEnd = (e: TouchEvent) => {
    if (!this._touchActive) return;
    this._touchActive = false;
    const endX = e.changedTouches[0]?.clientX ?? this._touchStartX;
    const dx = endX - this._touchStartX;
    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX) {
      this._advance(dx < 0 ? 1 : -1);
    }
  };

  private _onSlideClick = (slug: string) => (e: Event) => {
    e.preventDefault();
    if (typeof window !== 'undefined') {
      window.location.href = `/directory/companies/${slug}`;
    }
  };

  private _onSlideKey = (slug: string) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (typeof window !== 'undefined') {
        window.location.href = `/directory/companies/${slug}`;
      }
    }
  };

  private _onDotClick = (i: number) => (e: Event) => {
    e.stopPropagation();
    this._goto(i);
  };

  // ── Render ───────────────────────────────────────────────────────

  private _renderSlide(slide: HeroSlide, i: number) {
    const active = i === this._index;
    const sectorLabel = SECTOR_DISPLAY[slide.sector] || slide.sector;
    const stageLabel = slide.stage
      ? (STAGE_DISPLAY[slide.stage] || slide.stage)
      : null;
    const ariaLabel = [
      slide.name,
      sectorLabel,
      stageLabel,
      slide.city ? `in ${slide.city}` : null,
    ].filter(Boolean).join(', ');

    return html`
      <a
        class="slide ${active ? 'is-active' : ''}"
        href="/directory/companies/${slide.slug}"
        aria-hidden=${active ? 'false' : 'true'}
        tabindex=${active ? '0' : '-1'}
        aria-label=${ariaLabel}
        @click=${this._onSlideClick(slide.slug)}
        @keydown=${this._onSlideKey(slide.slug)}
      >
        <div
          class="photo"
          style="background-image: url('${slide.photo.replace(/'/g, "\\'")}')"
        ></div>
        <div class="overlay"></div>
        <div class="copy">
          <div class="chips">
            ${sectorLabel
              ? html`<span class="chip">${sectorLabel}</span>`
              : nothing}
            ${stageLabel
              ? html`<span class="chip chip--stage">${stageLabel}</span>`
              : nothing}
          </div>
          <h2 class="name">${slide.name}</h2>
          ${slide.description
            ? html`<p class="desc">${slide.description}</p>`
            : nothing}
          ${slide.city
            ? html`<div class="city">${slide.city}</div>`
            : nothing}
        </div>
      </a>
    `;
  }

  render() {
    if (this._slides.length < 3) return nothing;

    return html`
      <div
        class="hero"
        role="region"
        aria-roledescription="carousel"
        aria-label="Featured Utah startups"
        @mouseenter=${this._onMouseEnter}
        @mouseleave=${this._onMouseLeave}
        @focusin=${this._onFocusIn}
        @focusout=${this._onFocusOut}
        @touchstart=${this._onTouchStart}
        @touchend=${this._onTouchEnd}
      >
        <div class="slides">
          ${this._slides.map((s, i) => this._renderSlide(s, i))}
        </div>

        <div class="sr-only" aria-live="polite">
          Slide ${this._index + 1} of ${this._slides.length}:
          ${this._slides[this._index]?.name}
        </div>

        <ul class="dots" role="tablist" aria-label="Hero slide selector">
          ${this._slides.map((s, i) => html`
            <li>
              <button
                type="button"
                class="dot"
                role="tab"
                aria-current=${i === this._index ? 'true' : 'false'}
                aria-label="Show slide ${i + 1}: ${s.name}"
                @click=${this._onDotClick(i)}
              ></button>
            </li>
          `)}
        </ul>
      </div>
    `;
  }
}

customElements.define('featured-hero-rotation', FeaturedHeroRotation);
