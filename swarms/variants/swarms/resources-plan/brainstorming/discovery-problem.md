# What does "discovery worked" look like?

The brief's core line: *"The resources are world-class. The
discovery isn't. That's what you're here to fix."* So before any
visual decision, what's the success state?

## What "worked" looks like, per persona

A founder lands on the page cold. Two minutes later:

- **Jordan** has a list of 3–5 *next moves* he can take this week.
  Not a catalog. A path.
- **Maria** sees programs that explicitly serve southern Utah and
  rural/women operators. She doesn't have to do filter
  archaeology to find them.
- **Marcus** sees veteran-specific programs in the first scroll.
  And he sees makerspace / industrial real estate, not just
  "starting a business" 101.
- **Priya** is one click and one filter from a list of investors.
  Cards comparable side-by-side.
- **David** sees export-trade and international growth resources,
  not seed accelerators. The page recognizes he's not "starting."
- **Amir** sees both the research-commerce track (PIVOT, SBIR,
  Lassonde) and the first-time-founder fundamentals, in one view.

If any of these takes more than 2 clicks + a glance, the page
hasn't fixed the discovery problem.

## What "didn't work" looks like

- Six personas land on the same page and see roughly the same
  thing. (= the current site.)
- The page has 14 filters in a sidebar and asks the user to
  configure them. Founders don't filter; they describe
  themselves.
- The first interaction is a search box. Search is for when you
  know the name of the thing. Most of these founders don't.
- The page is *beautiful* but the founder still ends up
  sequentially clicking into 40 listings to figure out which 3
  apply to them.
- Personalization happens via a 7-question quiz that takes 2
  minutes. The whole budget is 2 minutes.

## Tensions worth holding

- **Personalization vs. cold-browse.** Some founders (Priya, David)
  know exactly what they want and just want to filter to it.
  Others (Jordan, Amir) want to be guided. The page probably
  needs both modes, but most "resource portal" designs pick one
  and lose the other audience.
- **Beautiful-for-investors vs. functional-for-founders.** The
  brief says the build will be shown to international investors.
  That's the *Directory*'s job, primarily. The Resources Navigator
  has a different audience and shouldn't sacrifice density for
  beauty. But it still needs to look like it belongs on
  startup.utah.gov.
- **Catalog completeness vs. shortlist signal.** The data has
  hundreds of resources. Showing all of them is honest but
  useless. Showing 5 is useful but feels like the page is hiding
  things. The right shape is probably "your top 5 + a clear way
  to see all 200."
- **Startup-ish UX vs. government-ish UX.** Bilingual, accessible,
  state-website conventions vs. modern startup-portal
  conventions. The screenshots from startup.utah.gov suggest the
  team wants modern, dark-mode, big-photo-driven. But it has to
  pass an accessibility/translation bar.

## Mechanisms that could plausibly work

(Not picking — just listing what's on the table.)

- **Quiz/wizard** — short, 3–5 questions max (stage, goal,
  region, demographics-opt-in). Outputs a shortlist + a "see all"
  escape hatch.
- **Profile-driven feed** — sign in / save a profile, page
  remembers and reorders. Probably too heavy for first visit.
- **Faceted browse** — classic filters. Good for Priya and David,
  bad for Jordan.
- **Goal-first nav** — primary nav by `goals_served` ("I need
  money", "I need a space", "I want to hire", "I want to export").
  Stage and region as secondary cuts.
- **AI chat / "describe yourself"** — natural-language input,
  page surfaces personalized list. Powerful but failure mode is
  bad ("I asked it about exporting medical devices and it gave
  me a list of accelerators").
- **Hybrid: goal-first nav + chat as escape valve + faceted
  refine.** Most flexible, also the most surface area to design.

## The single sentence

> The page works if a founder can go from "I'm a thing" to "here
> are 3–5 specific resources that fit me, with the next action
> clear" in under two minutes — without ever filtering by
> service_type.
