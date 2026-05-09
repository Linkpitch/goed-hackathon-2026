# Resources Navigator Overview

Read this first when arriving at `/hackathon/resources`. It explains what the page is, the contract it holds itself to, who it serves, and — equally important — what it deliberately doesn't do.

## What this product is

The Resources Navigator is an identity-first browse page for Utah's startup support ecosystem. A founder lands cold; five tall posture chips above the fold ask one question — *where are you?* — with single-select answers (Just Starting / Growing / Raising / Scaling / Just Exploring). Tapping a chip re-renders the result list deterministically from a hand-curated bundle of filters. No quiz funnel, no chat, no faceted sidebar.

The success bar: **from cold landing to a curated shortlist that fits, in under two minutes, without filter archaeology.** Every design choice on the page either serves that bar or is cut.

The page speaks founder vocabulary, not librarian vocabulary. Founders say "I'm just starting," "I'm trying to raise," "I want to find customers" — they don't say "filter by `service_type IN (accelerator, incubator)`." The chips collapse the catalog's five taxonomic axes (stage, identity, region, goals, industry) into one editorial decision per posture. The user makes one tap; the editor has done the rest.

## The chips-only contract

The page is chips and a result list. That's it. Three things it deliberately does not have, and why:

**No chat.** A chip-mutation chat lane (LLM updates chip state, page re-renders) was the smartest version of chat we explored — see `/hackathon/variants/resources-posture-chat` for the artifact. We still cut it from the canonical product. Chips alone clear the two-minute bar; chat is a demo trick layered on top of a page that already worked. Adding a primitive that's not load-bearing taxes maintenance and complicates the failure model.

**No quiz.** A 7-question funnel eats every persona's two-minute budget before they see a single result. See [/hackathon/variants/resources-plan/brainstorming/discovery-problem.md](/hackathon/variants/resources-plan/brainstorming/discovery-problem.md) — the budget *is* two minutes; spending it on questions is the failure mode, not the solution.

**No faceted sidebar (as primary UI).** Faceted filter sidebars are exactly what the existing state portal does, and the brief identifies that as the broken thing. Founders don't filter; they describe themselves. A sidebar of 14 multi-select facets says "you configure this." Posture chips say "we already configured this for you."

The chip-mutation chat variant remains as design exploration; this swarm doesn't depend on it or modify it.

## Personas the page must serve

The six personas from the GOEO brief, with the posture each maps to and the two-minute outcome the page owes them. Full notes in [/hackathon/variants/resources-plan/brainstorming/personas-what-they-want.md](/hackathon/variants/resources-plan/brainstorming/personas-what-they-want.md).

| Persona | Posture | Two-minute outcome |
|---|---|---|
| **Jordan**, 20, SLC, idea-only | Just Starting | A path of 3–5 next moves this week — not a 200-item catalog. |
| **Maria**, 38, Washington County, rural woman-owned ag, scaling | Scaling (or Just Exploring) | Programs that explicitly serve southern Utah and rural/women operators, surfaced without filter archaeology. |
| **Marcus**, 34, Ogden, veteran, early-stage manufacturing | Growing | Veteran-specific programs and makerspace/industrial-real-estate signals in the first scroll. |
| **Priya**, 31, SLC, B2B SaaS, ready to raise | Raising | One tap to a list of investors with check-size/sector/stage visible — fast. |
| **David**, 45, Provo, medical device, exporting | Scaling | Export-trade and international-growth resources, not seed accelerators. The page recognizes he's not "starting." |
| **Amir**, 29, SLC, U of U PhD commercializing research | Just Starting (or Just Exploring) | Both research-commerce track (PIVOT, SBIR, Lassonde) *and* first-time-founder fundamentals in one view. |

Three of six (Maria, Marcus, Amir) are demographic or geographic outliers. If the page treats demographics as a side filter, half the personas are already underserved. The posture bundles compensate by encoding demographic and regional breadth into Just Exploring's curated list, and by surfacing veteran/rural/research signals through stage+goals combinations rather than asking the user to self-classify on identity.

