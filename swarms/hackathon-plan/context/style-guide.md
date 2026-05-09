# Startup State Style Guide

Visual style guide for the Utah Startup State website (Governor's Office of Economic Opportunity), distilled from the live site's `wp-custom-css` and three reference screenshots of the homepage hero, "About" / two-column section, and footer + newsletter CTA. Creator agents building any new page or block for this brand should match the conventions below — colors, typography rhythm, button shapes, link treatment, and section structure.

Sources:
- CSS: inline `<style id="wp-custom-css">` provided by the user (Nov 2025).
- Screenshots: `context/screenshot-homepage-hero.png`, `context/screenshot-about-two-column.png`, `context/screenshot-newsletter-footer.png`.

---

## 1. Color Palette

The brand is a **dark navy + signal green** scheme, with amber/gold reserved for emphasis CTAs (e.g. newsletter heading) and an animated gradient used sparingly for decorative elements.

### Core palette (from CSS custom properties)

| Token | Value | Role |
|---|---|---|
| `--tec-color-background` / body bg | `#0D192D` | Primary page background (deep navy). |
| `--primary-color-dark` | `#2f3d5a` | Hover/secondary surfaces, table stripes, input text color. |
| `--tec-color-border-default` | `#374355` | Default border (e.g. footer divider, calendar cells). |
| `#242d3d` | (literal) | Search input field background. |
| `#37435582` | (literal, 51% alpha) | "Other month" calendar day fill. |
| `--link-color` | `#11DF81` | **Primary brand green** — links, primary buttons, accent headings. |
| `--link-color-dark` | `#A3F0AE` | Lighter mint, link variant. |
| `--header-primary-color` | `#04813e` | Deep green (header context). |
| `--gray-color` | `#474747` | Neutral gray (used for `<select>` text). |
| `--tec-color-text-primary` | `#fff` | Default body text on dark bg. |
| `--tec-color-text-secondary` | `#a8b2d1` | Muted text (light blue-gray). |

### Decorative / accent colors (from screenshots)

| Color | Approx hex | Used for |
|---|---|---|
| Amber gold | `#E5A11A` (approx) | "Subscribe to Our Newsletter" heading. |
| White | `#FFFFFF` | Main display headings (e.g. "START SOMETHING HERE"). |
| Animated gradient | `#ffae02 → #4c2591 → #12df81 → #ffae02 → #4c2591` | `.animated-v-gradient` decorative fill (vertical, 14s loop). |

### Usage rules

- **Default background is `#0D192D`.** Do not introduce light-mode surfaces.
- **Brand green `#11DF81` is the action color.** Use it for primary buttons, key inline links, and accent section headings (e.g. "UTAH'S THRIVING ECOSYSTEM", "UTAH: THE STARTUP STATE").
- **White is for display headings and body copy.** Use `--tec-color-text-secondary` (`#a8b2d1`) only for de-emphasized supporting text.
- **Amber gold** appears only on the newsletter CTA heading. Treat as a one-off emphasis color, not a general palette member.
- **Never** put white text on a `<select>` — the CSS forces `color: var(--gray-color)` on selects to keep options readable on the OS-native dropdown.

---

## 2. Typography

### Hierarchy observed

| Level | Treatment | Example |
|---|---|---|
| **Eyebrow / kicker** | All caps, letter-spaced, white, wrapped in `/ … /` slashes | `/ WELCOME TO THE STARTUP CAPITAL OF THE WORLD /` |
| **Display H1** | Very large, all caps, bold, white, tight line-height | `START SOMETHING HERE` |
| **Section heading (accent)** | All caps, letter-spaced, **brand green** (`#11DF81`), centered | `UTAH'S THRIVING ECOSYSTEM`, `UTAH: THE STARTUP STATE` |
| **Sub-section heading** | All caps, letter-spaced, brand green, left-aligned | `UTAH'S STARTUP COMMUNITY`, `UTAH'S STARTUP STATE INITIATIVE TEAM` |
| **Card title** | Title case, bold, white, larger than body | `Starting a Business`, `Grow Your Business` |
| **Body** | Sentence case, white, regular weight, generous line-height | Standard paragraph copy. |
| **CTA emphasis heading** | Title case, **amber gold**, large, bold | `Subscribe to Our Newsletter` |

### Conventions

- **Sectional headings are all-caps + letter-spaced + green.** Match that pattern for any new top-level section title on a content page.
- **The slash-bracketed eyebrow** (`/ TEXT /`) is a brand quirk worth preserving for hero/section intros.
- **Body font size base** is `--tec-font-size-1: 18px` (per CSS). Don't go smaller than ~16px for prose.
- **Links inside body text are bold** (`a[href] { font-weight: 600 }`) and rely on a thick underline (`text-decoration-thickness: 3px`) — see Links below.

---

## 3. Links

Inline links are highly visible — bold, with a thick underline.

```css
a[href] {
  text-decoration-thickness: 3px;
  font-weight: 600;
}
a[href]:hover { box-shadow: none; }
.no-underline a[href] { text-decoration: none; }
```

- **Default**: bold weight (600), 3px underline, color inherits unless inside a Tribe Events block (where green is forced).
- **External links** get an external-link icon via `.link-with-icon::after` (`\f08e` from FontAwesome, ~65% size, slight margin). The site visibly uses this — in the screenshots, links like "Governor's Office of Economic Opportunity Startup State Initiative" and "Learn More" carry the external-link glyph.
- **Tribe Events overrides**: inside `.tribe-events-content` and `.tribe-common-anchor-thin`, underlines are forced **off** (`text-decoration: none !important`). Inside `div.tribe-events-before-html`, links are forced **on** with `--link-color` and underline.
- **`.no-underline` wrapper** removes underlines for nav menus, button anchors, etc.

---

## 4. Buttons

Two primary button shapes are visible:

### Primary (filled green) — "Start your journey", "Learn More", "Subscribe to Newsletter"

- **Background**: `#11df81` (brand green).
- **Border**: `2px solid #11df81`.
- **Text color**: dark (navy / black) — high contrast against green.
- **Shape**: fully **pill / rounded-full** (note: search submit also uses `border-radius: 0` via `.x-anchor-content` rule, but the visible CTA buttons in screenshots are pills — Cornerstone theme renders them as rounded by default).
- **Padding (search variant)**: `10px var(--spacing-xl)`.

```css
input.search-button {
  border-color: #11df81;
  border: 2px solid #11df81;
  background-color: #11df81;
  padding: 10px var(--spacing-xl);
}
```

### Secondary (outline green) — "About the Initiative"

- **Background**: transparent.
- **Border**: 2px solid brand green.
- **Text color**: white.
- **Shape**: matching pill shape, same padding rhythm as primary.

### Anchor-buttons

- `.x-anchor-content` is forced `border-radius: 0` — used for square anchor blocks elsewhere on the site. Pill buttons (the primary visual CTA above) are a separate Cornerstone style not overridden by this rule.
- `a[href].x-anchor.x-anchor-button.button { display: inline-flex }` — anchor buttons are inline-flex containers.

### External-icon button suppression

Inside `.resources-page-container`, links with `target="_blank"` have their `::after` external icon hidden:

```css
.resources-page-container a[target="_blank"]::after { display: none !important; }
```

Use this when buttons would otherwise render an unwanted external glyph next to label text.

---

## 5. Forms & Inputs

```css
input.search-field {
  border: none;
  padding-left: 20px;
  color: #fff;
  background-color: #242d3d;
}
input, textarea { color: var(--primary-color-dark); }  /* navy text in light input fields */
html select { color: var(--gray-color); }              /* keep selects readable */
```

- **Search field**: dark navy `#242d3d`, white text, no border, generous left padding.
- **Standard text inputs / textareas**: text rendered in `--primary-color-dark` (`#2f3d5a`), assumed light/white field background.
- **`<select>`** elements: gray text (`#474747`) — important to preserve, otherwise white text becomes invisible against the OS-native white dropdown.
- **Required field indicator**: `.required-star` — vivid red asterisk, `vertical-align: sub`, slight left margin.
- **Validation errors** (Contact Form 7): `.wpcf7-not-valid` border in vivid red; `.wpcf7-not-valid-tip` in vivid red, 0.9em.
- **Stripped tables**: `.wp-block-table.is-style-stripes tbody tr:nth-child(odd)` shaded with `--primary-color-dark` (`#2f3d5a`).
- **reCAPTCHA badge**: hidden site-wide (`.grecaptcha-badge { visibility: hidden }`).

---

## 6. Layout & Section Patterns

### Hero (screenshot 1)

- Full-bleed dark photo background (Utah landscape) with starry sky.
- Content left-aligned over the image: eyebrow → display H1 → ~2-line lede paragraph → primary + secondary button pair.
- Bottom edge of hero meets a **decorative section-break separator** (the inverted-triangle Startup State logo motif) — note the CSS fix: `[class*=x-separator][class*=top] { top: 2px !important; }` to prevent a hairline gap on zoom.

### Two-column content (screenshot 2)

- Background: solid `#0D192D`.
- Centered green section heading with eyebrow icon (white inverted-triangle) above.
- Two equal columns with image-on-top, green sub-heading, and 2–3 paragraphs of body copy. Columns are separated by a thin **vertical orange/yellow rule** (~1px) — used as a quiet content divider in this layout.
- Tribe Events meta layout follows the same 50/50 split at ≥768px:

```css
@media (min-width: 768px) {
  .tribe-events-single-section.primary { width: 100%; }
  .tribe-events-meta-group { width: auto; }
  .tribe-events-single-section:has(~ .tribe-events-single-section),
  .tribe-events-single-section ~ .tribe-events-single-section { width: 50%; }
}
```

### CTA card (screenshot 3, "Subscribe to Our Newsletter")

- Bordered card on dark bg (subtle 1px navy-gray border, large rounded corners).
- Amber gold heading, white body copy, single primary green pill button with external-link icon.
- Generous internal padding.

### Footer (screenshot 3)

- **"Let's connect" bar**: thin strip with social icons (Facebook, Instagram, Twitter, LinkedIn, YouTube, email, phone) on a slightly lighter navy band.
- **Main footer**: black/very-dark background, four-column layout: logo + agency seal | contact address & email | "Journey" link list | "Email Newsletters" CTA.
- **Utah.gov bar**: dark gray strip with "UTAH" wordmark, "An official state of Utah website", and statutory links (Home, Media and Press, Terms of Use, Privacy Policy, Accessibility Policy, Translate).

### Tribe Events specifics

```css
div.tribe-events-before-html { padding: 0 0 65px 0; }
.tribe-events-calendar-month__day--other-month { background-color: #37435582; }
```

- 65px breathing room below the events-before-html block.
- "Other month" calendar cells use semi-transparent navy.

---

## 7. Animations & Decorative Effects

### Animated vertical gradient

```css
.animated-v-gradient {
  animation: animateBg 14s linear infinite;
  background-image: linear-gradient(0deg, #ffae02, #4c2591, #12df81, #ffae02, #4c2591);
  background-size: 100% 400%;
}
```

A slow (14s) vertical scroll through amber → purple → green → amber → purple. Use sparingly — typically for hero accent strips or feature dividers.

### Logo pulse

```css
.animated-logo-icon {
  animation: bg-pulse 2s cubic-bezier(0.4, 0.0, 0.2, 1) infinite;
}
```

A 2s drop-shadow pulse from 10% → 90% → 10% white opacity. Applied to the inverted-triangle Startup State logo motif (visible glowing in screenshot 1's section break and screenshot 2's intro).

### Color-inherit utility

```css
.color-inherit * { color: inherit !important; }
```

Forces all descendants to inherit color — useful for icon-buttons and badges where the parent's text color should propagate.

---

## 8. Iconography

- **Brand mark**: inverted green triangle (Startup State logo), often paired with the "STARTUP STATE" wordmark. Animated white version (`.animated-logo-icon`) used as a section-break decoration.
- **External-link icon**: FontAwesome `\f08e` (open-in-new-window glyph), automatically appended to `.link-with-icon` elements at 65% font size.
- **Social icons** (footer): solid Facebook, Instagram, Twitter (X bird, classic), LinkedIn, YouTube, envelope, phone — single-color white on the navy "Let's connect" bar.

---

## 9. Voice & Tone Cues from the Screenshots

Not strictly visual, but worth noting for any creator agent generating copy:

- **Aspirational + civic.** "Welcome to the Startup Capital of the World", "Start something here", "fertile soil for modern innovators".
- **Inclusive imagery.** Hero ecosystem cards depict diverse entrepreneurs (Starting a Business, Grow Your Business, Get Funding, Build Connections).
- **Authoritative footer attribution.** Every page anchors back to the Governor's Office of Economic Opportunity and Utah.gov framing.

---

## 10. Quick Reference — Defaults for New Pages

If you're building a new content page in this brand, use these as your defaults:

- Body bg: `#0D192D`
- Body text: `#fff`, base size `18px`
- Muted text: `#a8b2d1`
- Section heading: all-caps, letter-spaced, color `#11DF81`, centered
- Primary CTA: filled pill, bg `#11df81`, dark text, optional external-link icon
- Secondary CTA: outline pill, 2px border `#11df81`, white text
- Inline link: bold (600), 3px underline, color inherits or `#11df81` in event/contextual blocks
- Inputs: dark fields use white text on `#242d3d`; light fields use navy text (`#2f3d5a`); selects always gray (`#474747`)
- Card border: 1px subtle navy-gray (`#374355`) on dark bg, large rounded corners
- Section vertical rhythm: ~65px between major blocks (matches Tribe events spacing)
