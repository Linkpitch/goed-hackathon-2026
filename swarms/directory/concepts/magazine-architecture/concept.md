# Magazine Architecture

The design contract for `/hackathon/directory`. If you're touching the magazine homepage, a section page, the sector-spotlight rotation, or anything that adds editorial debt — read this first. The contract is intentionally narrow: it specifies the shape, the order, the sparse-data behavior, and the maintenance budget. It does not specify visual design.

## Why magazine

Three default shapes were on the table:

1. **Map-first** (pampam.city). Owns spectacle, but pampam already owns this lane. Every company looks the same; thin data is exposed to the viewer.
2. **Grid-first** (Crunchbase). Owns the diligence audience but feels like a CRM at an investor event.
3. **Magazine.** Builds a *story* out of the data. Heroes the 30-or-so rich profiles in spotlights; lets the long tail live in the embedded browse and on detail pages. Updates as the data updates. Memorable in a way a list isn't.

The brief asks for both spectacle AND tool. Magazine is the only shape that delivers both without the seams showing — the editorial sections do the spectacle work, the section pages and the embedded browse do the tool work, and the same URL serves all three audiences without forcing them to self-identify.

### The investor remembers stories, not lists

> "I saw a list of Utah companies" is forgettable.
> "I saw that Utah had three medtech exits last year and a cluster of fintech in Lehi" is a memory.

Magazine sections create memorable units. Lists don't. This is the load-bearing argument for the whole shape.

## Section ordering (canonical)

The homepage is nine vertically stacked editorial sections in **fixed order**. Order is part of the contract — it's the order an investor sees as they scroll, and the rhythm is deliberate: spectacle → numbers → recency → growth → curated story → outcomes → geography → ecosystem connection → off-ramp.

| # | Section | Source query |
|---|---------|--------------|
| 1 | Hero — featured companies rotation | hand-curated set, deterministic fallback ordering |
| 2 | By the numbers | live counts (companies / funding total / acquisitions / cities) |
| 3 | Recently funded | `funding_last_round_year >= currentYear - 1`, sorted DESC then `funding_total_usd` DESC |
| 4 | Now hiring | `is_hiring = true`, sorted by `open_positions_count` DESC |
| 5 | Sector spotlight | one sector per visit, weighted rotation (see below) |
| 6 | Recent outcomes | `company_status = 'acquired'`, sorted by acquisition recency |
| 7 | Where companies are | mini-map embed with city-cluster density badges |
| 8 | Programs that built these companies | program-alumni summary cards via `programs_attended` cross-link |
| 9 | Search / browse CTA | off-ramp to `/directory/browse` |

**Only Sector Spotlight rotates content.** Every other section is a deterministic query. The order itself does not rotate. Don't reorder these without changing this concept first.

## Fallback when sparse

Photo coverage is sparse and `programs_attended` is sparse — the homepage has to look good when the data underneath is uneven. Each section has a hard minimum threshold. Below threshold, **the section is hidden, not stubbed.** A sad shelf of two cards reads as a dead site; a missing section reads as a focused homepage.

| Section | Min threshold to render |
|---------|-------------------------|
| Hero | ≥3 featured companies (with photos preferred) |
| By the numbers | always renders (the numbers themselves are the section) |
| Recently funded | ≥4 companies in the window |
| Now hiring | ≥4 companies with `is_hiring = true` |
| Sector spotlight | ≥4 companies in the chosen sector (else algorithm picks another — see below) |
| Recent outcomes | ≥3 acquired companies with parseable recency |
| Where companies are | always renders (the map itself is the section) |
| Programs | ≥3 programs with ≥3 alumni each |
| Search / browse CTA | always renders |

These thresholds are the contract. Future tuning happens in this concept.

## Sector spotlight rotation algorithm

The Sector Spotlight section features one sector per visit. The rotation rule is **explicit**: weight by sector size, with a cooldown to prevent the largest sector winning every time.

**Algorithm:**

1. For each of the seven sectors, count companies in the directory.
2. Filter out any sector featured within the last **4 weeks**.
3. Filter out any sector below the ≥4 companies threshold.
4. From the remaining set, pick weighted by company count.

So B2B-software (the largest sector) appears most often when eligible, but the 4-week cooldown forces variety, and Energy (sparse) gets featured occasionally when it's eligible — but never disproportionately to its size.

**Pure round-robin is rejected.** Equal airtime would feature Energy (~6 companies) the same as B2B-software (~80 companies), giving Energy seven times its proportional weight. That's not the story the data tells.

The 4-week cooldown is part of the contract. If the cooldown produces no eligible sectors (rare — would require all seven sectors featured in the last 4 weeks, impossible with a single rotating slot), fall back to oldest-featured-first.

## City allowlist + intros

Six cities have first-class section pages at `/directory/cities/:city`:

- `salt-lake-city`
- `lehi`
- `provo`
- `park-city`
- `ogden`
- `st-george`

Other Utah cities exist in the data and surface in lists, but don't get their own city pages. Adding a seventh city means updating this concept first.

Each city has a ~50-word intro paragraph displayed on its section page and (truncated) on the homepage's "Where companies are" mini-map cluster popups. Numbers reflect a snapshot of the directory at editorial time and will drift as the data does — the shape of each city's story is what's load-bearing, not the exact counts.

