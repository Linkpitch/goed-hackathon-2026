# The plan: Directory as a magazine

The Directory is a publication, not a list. The homepage is a
magazine-style assembly of editorial sections drawn live from the
data. Section pages exist as deep links — sector, city, program,
outcomes — each a story-shaped lens, each shareable and indexable.
The map and the filterable grid are *features within the publication*,
not the publication itself.

## Why magazine, not map-first or grid-first

Three default shapes were on the table:

1. **Map-first** (pampam.city). Owns spectacle, but pampam already
   owns this lane. Every company looks the same; thin data is exposed.
2. **Grid-first** (Crunchbase). Owns the diligence audience but feels
   like a CRM at an investor event.
3. **Magazine.** Builds a *story* out of the data. Heroes the
   30-or-so rich profiles in spotlights; lets the long tail live in
   the grid view. Updates as the data updates. Memorable in a way a
   list isn't.

The brief asks for both spectacle AND tool. Magazine is the only
shape that delivers both without the seams showing — the editorial
sections do the spectacle work, the section pages and the embedded
browse do the tool work, and the same URL serves both audiences
without forcing them to self-identify.

## The investor remembers stories, not lists

> "I saw a list of Utah companies" is forgettable.
> "I saw that Utah had three medtech exits last year and a cluster
> of fintech in Lehi" is a memory.

Magazine sections create memorable units. Lists don't. This is the
load-bearing argument for the whole shape.

## URL structure

```
/directory                          ← magazine homepage
/directory/map                      ← full-bleed map view
/directory/browse                   ← filterable grid (diligence tool)
/directory/sectors/:sector          ← sector landing pages
/directory/cities/:city             ← city landing pages
/directory/programs/:program        ← program-alumni pages (cross-link to Resources)
/directory/outcomes                 ← acquisitions / exits shelf
/directory/companies/:slug          ← company detail pages
/directory/claim                    ← claim or add a company
```

Every section URL is **sharable, indexable, story-shaped**. The
homepage assembles cuts; the section pages stand on their own. A
journalist linking to "Park City Startups" hits a real page. A
founder Googling "Utah B2B SaaS companies" hits the sector page.

## The homepage — sections

Stacked vertically, mobile-friendly, scrollable. Each section is a
self-contained editorial unit drawn from a live query. Order matters
— this is the order an investor sees as they scroll.

### 1. Hero — featured companies rotation

Full-bleed photo or sector-themed visual, 5–10 hand-curated
companies cycling. Auto-rotate, swipe on mobile. Each slide:

- Big photo from `photo_gallery`
- Company name, sector, stage
- One-line description
- City
- Tap → company detail page

This is the "first scroll lands the impression" surface. Featured
selection is editorial (claimed companies with strong photos
preferred), but the *rotation* and *fallback ordering* are
deterministic so it never goes empty.

### 2. By the numbers

A small horizontal strip:

```
   847              $2.1B           42                73
   companies        funding         active             cities
                    raised          acquisitions       represented
```

This is the spectacle line. Live counts from the database, framed
as a marketing chyron. Updates as data updates. Investor-event-ready.

### 3. Recently funded

Horizontal-scrolling row of company cards filtered to
`funding_last_round_year >= currentYear - 1`, sorted by
`funding_last_round_year DESC` then `funding_total_usd DESC`.

Cards show: logo, name, sector, "Series A · 2024 · $8M". Photo
optional but preferred.

This section is the *recency* signal. Investors care about momentum;
founders see who just got money. Falls back gracefully when funding
data is sparse — the section just gets shorter.

### 4. Now hiring

Horizontal-scrolling row of cards filtered to `is_hiring = true`,
sorted by `open_positions_count DESC`.

Cards show: logo, name, sector, city, "23 open roles" badge.

This is the *talent* signal — both audiences care. Founders looking
to poach, investors looking for growth signals. Direct link to
`job_postings_url` from the card.

### 5. Sector spotlight

A featured sector each visit (rotating by week, or randomized,
or editorially chosen). One large block:

- Sector name as a headline ("Bio-Medtech in Utah")
- 1–2 sentence editorial blurb (manually written, one per sector,
  ~50 words)
