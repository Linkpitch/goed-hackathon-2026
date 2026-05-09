# Posture Bundles

The editorial heart of the Resources Navigator. Five posture → filter mappings drive the page's result list. This concept is the **source of truth**: the prose explains each bundle and the inline JS object is the machine-readable form the page imports.

This is editorial config, not a taxonomy. The page doesn't ask the user to choose `target_stage = pre-seed` — it asks them to say "I'm Just Starting" and an editor has decided what that means in filter terms. When that meaning drifts, an editor re-tunes here. The bar this concept holds itself to is the same one the page does: *from cold landing to a curated shortlist that fits, in under two minutes, without filter archaeology* (see [`resources-overview`](/hackathon/resources/resources-overview)).

## How the page consumes it

The page imports `POSTURE_BUNDLES` and `JUST_EXPLORING_SLUGS` (defined inline below) and uses them deterministically:

1. User taps a posture chip. The active chip's id (e.g. `"raising"`) becomes the active posture key.
2. For an active posture, the page reads `POSTURE_BUNDLES[posture]` and sends its `filter` field as filter params to [`/hackathon/api/list-resources`](/hackathon/api/list-resources). The response is rendered as-is, except the page first lifts any resources whose slug appears in the bundle's `pinned_slugs` (in pinned order) to the top of the list.
3. For the Just Exploring posture (and the implicit default before any chip is tapped), the page renders `JUST_EXPLORING_SLUGS` as a hand-picked list — not a filter call. Each slug resolves to a single resource lookup.

No LLM. No relevance scoring. No fallback path beyond `pinned_slugs`. If a bundle returns zero results, that's an editorial bug — re-tune the bundle. Empty state is not a UI to design; it's a signal that this concept is wrong.

If the page keeps a small `.js` file copy of these bundles under `/hackathon/resources/` for build convenience, **this concept body is the source of truth**. Drift gets resolved here, not there.

## Bundle shape

A bundle has two fields:

- `filter` — a filter object compatible with [`/hackathon/api/list-resources`](/hackathon/api/list-resources). All keys are optional; an empty object returns the full catalog (which is why no posture is empty).
- `pinned_slugs` — an optional ordered list of resource slugs the page should lift to the top of the result list, in the order given. Used to ensure specific personas see at least one editor-recommended resource above the fold even when the filter alone would bury it. Pinned slugs that don't appear in the filtered result set are dropped silently (no error, no second fetch).

Allowed `filter` keys, all drawn from the [`/hackathon/resource`](/hackathon/data-models/resource) data model:

| Key | Type | Notes |
|---|---|---|
| `target_stage` | `string[]` | Closed enum: `idea`, `pre-seed`, `seed`, `early`, `growth`, `late`, `any`. **No `series-*` values** — those belong to a different model in the directory plan and are easy to confuse. |
| `goals_served` | `string[]` | Closed enum, 13 outcome-shaped values (`validate-idea`, `find-customers`, `get-loan`, `export-international`, etc.). |
| `target_demographics` | `string[]` | Closed enum (`women`, `veteran`, `rural`, `latino`, …, `any`). |
| `industry_focus` | `string[]` | Closed enum, 24 values plus `any`. |
| `regions_served` | `string[]` | Closed enum (Utah region buckets plus `statewide`, `national`). |
| `service_type` | `string[]` | Closed enum, 25 values. Use sparingly — too granular for posture-level cuts. |
| `funding_type` | `string[]` | Closed enum: `grant`, `loan`, `microloan`, `equity`, `convertible`, `safe`, `prize`, `tax-credit`. |
| `is_free` | `bool` | Optional toggle. |
| `q` | `string` | Free-text search. Reserved escape hatch; bundles below don't use it. |

Posture keys are kebab-case: `just-starting`, `growing`, `raising`, `scaling`, `just-exploring`.

## The five bundles

### Just Starting

For founders at idea or entity-formation stage. Jordan (20, SLC, idea-only) and Amir (PhD commercializing research) both land here. The bundle prioritizes "validate before you incorporate" and "fundamentals before you scale." The keyhole is intentionally narrow — this posture's failure mode is too much catalog, not too little.

