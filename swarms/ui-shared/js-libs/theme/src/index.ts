// ============================================================
// Hackathon Theme — Design tokens + base styles
// Startup State design system: dark navy + signal green
// ============================================================

// ============================================================
// Token constants (for use in JS/component logic)
// ============================================================

/** Brand colors */
export const COLOR_BG             = '#0D192D';
export const COLOR_BG_ELEVATED    = '#2f3d5a';
export const COLOR_BORDER         = '#374355';
export const COLOR_TEXT           = '#ffffff';
export const COLOR_TEXT_MUTED     = '#a8b2d1';
export const COLOR_BRAND_GREEN    = '#11DF81';
export const COLOR_BRAND_GREEN_LIGHT = '#A3F0AE';
export const COLOR_BRAND_GREEN_DARK  = '#04813e';
export const COLOR_ACCENT_AMBER   = '#E5A11A';
export const COLOR_INPUT_BG       = '#242d3d';
export const COLOR_INPUT_TEXT_LIGHT = '#2f3d5a'; // navy text in light inputs
export const COLOR_INPUT_TEXT_DARK  = '#ffffff';  // white text in dark inputs

/** Typography */
export const FONT_SIZE_BASE       = '18px';
export const LINE_HEIGHT_BASE     = '1.6';
export const FONT_SIZE_H1         = 'clamp(2.5rem, 6vw, 4.5rem)';
export const FONT_SIZE_H2         = 'clamp(1.75rem, 4vw, 2.5rem)';
export const FONT_SIZE_H3         = 'clamp(1.25rem, 2.5vw, 1.75rem)';

/** Layout */
export const CONTAINER_MAX        = '1200px';
export const SECTION_PADDING      = '65px';

/** Animation durations */
export const ANIM_GRADIENT_DURATION = '14s';
export const ANIM_PULSE_DURATION    = '2s';

/** Breakpoints (for use in matchMedia / JS logic) */
export const BREAKPOINT_MD = '(min-width: 768px)';
export const BREAKPOINT_LG = '(min-width: 1024px)';
export const BREAKPOINT_XL = '(min-width: 1200px)';

// ============================================================
// CSS string
// ============================================================

