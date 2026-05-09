# GROUND TRUTH

> **→ graduated to `NOTES.md`** (2026-05-08). This file kept as the original record of where the build's settled decisions came from.

This file contains the ground truth for any decisions we've made.

# Scope
- We are building **both products** — Resources Navigator AND Startup Directory. Both polished. The brief's "pick one if you can't do both well" caveat doesn't apply: we can do both well.

# Audience
- The literal customer is the Utah Governor's Office of Economic Development.
- What they *say* they want for the Map: "founders find their next customer / partner / acquisition."
- What they *actually* want: **a feature they can point investors at** to claim Utah helps entrepreneurs. The real target audience is the investor the government is courting, not the founder browsing.
- This shapes the Map's design priorities — investor-legible visual impact comes before founder-utility depth.

# Resources Page Plan
- create a basic resources page for now as a placeholder that we can iterate on later

# Start-up Directory Plan
- We've made the strategic decision to make this an interactive directory with a beautiful interactive visualization, rather than a traditional geographic map.
- The directory's data is **not yet settled** — needs an audit/review pass before we commit to a design.
- create a basic directory for now as a placeholder that we can iterate on later

# Development Harness Plan
- We need a development harness so that we can explore multiple ideas for the resources page design and the start-up directory design at the same time.
- Each design variant lives in its own swarm — its own web page and web components. Isolation by default, no cross-contamination between variants.
- An agent spins up new variants on demand.

# Aaron-handover UX material — needs review
- Pretty much everything in `aaron-handover/` that's about UX (collections, filter taxonomy, ecosystem stats, the implicit map UX) needs to be reviewed against the audience decision above. The data-layer pieces (schema, data-issues) are in better shape; the UX-layer pieces were authored before we'd decided who we're building for.
- **Ditch `ecosystem_stats.json`.** Not useful.
- **Collections probably not useful either** — the 8 hand-curated starter kits in `collections.json` are unlikely to survive into the build.

# Directory enrichment scraper
- We're building a one-time enrichment scraper for the startup directory. Not for the live UI — runs offline, output lives in a parallel file (working name `map.enriched.json`) so the imported data is never overwritten.
- **Scope:** enrich what we already have. Does *not* discover new companies. The 220-company list is closed.
- **Sources:**
  - **LinkedIn company pages (unauthenticated)** — tier-1. Surfaces founded year, real employee count, HQ, description, industry, **funding panel (total rounds, last round series + date + amount, named investors)**, and the jobs tab. ToS-violating + actively blocked; for a one-time hackathon pull, slow + retry + headless browser is the right shape. Not building a resilient long-running pipeline.
  - **Company websites** — tier-2. Logo via Clearbit / favicon, verified description / tagline from `/about`, careers page link.
- **Funding data is the headline.** "$200M raised, Series unknown, Sep 2022, Buckley Ventures + 8 others" — that line, on every company that has it, is the difference between a directory that's pretty and a directory that's impressive to investors. The visualization can lean on this (size by total raised, color by sector, etc.).
- **Merge policy when LinkedIn and the source spreadsheet conflict:**
  - LinkedIn wins for company-self-published facts (founded year, employees, HQ, description, industry).
  - Source wins for non-LinkedIn knowledge (`programs_attended`, `stage` for now).
  - Each merged field carries provenance (`source: "linkedin"`, `fetched_at: "..."`).
  - `verification_status` finally becomes meaningful: `imported` (untouched) → `scraped` (auto-pulled) → `verified` (manual confirmation).
- **Out of scope for this build:** anything periodic / GOEO-re-runnable. That's a different problem with a different complexity profile. Hackathon = one-time pull.

# Supporting Infrastructure and Assets

This is augmenting the existing `startups.utah.gov` website — we don't need a landing/home page, 404 pages, or about/credits surfaces. Just the pieces that make the two products work.

### Data
- Postgres DB.
- JSON files can be used for prototyping, but the JSON needs to go into the DB and be served by APIs for the final version.
- One-shot import from JSON → Postgres. Not incremental.
- The enriched scraper output also lands in Postgres (not JSON forever).
- Image/logo storage in S3.

### Pages — founder-facing
- Login page
- Page to create a start-up
- Page to view start-up details
- Page to edit start-up details (owner only — claimed via domain match)
- "My startups" dashboard for a logged-in founder who's claimed something
- Resources page
- Start-up Directory

Resources themselves are **not editable by their organizations** — GOEO-curated only. No resource detail/edit page on the founder side; viewing happens inside the Resources page itself.

### Pages — admin (GOEO)
A dedicated admin section. Admin accounts are separate (email-auth), can edit everything.
- Manage resources (full CRUD — this is where resources get authored)
- Manage start-ups (edit any start-up, override owner edits, resolve disputes)
- Manage admin accounts (add/remove admins by email)

Admin is also where edge cases in the domain-claim model get resolved: Gmail-domain founders, multiple startups per domain, ownership disputes, transferring ownership.

### Auth
- Email-based login via webapp core.
- Automatically claim ownership of startups based on email domain. For example, an `example@limitbreak.com` email gets access to the Limit Break startup that has a domain of `www.limitbreak.com`.
- First to claim then manages access.
- Standard webapp-core flows for logout, session expiry, expired magic links, etc.
- Admin auth is separate from founder auth — admins are explicitly added by other admins, not domain-claimed.

### Cross-cutting
- **Mobile / responsive — high priority.** Investor demos happen on laptops but the directory and resources both need to work well on phone/tablet too.
- **Search across the directory** — important, but the actual design lives in the Start-up Directory Plan, not here.

### Search agent interfaces
We need agent-driven search interfaces for both the Directory and the Resources page. These agents can manipulate the page directly — automatically apply filters, narrow results, surface specific entries. Natural-language search that translates into actual filter state on the page, not just a separate results view.