- 4–6 representative companies as cards
- "See all 47 Bio-Medtech companies →" link to the sector page

This is the most editorial-debt-heavy section but the most
interesting. Each sector deserves ~50 words of "why Utah is
interesting in this sector" copy. That's 7 sectors × 50 words =
~350 words of writing, total. One afternoon's work, refreshed
quarterly.

### 6. Recent outcomes

Horizontal-scrolling row of `company_status = acquired` records,
sorted by acquisition recency (uses `status_note` parsing or a new
`acquired_year` field if we add one).

Cards show: logo, name, sector, "Acquired by Stripe · 2023" or
similar.

This is the *outcomes* signal — the strongest evidence the
ecosystem produces real exits. Surfaced *prominently* on the
homepage, not buried.

Falls back gracefully — if there are <3 acquisition records in the
DB, this section is hidden until there's enough material. Never
shows a sad shelf of one entry.

### 7. Where companies are

Embedded mini-map of Utah, all-pins-equal, with city-cluster
density badges (SLC count, Lehi count, Provo count, Park City
count, Ogden count, St. George count). Tappable cluster → city
landing page. "Open full map →" link to `/directory/map`.

This is the spectacle-via-density section. It tells the
geographic-cluster story without committing to map-first as the
whole architecture. The full map is one click away for users who
want it.

### 8. Programs that built these companies

Horizontal-scrolling row of program-alumni summary cards drawn from
`programs_attended` cross-link. Each card:

- Program name (e.g. "Lassonde Founder Catalyst")
- "127 companies in the directory attended this program"
- 4–5 alumni logos as a small strip
- Tap → `/directory/programs/lassonde-founder-catalyst`

This section *literally connects the Directory to the Resources
Navigator.* It tells the story that the platform is one thing,
not two — that the resources produce companies and the companies
came from the resources.

### 9. Search / browse CTA

Footer-ish block: "Looking for something specific? Browse all
companies →" linking to `/directory/browse`. Plus a search input
that goes to browse with the query pre-filled.

This is the off-ramp for the diligence audience who scrolled
through and now wants the tool, not the magazine.

## Section pages — what each one does

Section pages are *not* repeats of the homepage filtered down.
They have their own narrative shape.

### `/directory/sectors/:sector`

```
  [ Bio-Medtech in Utah ]

  ~50 words editorial intro

  By the numbers (sector-scoped):
   47 companies   $640M raised   8 acquisitions

  Featured: 4–6 hand-picked or top companies
  Recently funded in this sector: row
  Now hiring in this sector: row
  Map: sector-filtered map embed
  All companies: grid (paginated)

  Cross-link: "Programs that produce Bio-Medtech founders →"
```

### `/directory/cities/:city`

Same shape, scoped to city. The "by the numbers" line tells a
city-specific story (Park City: 23 companies, 4 sectors, mostly
seed-and-bootstrapped, 1 acquisition). Useful for journalists,
economic-development orgs, and founders thinking about location.

### `/directory/programs/:program`

The Resources cross-link page. Each program from
`programs_attended` becomes a page:

```
  [ Lassonde Founder Catalyst Alumni ]

  Link to the program in Resources Navigator →

  127 companies in the directory attended this program.

  By the numbers:
  47 still active · 12 acquired · 8 raised Series A+ · 32 hiring

  Featured alumni
  All alumni grid
```

This is the page that makes the platform feel *integrated*. It's
the structural payoff of the `programs_attended` cross-link.

### `/directory/outcomes`

```
  [ Utah Startup Outcomes ]

  Editorial intro: ~50 words on "the ecosystem produces exits"

  Year-by-year: a small chart or list of acquisitions over time
  Featured exits: 3–5 large cards
  All acquisitions: grid

  Cross-link: "What programs and stages produced these?
              See sector and program breakdowns →"
```

This is the page an investor hands to a colleague. The single
strongest piece of ecosystem-storytelling content the directory
produces.

### `/directory/companies/:slug`

Standard detail page:

