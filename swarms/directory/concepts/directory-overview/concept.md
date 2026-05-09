# Directory Overview

The orienting document for `/hackathon/directory`. If you're new to this swarm, read this first. It's deliberately short — one-line summaries plus links to the deeper docs. Anything load-bearing about *how the magazine works* lives in [magazine-architecture](magazine-architecture); anything load-bearing about the map lives in [map-goals-doc](map-goals-doc).

## What this product is

The Directory is a publication, not a list. It's a magazine-style assembly of editorial sections drawn live from the `/hackathon/api` data, rendered as `/directory` and a small set of section pages. The core argument: *the investor remembers stories, not lists* — a magazine creates memorable units in a way a sortable table never will. The sections are live queries with thin editorial wrappers, never CMS articles.

## Three audiences served simultaneously

The Directory serves three audiences on **the same URL**, without a persona toggle and without segmented routing:

- **The international investor (cold)** lands on `/directory`, sees a hero rotation and a by-the-numbers strip, absorbs the ecosystem in 30 seconds — scale, density, vibrance.
- **The investor doing diligence (warm)** scrolls past the spectacle, hits the section CTA at the bottom, lands in `/directory/browse`, filters down to thesis in two clicks.
- **The Utah founder** arrives at a sector page or a city page (often via search), finds adjacent companies, peers, hiring targets, and program-alumni cohorts. The Programs section makes the Resources cross-link visible.

Magazine shape works for all three because each audience reads what's relevant and skips the rest, the way they do with any actual magazine. See [magazine-architecture](magazine-architecture) for the full design contract.

## Members of this swarm

Brief one-line summaries. Each link points at the member's eventual URI; some don't exist yet — they land in subsequent specs. Roadmap-shape.

**Web pages**

- [`index`](/hackathon/directory/index) — the magazine homepage at `/directory`
- [`sectors-page`](/hackathon/directory/sectors-page) — `/directory/sectors/:sector` section page
- [`cities-page`](/hackathon/directory/cities-page) — `/directory/cities/:city` section page
- [`programs-page`](/hackathon/directory/programs-page) — `/directory/programs/:program` alumni page; `:program` is a resource slug
- [`outcomes-page`](/hackathon/directory/outcomes-page) — `/directory/outcomes` acquisitions and exits
- [`company-detail-page`](/hackathon/directory/company-detail-page) — `/directory/companies/:slug` company profile
- [`browse-page`](/hackathon/directory/browse-page) — `/directory/browse` filterable grid (the diligence tool)
- [`map-page`](/hackathon/directory/map-page) — `/directory/map` full-bleed map view

**Section components** (homepage editorial blocks)

- [`featured-hero-rotation`](/hackathon/directory/featured-hero-rotation) — the hero slider, 5–10 curated companies
- [`by-the-numbers-strip`](/hackathon/directory/by-the-numbers-strip) — the live-counts marketing chyron
- [`startup-card-row`](/hackathon/directory/startup-card-row) — the horizontal-scroll card row used by Recently Funded, Now Hiring, Recent Outcomes
- [`sector-spotlight-block`](/hackathon/directory/sector-spotlight-block) — the rotating sector feature, imports `sector-blurbs`
- [`programs-row`](/hackathon/directory/programs-row) — the Programs section, the Resources cross-link surface
- [`mini-map-embed`](/hackathon/directory/mini-map-embed) — the homepage map embed with city-cluster density badges

**Map components**

- [`full-map`](/hackathon/directory/full-map) — the `/directory/map` page itself
- [`map-share-controls`](/hackathon/directory/map-share-controls) — share-this-view button + QR generator
- [`detail-page-mini-map`](/hackathon/directory/detail-page-mini-map) — small embedded map on company detail pages

**Detail components**

- [`company-detail-header`](/hackathon/directory/company-detail-header) — header for the company profile page
- [`company-photo-gallery`](/hackathon/directory/company-photo-gallery) — gallery rendering of `photo_gallery`
- [`company-programs-chips`](/hackathon/directory/company-programs-chips) — `programs_attended` chips, deep-link to `/directory/programs/:program`

**Browse components**

- [`browse-filter-rail`](/hackathon/directory/browse-filter-rail) — the filter sidebar on `/directory/browse`
- [`browse-grid`](/hackathon/directory/browse-grid) — the filterable grid itself

**Concepts**

- [`magazine-architecture`](magazine-architecture) — the design contract for the homepage and section pages
- [`map-goals-doc`](map-goals-doc) — the design contract for all three map components, including the binding MapLibre decision
- [`sector-blurbs`](sector-blurbs) — editorial copy, one paragraph per sector
- this overview

## Cross-link with Resources

The Directory and `/hackathon/resources` are designed as *one product, two surfaces*. The cross-link is structural: `/directory/programs/:program` uses **resource slugs** as its `:program` parameter, so a single program (e.g. `lassonde-founder-catalyst`) has a Resources page describing the program and a Directory page listing its alumni — same slug, same identity, two views. The `<company-programs-chips>` component on every company detail page deep-links into those program pages. This is what makes the platform feel integrated rather than two parallel directories that happen to live under one domain.

## Why no `/directory/claim`

The claim/add flow already lives at `/hackathon/startup/new` and through the existing claim API. The Directory deep-links into them from any unclaimed card. Building a parallel `/directory/claim` page would duplicate the form, duplicate the validation, and double the maintenance footprint with no user-visible benefit.

## For the design contract, see magazine-architecture

This concept orients you to the swarm. It does not specify how the homepage works, what the section ordering is, what the editorial debt budget is, or what was cut and why. Those are in [magazine-architecture](magazine-architecture) — read that next.

For the map, read [map-goals-doc](map-goals-doc).

For sector copy, read [sector-blurbs](sector-blurbs).