export const theme = `
/* ============================================================
   Hackathon Theme — Startup State Design System
   Auto-generated from theme JS lib. Do not edit directly.
   ============================================================ */

/* --- Custom properties on :root --- */
:root {
  /* Colors */
  --bg:                  #0D192D;
  --bg-elevated:         #2f3d5a;
  --border:              #374355;
  --text:                #ffffff;
  --text-muted:          #a8b2d1;
  --brand-green:         #11DF81;
  --brand-green-light:   #A3F0AE;
  --brand-green-dark:    #04813e;
  --accent-amber:        #E5A11A;
  --input-bg:            #242d3d;
  --input-text-light:    #2f3d5a;
  --input-text-dark:     #ffffff;

  /* Typography */
  --font-size-base:      18px;
  --line-height-base:    1.6;
  --font-size-h1:        clamp(2.5rem, 6vw, 4.5rem);
  --font-size-h2:        clamp(1.75rem, 4vw, 2.5rem);
  --font-size-h3:        clamp(1.25rem, 2.5vw, 1.75rem);

  /* Layout */
  --container-max:       1200px;
  --section-padding:     65px;
}

/* --- Base reset + body defaults --- */
*, *::before, *::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  background-color: var(--bg);
  color: var(--text);
  font-size: var(--font-size-base);
  line-height: var(--line-height-base);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

/* --- Headings --- */
h1 {
  font-size: var(--font-size-h1);
  font-weight: 700;
  line-height: 1.1;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  color: var(--text);
  margin: 0 0 0.5em;
}

h2 {
  font-size: var(--font-size-h2);
  font-weight: 700;
  line-height: 1.2;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--brand-green);
  margin: 0 0 0.5em;
}

h3 {
  font-size: var(--font-size-h3);
  font-weight: 700;
  line-height: 1.3;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--brand-green);
  margin: 0 0 0.5em;
}

/* --- Links --- */
a[href] {
  color: var(--brand-green);
  font-weight: 600;
  text-decoration: underline;
  text-decoration-thickness: 3px;
  text-underline-offset: 2px;
  transition: color 0.15s ease;
}

a[href]:hover {
  color: var(--brand-green-light);
  box-shadow: none;
}

/* --- Inputs --- */
input,
textarea {
  color: var(--input-text-light);
}

input[type="search"],
input.search-field {
  background-color: var(--input-bg);
  color: var(--input-text-dark);
  border: none;
  padding-left: 20px;
}

select {
  color: #474747;
}

/* ============================================================
   Utility classes
   ============================================================ */

/* Eyebrow / kicker — all-caps, letter-spaced */
.eyebrow {
  display: block;
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: var(--text);
}

/* Max-width container */
.container {
  width: 100%;
  max-width: var(--container-max);
  margin-left: auto;
  margin-right: auto;
  padding-left: 1.5rem;
  padding-right: 1.5rem;
}

/* Section vertical rhythm */
.section {
  padding-top: var(--section-padding);
  padding-bottom: var(--section-padding);
}

/* --- Buttons --- */

/* Shared pill base */
.btn-pill,
.btn-pill-outline {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5em;
  padding: 0.65em 1.75em;
  border-radius: 9999px;
  font-size: 1rem;
  font-weight: 700;
  line-height: 1;
  text-decoration: none;
  cursor: pointer;
  border: 2px solid var(--brand-green);
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
  white-space: nowrap;
}

/* Primary filled pill */
.btn-pill {
  background-color: var(--brand-green);
  color: var(--bg);
}

.btn-pill:hover {
  background-color: var(--brand-green-light);
  border-color: var(--brand-green-light);
  color: var(--bg);
}

/* Secondary outline pill */
.btn-pill-outline {
  background-color: transparent;
  color: var(--text);
}

.btn-pill-outline:hover {
  background-color: var(--brand-green);
  color: var(--bg);
}

/* Inline link style */
.link-inline {
  font-weight: 600;
  text-decoration: underline;
  text-decoration-thickness: 3px;
  text-underline-offset: 2px;
  color: var(--brand-green);
}

.link-inline:hover {
  color: var(--brand-green-light);
}

/* Remove underlines (nav, button anchors, etc.) */
.no-underline a[href],
a.no-underline {
  text-decoration: none;
}

/* Color-inherit utility */
.color-inherit * {
  color: inherit !important;
}

/* ============================================================
   Animations
   ============================================================ */

/* Animated vertical gradient (14s loop) */
@keyframes animateBg {
  0%   { background-position: 0% 0%; }
  100% { background-position: 0% 100%; }
}

.animated-v-gradient {
  animation: animateBg 14s linear infinite;
  background-image: linear-gradient(0deg, #ffae02, #4c2591, #12df81, #ffae02, #4c2591);
  background-size: 100% 400%;
}

/* Logo pulse (2s, cubic-bezier) */
@keyframes bg-pulse {
  0%   { filter: drop-shadow(0 0 8px rgba(255,255,255,0.10)); }
  50%  { filter: drop-shadow(0 0 18px rgba(255,255,255,0.90)); }
  100% { filter: drop-shadow(0 0 8px rgba(255,255,255,0.10)); }
}

.animated-logo-icon {
  animation: bg-pulse 2s cubic-bezier(0.4, 0.0, 0.2, 1) infinite;
}
`;

// ============================================================
// applyTheme() — idempotent injection into document <head>
// ============================================================

const THEME_MARKER = 'data-hackathon-theme';

/**
 * Injects the full Hackathon theme CSS into the document `<head>` as a
 * `<style>` element. Idempotent — calling it multiple times does not
 * duplicate the styles. Uses a `data-hackathon-theme="applied"` attribute
 * on `<html>` as the marker.
 *
 * Safe to call in any component `connectedCallback` or page init.
 */
export function applyTheme(): void {
  if (typeof document === 'undefined') return;

  const html = document.documentElement;
  if (html.hasAttribute(THEME_MARKER)) return;

  const style = document.createElement('style');
  style.setAttribute(THEME_MARKER, '');
  style.textContent = theme;
  document.head.appendChild(style);

  html.setAttribute(THEME_MARKER, 'applied');
}