- Header: logo, name, sector chip, stage chip, city, hiring badge
- Photo gallery
- Description (long)
- Funding panel: total, last round, year
- Hiring panel: open count, link to job postings
- Programs attended: chips linking to `/directory/programs/:program`
- Founded year, employees count, links (website, LinkedIn)
- Status: active / acquired / shutdown with `status_note`
- Claim/edit affordance (always visible if unclaimed)

### `/directory/map`

The full-bleed map view. Treated separately. To be designed in the
next pass.

### `/directory/browse`

The filterable grid. The diligence tool. Sector / stage / funding
range / employees / city / hiring / has-photo / claimed-only filters.
Card or list density toggle. Sort by funding / recency / alphabetical.

This is the page that looks like every other startup directory —
*on purpose.* The diligence audience expects this UI. The magazine
homepage is what makes the platform interesting; the browse page
is what makes it useful.

## What gets surfaced on a card

Card data varies subtly by section, but the core is:

- Logo (fallback: monogram with sector color)
- Name
- Sector chip
- Stage chip
- City
- One signal-per-context: "Series A · 2024" in funding sections,
  "23 open roles" in hiring sections, "Acquired 2023" in outcomes,
  city-only in default browse.

Photo coverage is the differentiator between magazine-quality and
spreadsheet-quality. Featured slots prefer claimed-with-photo
records; long-tail slots use logo-only. The page degrades gracefully
as photo coverage scales up.

## Editorial debt — what's the maintenance ritual

Magazine layout = editorial debt. Honest about it:

- **Featured rotation (hero):** ~10 companies, refreshed monthly.
  10 minutes of a curator's time per month.
- **Sector blurbs:** 7 sectors × 50 words each. Refreshed quarterly.
  ~1 hour every 3 months.
- **By-the-numbers framing copy:** the labels ("companies raised",
  "active acquisitions") are static. The numbers are live.
- **Section ordering:** mostly fixed. "Sector spotlight" is the only
  rotating section; the rest are deterministic queries.

Total ongoing maintenance: ~15 minutes/month + 1 hour/quarter.
Tractable. Worth pushing back hard on any feature that increases
this.

## Failure modes to avoid

- **Stale featured companies.** A founder seeing the same hero
  faces three months in a row reads as a dead site. The rotation
  has to actually rotate.
- **Sad sections at low data coverage.** If "Recently funded" has
  2 companies, hide it. Show only sections with ≥4 entries. The
  homepage shrinks gracefully.
- **Sector spotlight on the wrong sector.** "Energy" gets featured
  the week of a hackathon demo and there are only 6 energy
  companies in the DB. The rotation algorithm needs to weight by
  sector size, not pure round-robin.
- **Map mini being neglected.** If the homepage's section 7 looks
  like an afterthought, users won't bother clicking through to the
  full map. The mini-map needs real visual weight.
- **Magazine vs CMS confusion.** This is *not* a CMS-driven blog
  with editorial articles. Every section is a *live query with a
  thin editorial wrapper.* Don't let scope creep introduce
  hand-written articles per section, or maintenance balloons.

## What this design is *not*

- It is not a map-first product. The map is one section, plus its
  own deep page.
- It is not a CRUD list with marketing chrome on top. The sections
  are real editorial structure.
- It is not audience-segmented routing. Same URL for everyone;
  same homepage for the cold investor and the diligence VC and the
  Utah founder. The magazine works for all three because each
  audience reads what's relevant and skips the rest, the way they
  do with any actual magazine.
- It is not a wall of features. The editorial debt cap is real.
  Sections that can't justify their maintenance cost get cut.

## Connection to the Resources page

The two pages share a philosophical posture but not an architecture.
Resources is **identity-first chips for the user's posture**;
Directory is **editorial sections for the ecosystem's story.** What
they have in common:

- Live queries with thin editorial wrappers, never CMS-articles.
- Cross-links between them are first-class (Programs section here;
  Resources surfacing alumni from the directory).
- Both reject audience-segmented routing in favor of a single entry
  point that works for multiple audiences.
- Both refuse to make the user work to get to a useful state — no
  filter-first, no quiz, no sign-in.
</content>
