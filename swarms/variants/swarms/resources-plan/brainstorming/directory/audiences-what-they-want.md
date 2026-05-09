# Directory audiences — what each one wants this page to do

The brief is explicit: the Directory has a *dual audience*. It must
work for **founders looking to find peers/customers/partners** AND
for **investors / international visitors seeing Utah's ecosystem
for the first time.** And it has to be "beautiful enough to project
on a screen at international investor events."

That's three audiences, really, with very different jobs to be
done. The question is whether one page can serve all three or
whether they need different entry points.

## A. The international investor (cold)

- Has heard "Utah is a startup state" and wants to see if it's
  real.
- Doesn't know any specific company name. Doesn't have a target
  filter list. Wants *impression density.*
- Filters that mean something: sector (b2b-software, bio-medtech,
  fintech, etc.), stage (seed → series-c is "interesting"),
  city/region (where's the cluster?).
- Wants to see logos, photos, names — visual proof there's a real
  ecosystem here. Walls of text are wrong for this audience.
- Probably skims for 2–3 minutes total. The page either *lands*
  the impression in the first scroll or it doesn't.
- The "project this on a screen at an investor event" use case is
  real. That means: looks good at 2K+ resolution, looks good in a
  dim room, doesn't have any UI that feels like a list view.

## B. The investor doing diligence (warm)

- Knows what they're looking for: e.g. "show me Utah seed-stage
  fintech with funding under $5M."
- Filters that matter: sector (single), stage (range), funding
  range (min/max), employees (size proxy), is_hiring (signal of
  growth).
- Wants to compare side-by-side. Wants to click into a profile
  fast, get website + LinkedIn + description, then move on.
- Will judge the page on whether the *filters work right* and the
  *data feels current.* Stale-looking data kills trust instantly.
- Detail page matters more than card. They're going from filtered
  list → click → read profile → bookmark/forward → next.

## C. The Utah founder using the directory

- Several jobs:
  - **Find a customer.** "Who in Utah does b2b software at
    series-a+ that I should sell to?"
  - **Find a peer / partner.** "Who else is doing fintech here?
    Anyone I should know?"
  - **Find an acquirer / acquiree.** Adjacent companies, similar
    space.
  - **Find a hiring target / poach watch.** Who's hiring? Who's
    growing?
- Filters: sector (their adjacent sectors), stage (their range
  ±1), city (proximity), is_hiring (talent), employees (size
  match).
- Less impressed by visual flair. Wants info density and good
  list ergonomics. Cares about *current* (year founded, last
  round year, hiring status).
- The `programs_attended` cross-link is interesting here: "show
  me other Lassonde alumni" or "other companies that went through
  TechBuzz." That's a uniquely founder-flavored query.

## D. The claimant founder (a separate flow, but related)

- "Is my company here? If not, how do I add it? If it is, how do
  I claim it and fix the data?"
- This is the self-service profiles requirement. Doesn't really
  drive the *list* page UX, but the list is where they discover
  their listing exists and click into it.
- Mentioning here so we don't forget — the directory is also a
  funnel into claim/edit, which means the path from "find my
  company" to "claim it" needs to be one click from any card.

## Cross-cutting observations

- **A wants spectacle, B and C want a tool.** The page has to do
  both without making either feel patronized. The pampam.city
  reference (cited in the brief) leans hard into A. A pure
  spreadsheet leans hard into B/C.
- **City matters more than people think.** Utah is small, but
  SLC/Lehi/Provo/Park City/Ogden/St. George each have distinct
  ecosystems. A founder in St. George browsing only Wasatch-Front
  startups is the same problem as the Resources page —
  geographic bias.
- **Photos > logos for spectacle.** Logos look fine on a website,
  but `photo_gallery` is what makes the page projectable. A
  directory of 200 logos in a grid is fine. A directory with
  rotating *people-doing-stuff* hero shots is investor-ready.
- **Hiring signal is gold for two of three audiences.** Both the
  founder (talent target) and the investor (growth signal) care
  about `is_hiring` and `open_positions_count`. It's almost
  always worth surfacing on the card.
- **"Acquired" and "shutdown" are interesting for ecosystem
  storytelling but messy for browse defaults.** The current
  default of `active`-only is right for browse. But a "where are
  they now" companion view that includes acquired companies is
  legitimately compelling for the investor audience —
  *acquisitions are proof the ecosystem produces outcomes.*
- **The "reference" — pampam.city/utah-startup-map — is a map.**
  But the data model has rich `lat/lng` AND structured fields
  (sector, stage, funding) that pampam doesn't surface visually.
  A pure map mimics pampam; the question is whether the page
  should be richer than pampam or stay close to it.
