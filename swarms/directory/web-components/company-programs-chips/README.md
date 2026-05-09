# company-programs-chips

Chip strip showing programs / accelerators / VCs a startup attended,
sourced from a startup's `programs_attended[]` field.

Each chip is interactive: tapping or pressing Enter / Space emits a
`program-select` event with the program's `resource_id`, `title`, and
the resolved `slug` (so the host can navigate to
`/directory/programs/{slug}`). Resource slugs are resolved on first
render via `api.resources.get({ id })` and cached in a module-level
`Map`, so additional chips and additional component instances on the
same page share results across the session.

Renders nothing when `programs` is empty — safe to drop in
unconditionally.

## Installation

```html
<!-- Individually -->
<script type="module" src="/hackathon/directory/company-programs-chips.js"></script>

<!-- Or via the parent swarm bundle -->
<script type="module" src="/hackathon/directory.js"></script>
```

## Usage

```html
<company-programs-chips></company-programs-chips>
<script>
  document.querySelector('company-programs-chips').programs =
    startup.programs_attended;
</script>

<script>
  document.addEventListener('program-select', (e) => {
    const { slug, title, resource_id } = e.detail;
    if (slug) {
      window.location.href = `/directory/programs/${slug}`;
    } else {
      // Resolution failed or no resource_id — host decides fallback.
      console.warn('No slug for program', title, resource_id);
    }
  });
</script>
```

Or via Lit binding from the page:

```html
<company-programs-chips
  .programs=${startup.programs_attended}
  @program-select=${(e) => navigate(`/directory/programs/${e.detail.slug}`)}
></company-programs-chips>
```

## Properties & Attributes

| Property | Attribute | Type | Default | Description |
|---|---|---|---|---|
| `programs` | *(property only)* | `ProgramAttended[]` | `[]` | Items shaped `{ resource_id, title, source }` matching the `programs_attended` field on `/hackathon/startup`. Property-only — arrays don't round-trip through HTML attributes. |

`title` is the only field rendered visibly; the chip label is the
denormalized title verbatim. Items missing both `resource_id` and a
non-empty `title` are skipped silently.

## Slug resolution strategy

Per-chip resolve with a **module-level cache**:

1. On `programs` change, the component kicks off
   `api.resources.get({ id })` for any uncached `resource_id` and
   caches the resolved `slug` (or `null` on failure) in a
   module-scoped `Map`.
2. The cache is shared across all instances of `company-programs-chips`
   on the page and persists for the SPA session.
3. Failed resolves cache as `slug: null` — a successful network round-trip
   that returned no resource still counts as "resolved" so we don't
   hammer the API on every re-render.

**Click behavior while resolving:** chips render as interactive
immediately. If the user clicks before resolution lands, the click is
queued by `resource_id` (last write wins) and `program-select` fires
once the slug arrives. If resolution fails, the queued click still
fires with `slug: null` so the host can decide what to do (skip
navigation, show a toast, log it, etc.).

## Events

| Event | Detail | Description |
|---|---|---|
| `program-select` | `{ resource_id: string, slug: string \| null, title: string }` | Fired on click and on Enter / Space when a chip has focus. `slug` is `null` if resolution failed or the program had no `resource_id`. Bubbles, composed. |

The component never navigates by itself — no `href`, no
`window.location`. The host listens and decides where to go. This
matches the `startup-select` convention used by
[`hackathon-startup-card`](../../../ui-shared/web-components/hackathon-startup-card).

## Slots

None.

## CSS Custom Properties

| Property | Default | Description |
|---|---|---|
| `--company-programs-chips-gap` | `8px` | Gap between chips. |
| `--company-programs-chips-section-gap` | `12px` | Vertical gap between the "Programs Attended" label and the chip row. |
| `--company-programs-chips-section-label-color` | `var(--text-muted, #a8b2d1)` | "Programs Attended" label color. |
| `--company-programs-chips-section-label-size` | `0.7rem` | Section label font size. |
| `--company-programs-chips-section-label-tracking` | `0.15em` | Section label letter-spacing. |
| `--company-programs-chips-chip-bg` | `var(--bg-elevated, #2f3d5a)` | Chip background. |
| `--company-programs-chips-chip-color` | `var(--text, #ffffff)` | Chip text color. |
| `--company-programs-chips-chip-border` | `1px solid var(--border, #374355)` | Chip border. |
| `--company-programs-chips-chip-radius` | `9999px` | Chip corner radius (pill). |
| `--company-programs-chips-chip-padding` | `8px 16px` | Chip padding. |
| `--company-programs-chips-chip-size` | `0.875rem` | Chip font size. |
| `--company-programs-chips-chip-weight` | `600` | Chip font weight. |
| `--company-programs-chips-chip-hover-color` | `var(--brand-green, #11df81)` | Chip text + ring color on hover / focus. |
| `--company-programs-chips-chip-hover-border` | `1px solid var(--brand-green-dark, #04813e)` | Chip border on hover. |

## States

- **Empty** (`programs.length === 0`, or every entry missing both
  `resource_id` and a non-empty `title`) — renders nothing.
- **Default** — labeled section ("Programs Attended") with a wrapping
  row of pill chips. Each chip is interactive immediately, even
  while slug resolution is in flight.
- **Hover** (pointer devices) — chip text turns brand-green, border
  tints brand-green-dark, slight `translateY(-1px)` lift.
- **Focus** — brand-green focus ring around the chip.

## Accessibility

- The strip is a `<section aria-label="Programs Attended">` containing
  a labeled chip list (`<ul role="list">`).
- Chips render as `<a role="link" tabindex="0">` with no `href` — the
  host owns navigation. Each chip carries `aria-label="Program: {title}"`.
- Activated by **Enter** and **Space** when focused; both fire
  `program-select`.

## Out of scope

- **No internal navigation.** The component emits `program-select`;
  the page handles routing.
- **No avatar / icon per program.** Chips are text-only.
- **No "see more" affordance.** All chips wrap onto multiple lines if
  there are many programs.

## Dependencies

- **Lit** (`/alera/shared-js/lit.js`)
- **Hackathon Theme** (`/hackathon/ui-shared/theme.js`) — provides
  `--bg`, `--bg-elevated`, `--border`, `--brand-green`,
  `--brand-green-dark`, `--text`, `--text-muted` tokens.
- **Hackathon API lib** (`/hackathon/api/api.js`) — `api.resources.get`
  for `resource_id → slug` resolution.
- **Startup data model** ([`/hackathon/startup`](../../../data-models/startup))
  — the `programs_attended[]` field shape this component consumes.
- **Resource data model** ([`/hackathon/resource`](../../../data-models/resource))
  — for the resolved `slug` field.
