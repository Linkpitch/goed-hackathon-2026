# Utah Startup State — Hackathon Build

A weekend hackathon for the Utah Governor's Office of Economic Development. Two products on one platform that augments `startup.utah.gov`: a **Resources Navigator** (founder-facing) and a **Startup Directory** (investor-facing). Full brief at `context/brief.md`. Datasets at `context/resources.json` (248 resources) and `context/map.json` (220 startups), with schemas in `context/resources-schema.md` and `context/startup-directory-schema.md` and a known-issues log at `context/data-issues.md`.

We're building **both products**, both polished. The brief's "pick one if you can't do both well" caveat doesn't apply to us.

## Audience

Two interconnected tools, two different primary audiences. Don't blur them.

| Product | Stated audience | Real audience | Implication |
|---|---|---|---|
| Resources Navigator | Founders looking for state programs | Founders | Optimize for founder utility — fast, personal, impossible to get lost in |
| Startup Directory | "Founders looking for partners / customers / acquisitions" | **Investors GOEO is courting** | Investor-legible visual impact comes before founder-utility depth |

The literal customer is GOEO. What they say they want for the directory is founder-to-founder discovery; what they actually want is a feature they can point investors at to claim Utah is helping entrepreneurs. We design the directory accordingly.

## Resources Navigator

Replaces `startup.utah.gov/resources/?search=&topic=All&...` — a library-style filtered list that founders working 100-hour weeks won't find what they need in. The brief asks for fast, personal, hard to get lost in: think AI chatbot, smart filtering, guided quiz, *or something nobody's thought of yet*.

### Strategy

- **Data quality first.** The source data is rough. We've already restructured it — closed enums, structured fields per `context/resources-schema.md`. Tag conservatively, surface confidently.
- **Get user intent fast.** An interactive front-loaded experience — quiz, conversation, smart filter — that figures out what the founder needs in under two minutes, then surfaces a personalized result set.
- **Augment with AI search.** A search agent that translates natural-language queries into filter state on the page (not a separate results pane). The page's filters and the agent's filters are the same filters.
- **Go deeper than "here's a link."** For each surfaced resource, explain what it actually offers — eligibility, key offerings, application type, fees — so the founder can self-qualify before clicking out.

### Editing

Resources are GOEO-curated, **not** editable by the resources themselves. Full CRUD lives in the admin section. Founders never edit a resource entry.

## Startup Directory

The brief calls this "the Utah Startup Map" and references `pampam.city/utah-startup-map`. We're not building a geographic map.

### Why not a map

Nobody — investor or founder — actually cares where in Utah a company sits on a lat/lng grid. Geographic distribution is a vanity statistic. What investors care about is *"does Utah have what I need?"* What founders care about is *"is there a company doing X here?"* Both questions are answered by **filterable, visualizable structured data**, not by pins on a state outline.

Plus: 34% of our 220 pins (`city-jittered` + `state-fallback`) aren't where the company actually is — see `context/startup-directory-schema.md`. A geographic map would be lying to viewers about a third of its surface area.

### What we're building instead

An **interactive directory with a beautiful visualization** — investor-legible at a glance, drillable into individual companies. The exact visualization shape is open. Funding density, sector composition, stage distribution, and employee scale are the dimensions that make Utah's ecosystem look like an ecosystem.

The visualization design is **not yet settled**. We need a development harness so we can prototype several variants in parallel before committing.

### Self-service profiles

The brief requires companies to claim, create, and update their own page with a lightweight verification method. Required fields per the brief: Name, Website, Employees, Sector, Year founded, LinkedIn, Description, Address, Hiring status, Job postings, Photo gallery. Five of those eleven (`founded_year`, `is_hiring`, `job_postings_url`, `logo_url`, `photo_gallery`) don't exist in our source data — see the gap table in `context/startup-directory-schema.md`. The self-service flow is how those fields get filled in.

### Directory enrichment scraper

A one-time enrichment pass to populate the gaps before launch — runs offline, output lands in Postgres alongside the imported source data. **Scope:** enrich what we have. Does *not* discover new companies. The 220-company list is closed.

| Source | What it gives us |
|---|---|
| **LinkedIn company pages (unauthenticated)** — tier 1 | Founded year, real employee count, HQ, description, industry, **funding panel (total rounds, last round series + date + amount, named investors)**, jobs tab |
| **Company websites** — tier 2 | Logo via Clearbit / favicon, verified description / tagline from `/about`, careers page link |

LinkedIn is ToS-violating and actively blocked; for a one-time hackathon pull, slow + retry + headless browser is the right shape. We're not building a resilient long-running pipeline.

**Funding data is the headline.** *"$200M raised, Series unknown, Sep 2022, Buckley Ventures + 8 others"* on every company that has it — that's the difference between a directory that's pretty and a directory that's impressive to investors. The visualization can lean on this (size by total raised, color by sector).

**Merge policy when LinkedIn and the source spreadsheet conflict:**

- LinkedIn wins for company-self-published facts (`founded_year`, `employees`, HQ, `description`, industry).
- Source wins for non-LinkedIn knowledge (`programs_attended`, `stage`).
- Each merged field carries provenance (`source: "linkedin"`, `fetched_at: "..."`).
- `verification_status` finally becomes meaningful: `imported` (untouched) → `scraped` (auto-pulled) → `verified` (manual confirmation).