```yaml
filter:
  target_stage: [idea, pre-seed]
  goals_served: [validate-idea, legal-and-ip, learn-business-basics]
```

Live-data check (74 hits): the alphabetical top of the bundle includes `1-million-cups-orem`, `1-million-cups-salt-lake`, `boomstartup`, `brigham-young-university-byu-rollins-center`, `byu-law-entrepreneurship-clinic`, `byu-tech-transfer`, `first-step-entrepreneur`, `university-of-utah-lassonde-entrepreneurship-institute`, and `uofu-technology-licensing-office` (PIVOT Center). Both Jordan and Amir see editor-recommended resources in the top 15 with no pinning needed. **No `pinned_slugs` required.**

Rationale:

- `target_stage` constrained to `idea` and `pre-seed` cuts out anything assuming customers, revenue, or a team.
- `goals_served` pulls in business-basics training, IP/legal clinics, and idea-validation programs — the things Jordan and Amir actually need this week.
- Demographics intentionally not constrained: identity-specific support (e.g. SBA Vet for Marcus's analogue at this stage, women-rural for Maria's) lives across the result list naturally and shouldn't gate the chip.

Editor-recommended hits in the top 15:

- 1 Million Cups (Salt Lake / Orem) — Jordan's "this week" answer.
- BYU Rollins Center, Lassonde Entrepreneurship Institute, BoomStartup — Jordan's pre-accelerator lane.
- BYU Tech Transfer, U of U PIVOT Center, BYU Law & Entrepreneurship Clinic — Amir's research-commerce + IP/legal lane.
- First Step Entrepreneur (FSTEP) — free 7-day challenge, Jordan's lowest-friction starting point.

### Growing

For founders past formation, working on customers, hiring, and working capital. Marcus (Ogden, veteran, early manufacturing) lands here cleanly; Maria (Washington County, woman-owned, rural ag, scaling operations) also lands here for everything below "late-stage export." The keyhole widens past `idea` and pulls in the operational toolkit.

```yaml
filter:
  target_stage: [early, growth]
  goals_served:
    - find-customers
    - hire-and-train
    - get-loan
    - scale-operations
pinned_slugs:
  - weber-county-economic-development     # Marcus: Ogden + veteran + manufacturing
  - make-utah                             # Marcus: hard-tech makerspace
  - acceler8-wasatch                      # Marcus: northern-Utah aero/defense + veteran
  - utah-microloan-fund-umlf              # Maria: CDFI microloans, women+minority focus
  - utah-department-of-agriculture-food   # Maria: ag grants, Utah's Own
  - usu-extension-ecommerce-accelerator   # Maria: rural ecommerce training
```

Live-data check (75 hits): the unsorted alphabetical top is chamber-heavy (Box Elder, Cache Valley, Carbon, Davis, etc.) and buries Marcus's strongest matches at `m`/`n`/`w` and Maria's at `u`. Pinning the six slugs above guarantees both personas see at least three editor-recommended resources above the fold without changing the filter.

Rationale:

- `target_stage: [early, growth]` covers founders with a product and either early customers or proven revenue.
- `goals_served` is intentionally a four-way OR: someone in this posture might be hiring, raising debt, finding their first ten customers, or scaling operations — they all read the same chip the same way.
- Veteran/rural/manufacturing surfaces appear naturally because the data has them, not because the bundle filters for them — but `pinned_slugs` is needed because alphabetical ordering would otherwise bury Marcus and Maria below ten generic county chambers.

Editor-recommended hits (after pinning, in the top 15):

- Weber County Econ Dev — Marcus's Ogden answer.
- Make Utah, Acceler8 Wasatch, iMpact Utah, 47G — Marcus's manufacturing/aerospace lane.
- Utah Microloan Fund, USU Extension E-Commerce Accelerator, Utah Department of Agriculture — Maria's southern-Utah/rural-ag lane.
- Goldman Sachs 10,000 Small Businesses, Custom Fit Training — generic scaling-ops anchors that work for both.

