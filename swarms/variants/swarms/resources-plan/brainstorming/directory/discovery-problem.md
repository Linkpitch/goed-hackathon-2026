# What does a great Directory look like?

The brief frames it as: *"Show the world what's being built here.
An interactive, visual map of every business in Utah's startup
ecosystem — beautiful enough to project on a screen in front of
international investors and useful enough for a founder to find
their next customer, partner, or acquisition."*

That's two success criteria fused into one product. Holding both.

## What "worked" looks like, per audience

- **International investor (cold):** Lands on the page, sees a
  visual that immediately communicates *scale and vibrance* —
  not a list, an ecosystem. Within 30 seconds: "ok, there's real
  density here." Within 2 minutes: clicked into 3–5 companies.
  Walks away with named companies in mind.
- **Investor (warm, doing diligence):** Filters down to their
  thesis range in 2 clicks. Card list is dense enough to scan
  20–30 companies fast. Detail page has website, LinkedIn,
  funding, hiring — they can move fast.
- **Founder (sales / partner search):** Searches by sector, finds
  10 plausible adjacent companies, clicks into 3 to read
  descriptions, copies websites, moves on.
- **Founder (peer / "what's the scene"):** Browses by city +
  sector. Spots companies they didn't know existed. Opens a few.
  Maybe finds a Lassonde alumni cohort to ping.
- **Claimant founder:** Searches their company name, finds it (or
  doesn't), clicks "Claim" or "Add yours." This path needs to be
  one click from any card.

## What "didn't work" looks like

- It's a beautiful map but *every company looks the same.* No way
  to tell who matters from a glance. (Pampam's failure mode.)
- It's a clean filter sidebar + table — works for diligence,
  feels like a CRM. Investor at the event walks past.
- The page is dominated by a few heavily-photographed claimed
  companies; everyone else looks empty/sad. (Cold-start uneven
  data problem.)
- Default view is 800 startups with no signal of relevance order.
  Founders bounce.
- "Acquired" companies are buried, so the ecosystem story (Utah
  produces real outcomes) is invisible.
- Filters work but only show 3–4 results because data has gaps in
  obscure sector × stage × city combinations.

## Tensions worth holding

- **Spectacle vs tool.** A map of pretty pins says "look at this
  ecosystem." A filterable list/grid says "let me work with this
  data." Most directories pick one. The brief asks for both.
- **Coverage vs polish.** The Directory ideally has 500+
  companies, but only 50 will have rich claimed data. If we lean
  on rich claims for visuals, the rest look empty. If we lean on
  baseline (logo + name + city), the rich ones don't shine.
- **Active-only vs the whole story.** The brief is about Utah
  *now* — so active is the right default. But "acquired by
  Stripe / Adobe / etc." companies are actually the strongest
  evidence the ecosystem produces real outcomes. Hiding them
  hides the story.
- **Map-first vs grid-first.** The pampam reference is map-first.
  Map-first is great for spectacle and "where's the cluster" but
  bad for "show me seed fintech." Grid-first is better for
  filtering but loses the spectacle. *Both* views, with map as
  the hero on initial load and grid as the working view, is
  one direction.
- **Sector-as-color vs all-pins-equal.** Coloring map pins by
  sector is the cheapest way to inject information density into
  a map view. But 7 colors on one map gets noisy fast. Could
  let the user toggle "color by sector / stage / hiring."
- **Verified-vs-imported display.** Don't want to shame
  unclaimed companies. But verified ones with rich data should
  visually pop. Subtle distinction (verified badge, slightly
  brighter card) > heavy distinction (gray-out the unclaimed).

## Mechanisms on the table

(Listing, not picking.)

- **Map-first hero, grid-second.** Open with full-bleed map,
  pins colored by sector. Scroll or toggle to grid view. Filters
  apply to both. (Closest to the brief's "beautiful enough to
  project.")
- **Grid-first, map as a panel.** Open with a high-density grid
  of cards, map is a side or top panel showing the filtered
  set. Better for the diligence audience.
- **Big-card / small-card density toggle.** Investor scanning at
  the event wants big cards with photos. Diligence wants compact
  rows with funding visible.
- **"Featured" rotation on hero.** Top of page rotates 5–10
  visually rich companies (those with photos, claimed,
  interesting). Backstops the cold-start data problem — even if
  the long tail is sparse, the hero is always strong.
- **City-cluster overlays on map.** Pampam-style, with little
  count badges over SLC, Lehi, Provo, Park City. Tells the
  density story instantly.
- **Sector lanes.** A "swim lane" view where each sector is a
  horizontal scrolling row of cards. Like a streaming-service
  homepage. Visually striking, easy to grok.
- **"Acquired" / outcomes shelf.** A separate shelf or
  toggleable view ("Show acquired") that surfaces ecosystem
  outcomes. Investor catnip.
- **Search-as-primary.** Big search box at top, autocomplete on
  name + sector + city. Fast for the warm audience, less good
  for the cold one.
- **Programs cross-link badges.** Little chips on cards like
  "Lassonde · TechBuzz · Sandbox" when populated. Sells the
  ecosystem-as-system story. Doubles as an ad for the Resources
  side.

## Specific directory-only questions worth asking

- **What's the default sort order?** Alphabetical (current API
  default) is neutral but boring. By recency-of-update? By
  funding? By "is hiring then alphabetical"? By a "completeness"
  score that puts richly-claimed profiles first?
- **What does empty-filter look like?** A founder picking
  "fintech + Park City + seed" might get 2 results. Is that an
  empty state or a good result? Probably need a "broaden
  filters" suggestion when results are tiny.
- **Does the map view zoom to fit the filtered set?** Yes,
  almost certainly. Otherwise filters apply but the map view
  doesn't reflect them.
- **How are unclaimed companies positioned?** Is "Claim this"
  always-visible on every unclaimed card, or is it discoverable
  through the detail page? Always-visible drives claims;
  detail-page-only is cleaner visually.
- **Does the directory feed the "investor event projection" use
  case explicitly?** Maybe a presenter mode — full-screen map,
  auto-rotating featured companies, no chrome. Worth at least
  acknowledging.

## The single sentence

> The Directory works if an investor in a dim event hall sees the
> first scroll and thinks "there's a real ecosystem here," AND a
> Utah founder on Tuesday afternoon can filter to "seed fintech
> in SLC" and get a useful list in two clicks — without either
> audience feeling like the page was built for the other.
