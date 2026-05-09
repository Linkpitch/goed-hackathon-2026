# company-photo-gallery

Full-bleed swipeable carousel of photos for a startup detail page.
Renders nothing when the `photos` array is empty — safe to drop in
unconditionally.

A native horizontal scroll-snap track drives swiping on mobile; arrow
buttons appear on hover-capable pointer devices; dot indicators below
the carousel let users jump to any slide. The first image loads
eagerly; the rest are `loading="lazy"`. No auto-rotate, no lightbox,
no upload UI.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/directory/company-photo-gallery.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<company-photo-gallery></company-photo-gallery>
<script>
  document.querySelector('company-photo-gallery').photos = [
    'https://cdn.example.com/altitude-team.jpg',
    'https://cdn.example.com/altitude-office.jpg',
    'https://cdn.example.com/altitude-product.jpg',
  ];
</script>
```

Or via Lit binding from the page:

```html
<company-photo-gallery .photos=${startup.photo_gallery}></company-photo-gallery>
```

When `photos` is empty, missing, or non-array, the component renders
nothing visible — no card chrome, no caption.

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `photos` | *(property only)* | `string[]` | `[]` | Array of photo URLs. Property-only — arrays don't round-trip through HTML attributes. |

## Events

| Event | Detail | Description |
|---|---|---|
| `gallery-photo-change` | `{ index: number, url: string }` | Fired when the active slide changes (via swipe, arrow, dot, or keyboard). Bubbles, composed. |

## Slots

None.

## CSS Custom Properties

| Property | Default | Description |
|---|---|---|
| `--company-photo-gallery-aspect` | `16 / 9` | Aspect ratio of the carousel frame. |
| `--company-photo-gallery-radius` | `12px` | Corner radius of the carousel frame. |
| `--company-photo-gallery-bg` | `var(--bg-elevated, #2f3d5a)` | Frame background while images load. |
| `--company-photo-gallery-dot-active-color` | `var(--brand-green, #11df81)` | Active dot color. |
| `--company-photo-gallery-dot-inactive-color` | `var(--text-muted, #a8b2d1)` | Inactive dot border color. |
| `--company-photo-gallery-dot-size` | `8px` | Dot diameter. |
| `--company-photo-gallery-dot-gap` | `10px` | Gap between dots. |
| `--company-photo-gallery-dot-row-margin-top` | `14px` | Vertical space between the carousel and the dot row. |
| `--company-photo-gallery-arrow-bg` | `rgba(13, 25, 45, 0.7)` | Arrow button background. |
| `--company-photo-gallery-arrow-color` | `var(--text, #ffffff)` | Arrow icon color. |
| `--company-photo-gallery-arrow-size` | `40px` | Arrow button diameter. |
| `--company-photo-gallery-arrow-radius` | `50%` | Arrow button corner radius. |
| `--company-photo-gallery-arrow-border` | `1px solid rgba(255, 255, 255, 0.18)` | Arrow button border. |

## States

- **Empty** (`photos.length === 0`) — renders nothing.
- **Single image** — image fills the frame; arrows and dots are
  hidden.
- **Multiple images, mobile** — horizontal scroll-snap track. Swipe
  to pan. Dot indicators below.
- **Multiple images, desktop / hover-capable** — same plus circular
  prev/next arrow buttons overlaid on the frame edges. Disabled at
  start / end.
- **Keyboard** — when the carousel region has focus, ←/→ arrow keys
  page back and forward.

## Accessibility

- The carousel is wrapped in `role="region" aria-roledescription="carousel"`
  with `aria-label="Company photo gallery"`. The region is focusable
  (`tabindex="0"`) so keyboard users can step in and use ←/→.
- Each slide is `role="group" aria-roledescription="slide"` with
  `aria-label="Photo N of M"`.
- Dots are real `<button>` elements inside an `<ol role="tablist">`.
  Each dot carries `aria-current="true"` for the active slide and a
  per-dot `aria-label="Go to photo N"`.
- Arrow buttons carry `aria-label="Previous photo"` /
  `"Next photo"` and become `disabled` at the start / end.
- Images carry `alt=""` because the host page provides the meaningful
  description elsewhere; the gallery is decorative supplementary
  content.

## Out of scope (v1)

- **No auto-rotate.** A detail page is for reading; auto-advance is
  noisy.
- **No `srcset` / responsive variants.** The `photos[]` payload is
  plain URLs; size variants would require a different data shape.
  `sizes="100vw"` plus `loading="lazy"` is the v1 trade-off.
- **No lightbox click-through.** Clicking an image does nothing in v1.
- **No upload UI.** Upload lives on the founder edit flow, not on the
  public profile page.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon Theme** (`/hackathon/ui-shared/theme.js`) — provides
  `--bg-elevated`, `--brand-green`, `--text`, `--text-muted` tokens.