## Editorial debt

The page's intelligence lives in the bundles, and bundles drift. Total ongoing cost: roughly **one hour per quarter**.

- **Each posture bundle** — review quarterly, ~30 minutes total across the four active postures. Confirm filter values still produce a representative shortlist; tune when new resources land in or fall out of the keyhole.
- **Just Exploring curated list** — refresh quarterly, ~30 minutes. Confirm breadth across stage, region, and demographics. Replace any resource that has gone stale or been deleted.

Trigger conditions to re-tune sooner: new resources land in a bundle's filter combination and aren't represented; user feedback reports a posture chip that doesn't clear the two-minute bar.

The actual filter content — bundles, rationale, examples, Just Exploring slugs — lives in [`posture-bundles`](/hackathon/resources/posture-bundles). This concept owns the cadence; that one owns the content.

## Members of this swarm

The page is composed of five members. All described forward-tense as a contract; some are still being built.

| Member | Type | Role |
|---|---|---|
| `index` | web page | Hosts the chip state and the result list. Owns the URL, the page shell, and the wiring that re-renders results when the active chip changes. |
| `posture-chip-grid` | web component | Five tall, breathable chips above the fold. Single-select. Emits a posture-changed event. Renders Just Exploring as a peer chip, not a footnote. |
| `resource-result-list` | web component | Deterministic, bundle-driven list. Reads the active posture, looks up the bundle, calls `/hackathon/api/list-resources`, renders results using `/hackathon/ui-shared/hackathon-resource-card`. No scoring, no LLM, no fallback path. |
| `posture-bundles` | concept | Editorial source-of-truth for the four active filter bundles plus the Just Exploring curated list. Hand-tuned, reviewed quarterly. |
| `resources-overview` | concept | This document. The orienting read for anyone arriving at the swarm. |

> Nice-to-have follow-up (not done here): wire `resources-overview` into the swarm's `views.concept` slot in `swarm.yaml`, so this concept is the canonical front door when the swarm is dereferenced as a concept.

## Relationship to variants

The Resources Navigator was explored through three variant swarms before landing on this shape:

- `/hackathon/variants/resources-posture` — the seed of this swarm. Established the chips-above-the-fold + curated-bundle pattern.
- `/hackathon/variants/resources-posture-chat` — added the LLM-driven chip-mutation chat lane. Cut from the canonical product (see [The chips-only contract](#the-chips-only-contract)).
- `/hackathon/variants/resources-quiz` — explored the funnel-style alternative. Lost the two-minute test; cut.

These variants remain as design artifacts. **This swarm does not import from, depend on, or modify them.** If a variant changes after this swarm lands, it has no effect here. If this swarm changes, the variants stay frozen.

## What was cut and why

Each cut item with a one-line reason. The first three are product-shape cuts; the rest are scope cuts that keep the v1 surface tight.

- **Chat / structured-state chat** — chips alone clear the two-minute bar; layering chat on top adds a non-load-bearing primitive. Demo trick, not discovery primitive.
- **Persona "I am a..." cards** — bin-fitting problem. The seventh founder doesn't fit any of the six bins, and the page loses them.
- **Faceted filter sidebar (as primary UI)** — the exact failure mode the existing state portal exhibits. Filter archaeology is the thing we're fixing, not a thing we ship.
- **7-question quiz funnel** — eats the entire two-minute budget before any result is visible.
- **Map view** — `regions_served` is a set, not a coordinate. Can't be the primary view, and a secondary map view is cost without payoff at v1.
- **Side-by-side investor compare** — different product. A well-designed resource card already solves ~80% of Priya's compare need.
- **Profile-driven feed / sign-in personalization** — too heavy for a first visit. The whole point is cold-landing-to-shortlist in two minutes.
- **Admin UI for editing bundles** — bundles live in [`posture-bundles`](/hackathon/resources/posture-bundles) as plain text under version control. An admin UI is editorial-tooling debt the v1 doesn't need.