### Raising

For founders explicitly seeking equity capital. Priya (B2B SaaS, ready to raise) lands here and abandons the page in 30 seconds if it doesn't surface investors fast.

```yaml
filter:
  target_stage: [seed, early]
  funding_type: [equity, convertible, safe]
  service_type: [accelerator, incubator, funding-equity]
```

Live-data check (22 hits): the alphabetical top 15 is essentially all VCs and angel groups — Album, Altitude Labs, Convoi Ventures, Epic Ventures, Grix, Kickstart Fund, LiaLaunch, Park City Angels, Pelion Ventures, Peterson Ventures, Pitted Ventures, Red Rock Angels, RevRoad, Salt Lake Angels. Priya's failure mode (anything other than investors and accelerators) does not happen. **No `pinned_slugs` required.**

Rationale:

- `target_stage: [seed, early]` is the equity-funded sweet spot in Utah.
- `funding_type: [equity, convertible, safe]` is widened beyond `equity` alone because all three are the same fundraising lane in the data — convertibles and SAFEs are how seed deals get done.
- `service_type` constraint is unusual at the posture level; we use it here because Priya's failure mode is *anything other than investors and accelerators showing up*. Filtering on service_type protects the keyhole.

Editor-recommended hits in the top 15:

- Kickstart Fund, Pelion Ventures, Peterson Ventures, Album, Epic Ventures — Utah's seed/early VC anchor list, B2B SaaS strong.
- Park City Angels, Salt Lake Angels, Red Rock Angels — angel-group coverage across the state.
- LiaLaunch — women-focused alternative for any persona variant.
- RevRoad, Altitude Labs — accelerator-with-equity options.

### Scaling

For late-stage founders thinking about exports, government contracts, and growth capital — not seed accelerators. David (medical device, exporting) and (sometimes) Maria land here.

```yaml
filter:
  target_stage: [growth, late]
  goals_served:
    - export-international
    - scale-operations
    - win-government-contracts
  service_type: [export-trade, gov-agency]
```

Live-data check (10 hits): all 10 are exactly on-shape — APEX Accelerator, Custom Fit Training, SBA 8(a), SBA HUBZone, SBA, U.S. Commercial Service, Utah Department of Agriculture, Utah Inland Port Authority, Utah MEP, World Trade Center Utah. David finds World Trade Center Utah, US Commercial Service, Utah MEP, and APEX without scrolling. **No `pinned_slugs` required.**

Rationale:

- `target_stage: [growth, late]` is the explicit signal "this founder is past the starting line."
- `goals_served` adds `win-government-contracts` alongside `export-international` and `scale-operations`: David's persona has obvious international-trade need, but late-stage Utah founders also commonly explore SBIR Phase III, set-asides, and gov-prime contracts. Including the goal protects against a thin keyhole.
- `service_type: [export-trade, gov-agency]` ensures international-ED partners and trade missions surface without depending on `goals_served` tagging being complete.

Editor-recommended hits (the entire result set is recommendable):