> **Salt Lake City** anchors the state with 43 directory companies and the broadest sector mix — B2B-software leads, but SLC also carries Utah's deepest bio-medtech bench and its biggest energy plays in Torus and Zanskar. Filevine sits at $545M; Cotopaxi, Vanilla, and Music AI anchor a long Series A–C tier.

> **Lehi** is Silicon Slopes — 47 companies skewed hard to B2B-software and marketplaces, and the state's densest concentration of late-stage scale. MX ($610M), JobNimbus ($383M), Route ($340M), Lendio, Neighbor, and Nectar HR all sit here, alongside a deep Series A–B bench and the operator alumni who seeded the next wave.

> **Provo** is the early-stage city — 13 companies, eight at seed and only one above Series A. B2B-software leads (Boostly, Paramify, Bacon), with Hypercraft's $32.5M energy raise and After.com's $16.4M Series A as outliers. BYU and the Lassonde-Founder-Catalyst pipeline keep the founder count higher than the company count suggests.

> **Park City** is small and sharp — nine companies, but they punch above their count. Limit Break's $200M consumer Series B leads; Oka and Stay AI add B2B-software depth; Treads, Pale Blue, and Powder Watts give the cluster its outdoor-and-climate flavor. Sector mix splits evenly between consumer-lifestyle and B2B-software.

> **Ogden** is the directory's quietest node — no companies currently tag Ogden as their city, which reflects messy import data more than absence. Hill AFB adjacency and Weber State seed a security and aerospace-adjacent talent pipeline that surfaces in nearby Wasatch-Front rows. Better Ogden coverage is a known data-quality gap, not a verdict.

> **St. George** is the southern outlier — only two companies in the directory, both B2B-software at Series A: Zonos ($69M cross-border commerce) and Vasion ($15M document automation). Small sample, but the per-capita signal is unusually strong for a region this far from the Wasatch Front, and the founders are a real node, not a footnote.

## Editorial debt budget

Magazine layout = editorial debt. Honest about it:

| Surface | Refresh cadence | Time |
|---------|-----------------|------|
| Featured rotation (hero) | monthly | ~10 min/month |
| Sector blurbs (`sector-blurbs` concept) | quarterly | ~1 hr/quarter |
| City intros | one-time + occasional touch-ups | ~0 ongoing once written |
| By-the-numbers framing copy | ~never (numbers are live, labels are static) | 0 |
| Section ordering | fixed | 0 |

**Hard cap: 30 minutes/month + 1 hour/quarter ongoing.** Anything that would push past this gets cut. This is the budget that makes magazine maintenance tractable; if the budget breaks, the magazine becomes a CMS, and a CMS becomes stale, and a stale magazine reads as a dead site.

Pushback rule: any new section, any new editorial surface, any new "could we just hand-write a paragraph for X" — measure against this budget first. The default answer is no.

## The investor-event projection use case

The homepage and `/directory/map` must look good on a 2K+ projector in a dim event hall. This is not aspirational — it's the brief.

Concrete implications:

- **Contrast.** No thin gray text on white. No light-on-light. Body text passes WCAG AA at projection distance, not just at laptop distance.
- **Type scale.** Headings and section titles are large enough to read from across a room. The card title and one signal line ("Series A · 2024") are the two pieces of text that must remain legible at projection scale; everything else can sit at standard reading size.
- **Hero rotation timing.** Auto-rotate slow enough that someone glancing up from a conversation can read a slide before it changes. Target: 8–12 seconds per slide, not 3–5.
- **Featured rotation IS the projection asset.** When a presenter projects `/directory`, the hero is what fills the room. Treat the featured curation as a presentation deliverable, not just an editorial nice-to-have.
- **Dark-mode-friendly.** The map page goes dark by default (see [Map Goals](map-goals-doc)). The homepage doesn't have to be dark, but it must not be a wall of white that blinds an event hall.

## What was cut and why

Each of these had a plausible argument. Each got cut.

- **`/directory/claim`.** The claim/add flow already exists at `/hackathon/startup/new` and through the existing claim API. The Directory deep-links into them from any unclaimed card. Building a parallel claim surface in `/directory` would duplicate logic and double the maintenance footprint with no user-visible benefit.
- **CMS-style hand-written articles.** Per-section editorial articles ("Why Bio-Medtech matters", "The Park City story") would balloon editorial debt past the cap. Sections are *live queries with thin editorial wrappers,* not blog posts.
- **Audience-segmented routing.** Separate URLs for "investor mode" vs "founder mode" was on the table. Cut: one URL works for all three audiences because each reads what's relevant and skips the rest, the way they do with any actual magazine. Routing splits the data, splits the maintenance, and forces users to self-identify.
- **Persona toggle.** Same reasoning. A "view as investor / view as founder" switch is the UI version of audience-segmented routing. Cut for the same reasons.
- **Near-me geolocation.** Cut from the map. The use case is narrower than it looks — most users aren't physically near a Utah company, and pan/zoom solves spatial discovery without a special affordance. See [Map Goals](map-goals-doc) for the full reasoning.

## Relationship to variants

`/hackathon/variants/directory-*` is the design exploration that produced this shape. Several variants explored map-first (`directory-funding-bubbles`), filter-first, and other defaults; the magazine shape won in the planning round and got promoted to `/hackathon/directory`. The variants stay as design history — useful for "why didn't we go that direction" questions — but they aren't part of the production shape and shouldn't be confused with it.

This swarm is the real thing. The variants are the work that produced it.