Anything periodic / GOEO-re-runnable is **out of scope**. Different problem, different complexity profile.

## Data layer

- **Postgres** for both Resources and Directory data.
- **JSON for prototyping is fine** — the source files in `context/` are the seed — but the final version reads from Postgres via the API.
- **One-shot import** from JSON → Postgres. Not incremental.
- **Enriched scraper output also lands in Postgres** (not JSON forever).
- **Image / logo storage in S3.**

## Auth & ownership

- **Founder auth:** email-based magic-link login via `webapp-core`.
- **Domain-claim ownership:** an `example@limitbreak.com` email auto-gets edit rights on the startup with `website: limitbreak.com`. First to claim then manages access.
- **Admin auth is separate.** Admins are explicitly added by other admins, not domain-claimed. Email-based.
- **Standard webapp-core flows** for logout, session expiry, expired magic links, etc.

Edge cases (Gmail-domain founders, multiple startups per domain, ownership disputes, transferring ownership) get resolved in the admin surface.

## Pages

### Founder-facing

| Page | Purpose |
|---|---|
| Login | Magic-link entry |
| Resources Navigator | The product |
| Startup Directory | The product |
| Create startup | Self-service profile creation |
| View startup | Public profile page |
| Edit startup | Owner only — claimed via domain match |
| My startups | Dashboard for a logged-in founder who's claimed something |

Resources are not editable by founders. There's no resource detail/edit page on the founder side; viewing happens inside the Resources Navigator itself.

This is augmenting `startup.utah.gov` — **no landing/home page, no 404 page, no about/credits surface**. Just the pieces that make the two products work.

### Admin (GOEO)

A dedicated admin section. Admins can edit everything.

| Page | Purpose |
|---|---|
| Manage resources | Full CRUD — this is where resources get authored |
| Manage startups | Edit any startup, override owner edits, resolve disputes |
| Manage admin accounts | Add/remove admins by email |

## Cross-cutting

- **Mobile / responsive — high priority.** Investor demos happen on laptops; the directory and resources both need to work on phone/tablet too.
- **Search agent interfaces** for both Directory and Resources — natural-language search that translates into actual filter state on the page, not a separate results view. The agent manipulates the page directly: applies filters, narrows results, surfaces specific entries.

## Development harness

We need a way to prototype multiple design variants of both products in parallel without cross-contamination.

- Each design variant lives in **its own swarm** — its own web page and web components.
- Isolation by default. No shared component dependencies between variants.
- An agent spins up new variants on demand so we can rapidly prototype, iterate, and choose a final version to ship.

This matters most for the directory visualization, where the right shape isn't known yet. Same approach can be used for the Resources Navigator front-door (quiz vs chat vs smart-filter).

## Data caveats to design around

(All come from `context/data-issues.md` and the schema docs — read those for full detail.)

- **Sector vocabulary mismatch.** Directory data has 7 sectors (`b2b-software`, `bio-medtech`, `consumer`, `energy`, `fintech`, `marketplaces`, `security`). Resources data has 22 (`industry_focus`). They don't reconcile — don't try to filter the directory using resource industries or vice versa.
- **Description-name mismatch.** At least one row (`Alcomy` carries `alphaMountain`'s description) — possibly more. Sweep before launch.
- **Geocoding precision is uneven.** 64 rows are city-jittered, 10 are SLC-fallback. If the directory ever shows pins, those need to look different from the precise ones — or we drop the geographic display entirely (preferred — see "Why not a map" above).
- **Eight broken-link resources.** If we render a "Visit website" button, those eight will look broken — suppress when the link is missing/dead.
- **Source data is final at 220 startups + 248 resources.** No second source. If "impressive to investors" needs more density, that's a separate data-acquisition problem we're not solving this weekend.

## Decisions

- **Build both products, both polished.** The brief's depth-over-breadth caveat doesn't apply — we have the capacity to do both well.
- **Real customer is GOEO, real audience for the directory is investors.** Drives the directory's design priorities; the brief's stated founder-to-founder framing is secondary.
- **Directory is a visualization, not a geographic map.** Investors and founders both care about *what's here*, not *where on a grid it sits*. Geographic precision is also unevenly available in our data.
- **Postgres + S3 for the final data layer; JSON only for prototyping.** One-shot import; enriched scraper output also lands in Postgres.
- **Founder auth via magic link with domain-claim ownership; admin auth separate.** Standard `webapp-core` flow for the founder side.
- **Resources are GOEO-curated only.** No founder-side editing surface.
- **Enrichment scraper is one-time, hackathon-scoped.** Not building a re-runnable pipeline. LinkedIn unauthenticated for company-self-published facts; websites for logos and tagline.
- **LinkedIn wins for self-published facts; source wins for `programs_attended` and `stage`.** Provenance carried per field.
- **One swarm per design variant for prototyping.** Spawned by an agent on demand.
- **Drop `ecosystem_stats.json` and the 8 hand-curated `collections.json` starter kits.** Not useful for the build.

## Starting context

- `context/brief.md` — original GOEO brief
- `context/resources.json`, `context/resources-schema.md` — Resources Navigator dataset and schema
- `context/map.json`, `context/startup-directory-schema.md` — Startup Directory dataset and schema
- `context/data-issues.md` — known data issues across both datasets
- `/alera/webapp-core` — auth, database, S3 we'll be building on