- World Trade Center Utah, U.S. Commercial Service — David's exports.
- APEX Accelerator (Utah's PTAC successor), SBA 8(a), SBA HUBZone — government-contracts lane.
- Utah MEP, Custom Fit Training — manufacturing scale + workforce.
- Utah Inland Port Authority, Utah Department of Agriculture — late-stage state-level partners.

### Just Exploring

For founders without a clear posture yet, and as the implicit default before any chip is tapped. **This bundle is not a filter object** — it's a hand-picked list of resource slugs curated for breadth across `target_stage`, `regions_served`, and `target_demographics`. The page renders them as a list of single-resource lookups.

The goal: every persona — Jordan, Maria, Marcus, Priya, David, Amir, and the seventh founder who fits none of the bins — sees themselves represented within the first scroll. If three southern-Utah rural-women resources or three veteran-manufacturing resources are missing from the list, the list is wrong.

See [Just Exploring curated browse rules](#just-exploring-curated-browse-rules) below for the slug list and the diversity rationale per slot.

## Just Exploring curated browse rules

The Just Exploring list is a hand-picked array of 20 resource slugs validated against live `list-resources` data. It is the only place in this concept where the source of truth is a list of specific resources rather than a filter. The list is editorial debt: it drifts as the catalog evolves and gets refreshed quarterly (see [Editorial debt](#editorial-debt)).

Each slot was filled by querying live data for that slot's defining facet (e.g. `target_demographics: [latino]`, `regions_served: [uinta-basin]`) and picking the strongest representative. Slugs below resolve in the current catalog. The page should treat unknown slugs as soft-missing (skip and continue, do not error) so that a stale slug after a future data refresh degrades gracefully rather than 500ing.

| # | Diversity slot | Slug | Rationale |
|---|---|---|---|
| 1 | Idea-stage urban (Jordan) | `1-million-cups-salt-lake` | Free weekly Wednesday-morning founder community in Sugar House — Jordan's lowest-friction "do something this week" answer. |
| 2 | Research-commerce (Amir) | `uofu-technology-licensing-office` | U of U PIVOT Center: tech transfer, patents, licenses, spinouts. The single most important resource for a U of U PhD commercializing research. |
| 3 | Pre-seed campus | `university-of-utah-lassonde-entrepreneurship-institute` | U of U flagship: Lassonde Studios, Tim Draper Challenge, Bench to Bedside, grants. The canonical Utah student/idea-stage program. |
| 4 | Manufacturing northern-Utah (Marcus) | `make-utah` | Pleasant Grove hard-tech makerspace, 50K sqft, prototyping equipment. Closest spiritual fit for Marcus's custom-fab need. |
| 5 | Veteran-specific support | `strive` | Free 8-week veteran startup training (VBRC + Syracuse IVMF), explicitly veteran-only. Marcus's identity-specific lane. |
| 6 | Women ag southern-Utah (Maria) | `lialaunch` | Women-focused advisory + investment fund, idea→scale. Strongest women-founder pick in the catalog. (Caveat: not southern-Utah-specific; combined with slot 7 to cover Maria.) |
| 7 | Rural southern-Utah | `five-county-association-of-governments` | Five County AOG: revolving loan fund + regional dev for southwest Utah's five counties (Washington, Iron, Beaver, Garfield, Kane). Maria's geographic anchor. |
| 8 | Latino / Hispanic founder | `suazo-business-center` | Bilingual nonprofit business center serving Latino entrepreneurs with advising, training, and CDFI lending. The strongest Latino-founder resource in the catalog. |
| 9 | Native / tribal entrepreneur | `utah-native-american-chamber-of-commerce` | Statewide chamber empowering Native American entrepreneurs and tribal economic development. |
| 10 | LGBTQ founder support | `utah-lgbtq-chamber-of-commerce` | Statewide LGBTQ+ chamber: certification, networking, advocacy, training. |
| 11 | New-American / refugee founder | `irc-slc-microbusiness-dream-lab` | IRC Salt Lake's Microbusiness Connection Center & New American Dream Lab — mentoring + annual pitch competition for refugee/immigrant founders. |
| 12 | Seed equity (Priya) | `kickstart-fund` | Mountain West pre-seed/seed VC since 2008, B2B SaaS strong (backed Lucid, Podium). Priya's canonical first call. |
| 13 | Seed accelerator | `boomstartup` | Utah-rooted virtual accelerator focused on getting startups to seed funding. |
| 14 | Growth-stage debt | `utah-microloan-fund-umlf` | Statewide CDFI microloans + free training for entrepreneurs who can't get bank financing; explicit women + minority demo tags. |
| 15 | Growth workforce / hiring | `custom-fit-training` | State-subsidized customized employee training program administered by the Utah System of Higher Education. The canonical Utah hire-and-train resource. |
| 16 | Late-stage export-trade (David) | `world-trade-center-utah` | Utah's flagship export org: trade missions, grants, global market support. David's first call. |
| 17 | Late-stage government contracts | `apex-accelerator` | Free state program (formerly PTAC) helping Utah biz win federal/state/local contracts. The canonical Utah govcon resource. |
| 18 | Healthcare / life-sciences | `bio-utah` | Utah's life-sciences trade association — biotech, medical devices, diagnostics, pharma. David's industry trade body and a strong industry anchor for any healthcare founder. |
| 19 | Outdoor / consumer / hospitality | `grow-utah-ramp` | Equity-free 10-week accelerator for Utah product, outdoor, and manufacturing startups. Covers the outdoor/CPG lane the catalog otherwise underweights. |
| 20 | Eastern-Utah / Uinta-Basin outlier | `vernal-innovation-hub` | Vernal coworking + incubator + Uintah Speed Pitch competition. The catalog's strongest Uinta-Basin geographic outlier — fills the eastern-Utah slot with an actual founder-support program rather than just an econ-dev office. |

Coverage summary across the 20 picks:

- **Stages represented:** idea (slots 1, 2, 3, 11, 20), pre-seed (3, 12, 13, 19), seed/early (12, 13, 14), growth (14, 15, 17, 18), late (16, 17, 18). Every stage has at least three picks.
- **Regions represented:** wasatch-front / SLC (1, 2, 3, 8, 10, 11, 18), northern-Utah (4, 5), southern-Utah (6, 7), eastern-Utah / Uinta-Basin (20), statewide (9, 12, 13, 14, 15, 16, 17, 19). No region is empty.
- **Demographics represented:** any/general (1, 3, 12, 13, 15, 17, 19), student-leaning (3), veteran (5), women (6, 14), rural (7, 20), latino/minority (8), native (9), lgbtq (10), new-american/refugee (11). All eight non-default demographic tags from the personas brief are covered.
- **Known gap (data-coverage, not list-bug):** there is no resource in the catalog with both `regions_served: [southern-utah]` and `target_demographics: [women]`. Maria's persona is served by combining slot 6 (women-focused statewide) and slot 7 (southern-Utah multi-county) rather than by a single resource. This is a flag for the next data-collection pass, not a list bug.

## Inline bundle export

This is the canonical machine-readable form. Posture keys are kebab-case. Filter values are exact enum values from [`/hackathon/resource`](/hackathon/data-models/resource).

```js
// Source of truth for the Resources Navigator's posture → filter mappings.
// If a build-time .js copy exists under /hackathon/resources/, treat this
// concept body as the source. Drift gets resolved here.
//
// Each bundle has a `filter` (sent to /hackathon/api/list-resources) and an
// optional `pinned_slugs` (resources the page lifts to the top of the
// rendered result list, in pinned order). Pinned slugs that don't appear
// in the filtered response are dropped silently.

export const POSTURE_BUNDLES = {
  "just-starting": {
    filter: {
      target_stage: ["idea", "pre-seed"],
      goals_served: ["validate-idea", "legal-and-ip", "learn-business-basics"],
    },
    pinned_slugs: [],
  },
  "growing": {
    filter: {
      target_stage: ["early", "growth"],
      goals_served: [
        "find-customers",
        "hire-and-train",
        "get-loan",
        "scale-operations",
      ],
    },
    pinned_slugs: [
      "weber-county-economic-development",     // Marcus: Ogden + veteran + manufacturing
      "make-utah",                             // Marcus: hard-tech makerspace
      "acceler8-wasatch",                      // Marcus: northern-Utah aero/defense + veteran
      "utah-microloan-fund-umlf",              // Maria: CDFI, women + minority
      "utah-department-of-agriculture-food",   // Maria: ag grants, Utah's Own
      "usu-extension-ecommerce-accelerator",   // Maria: rural ecommerce training
    ],
  },
  "raising": {
    filter: {
      target_stage: ["seed", "early"],
      funding_type: ["equity", "convertible", "safe"],
      service_type: ["accelerator", "incubator", "funding-equity"],
    },
    pinned_slugs: [],
  },
  "scaling": {
    filter: {
      target_stage: ["growth", "late"],
      goals_served: [
        "export-international",
        "scale-operations",
        "win-government-contracts",
      ],
      service_type: ["export-trade", "gov-agency"],
    },
    pinned_slugs: [],
  },
};

// Just Exploring is a hand-picked list, not a filter. Slugs below have been
// validated against live list-resources data; the page should treat any slug
// that fails to resolve as soft-missing (skip and continue, do not error).
export const JUST_EXPLORING_SLUGS = [
  "1-million-cups-salt-lake",                                    // 1.  idea-stage urban (Jordan)
  "uofu-technology-licensing-office",                            // 2.  research-commerce (Amir)
  "university-of-utah-lassonde-entrepreneurship-institute",      // 3.  pre-seed campus
  "make-utah",                                                   // 4.  manufacturing northern-Utah (Marcus)
  "strive",                                                      // 5.  veteran-specific
  "lialaunch",                                                   // 6.  women-focused (Maria)
  "five-county-association-of-governments",                      // 7.  rural southern-Utah (Maria)
  "suazo-business-center",                                       // 8.  latino founder
  "utah-native-american-chamber-of-commerce",                    // 9.  native / tribal
  "utah-lgbtq-chamber-of-commerce",                              // 10. lgbtq founder
  "irc-slc-microbusiness-dream-lab",                             // 11. new-american / refugee
  "kickstart-fund",                                              // 12. seed equity (Priya)
  "boomstartup",                                                 // 13. seed accelerator
  "utah-microloan-fund-umlf",                                    // 14. growth debt / CDFI
  "custom-fit-training",                                         // 15. growth workforce
  "world-trade-center-utah",                                     // 16. late export-trade (David)
  "apex-accelerator",                                            // 17. late government contracts
  "bio-utah",                                                    // 18. healthcare / life-sciences
  "grow-utah-ramp",                                              // 19. outdoor / consumer
  "vernal-innovation-hub",                                       // 20. eastern-Utah / Uinta-Basin
];
```

## Editorial debt

Bundle drift is the predictable failure mode. New resources land that should be in a bundle and aren't; resources get deleted out from under the Just Exploring list. The cadence:

- **Posture bundles** — review quarterly, ~30 minutes total across the four active postures. For each bundle: spot-check that `list-resources` with the bundle's filter returns a representative shortlist (length, breadth, freshness). Re-validate that pinned slugs still resolve. Tune values when new data has shifted the keyhole.
- **Just Exploring list** — refresh quarterly, ~30 minutes. For each diversity slot: verify the slug still resolves to a live, non-deleted resource that fits the slot's intent. Replace stale entries.

Total ongoing cost: **~1 hour per quarter.** Matches the editorial-debt math in [`resources-overview`](/hackathon/resources/resources-overview).

Trigger conditions to re-tune sooner than the quarterly cadence:

- New resources land in a bundle's filter combination and aren't represented.
- A diversity slot in Just Exploring goes empty (no live resource fits the slot).
- A pinned slug stops resolving (resource deleted or slug renamed).
- User feedback reports a posture chip that doesn't clear the two-minute test.
- A data-collection pass closes a known gap (e.g. a southern-Utah women-founder resource lands; promote it into Maria's slot 6 in Just Exploring and consider adding to Growing's `pinned_slugs`).

## Out of scope (v1)

Editorial-tooling cuts. (Product-shape cuts — chat, quiz, faceted sidebar, persona cards, map — live in [`resources-overview`](/hackathon/resources/resources-overview).)

- **No admin UI for editing bundles.** Bundles are plain text in this concept body, edited in-tree under version control. An admin UI is debt the v1 doesn't justify.
- **No analytics on posture selection.** Which chip gets tapped most isn't a v1 question; the page either clears the two-minute bar for each persona or it doesn't, and that's tested with users, not events.
- **No A/B tests on bundle contents.** With one editor and quarterly review cadence, A/B-testing bundles is overhead without payoff. If a bundle is wrong, an editor re-tunes — not a split test.
- **No automated bundle validation against live data.** A separate curation-pass task owns that, on the same quarterly cadence as editorial review.
