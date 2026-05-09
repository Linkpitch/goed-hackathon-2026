# What's in a resource and how that maps to the page

Pulled from `list-resources` and the resource data model. This is
just the inventory — what fields exist, what their cardinality is,
and what they're plausibly *for* in the UI.

## The fields, by role

### Identity / display
- `title`, `slug` — name + url
- `short_description`, `long_description` — card vs detail
- `primary_service` (single) — the headline category
- `tags` — free-form, probably noisy

### Audience filters (multi-value)
- `service_type` — 25 enum values. **Big.**
- `target_stage` — 7 values (idea → late + any)
- `target_demographics` — 17 values (women, veteran, rural, lgbtq,
  several specific ethnic communities, student, youth, any)
- `industry_focus` — 24 values
- `goals_served` — 13 values, *outcome-shaped* (get-grant,
  find-space, hire-and-train, export-international…)

### Geography
- `geographic_scope` — single (national / statewide / multi-county
  / county / city / region)
- `regions_served` — Utah-region buckets (wasatch-front,
  southern-utah, etc.)
- `counties_served`, `cities_served` — open-ended
- `address`, `lat`, `lng` — for "near me" / map view

### Money
- `is_free` (bool, nullable)
- `fee_summary` (text)
- `funding_amount_range` (text)
- `funding_type` — 8 values (grant, loan, microloan, equity,
  convertible, safe, prize, tax-credit)
- `deadlines` (text — not structured)
- `eligibility_summary` (text)

### Engagement
- `link`, `application_url`
- `application_type` — application / membership / inquiry / walk-in
  / event-registration / self-serve
- `email`, `phone`

### Offerings & alumni
- `key_offerings` (jsonb: `{text, when?}` items)
- `notable_alumni` (jsonb)
- `alumni_source_url`, `alumni_check_notes`
- `programs_attended` (jsonb)

### Provenance / admin
- `verification_status`, `verification_notes`, `source_added_by`
- `*_original` raw audit fields
- `deleted_at`, `created_at`, `updated_at`

## Filter inventory at a glance

| Filter | Cardinality | Discriminates personas? | Type |
|---|---|---|---|
| `target_stage` | 7 | **Heavily** (Jordan vs Priya vs David) | multi |
| `goals_served` | 13 | Strongly (outcome-shaped, founder-vocab) | multi |
| `target_demographics` | 17 | Strongly for Maria, Marcus | multi |
| `regions_served` | 10 | Strongly for Maria, Marcus, rural | multi |
| `industry_focus` | 24 | Moderate; high for Amir/David | multi |
| `service_type` | 25 | Weak — too granular for founder UI | multi |
| `funding_type` | 8 | Strong for Priya | multi |
| `geographic_scope` | 6 | Weak as a primary filter | single |
| `application_type` | 6 | Weak | single |
| `is_free` | bool | Useful as a toggle | bool |

## Mapping notes (raw, not decisions)

- **`goals_served` is the founder-vocabulary filter.** "Get a
  grant," "find space," "hire and train" — these read like things
  a person would say. `service_type` reads like an internal
  taxonomy. There's an argument the primary navigation IS
  goals_served, with stage and demographics as secondary cuts.
- **`target_stage` is the cleanest discriminator.** Almost every
  persona has a clearly different stage. If the page asks one
  question, it's probably stage.
- **`target_demographics` is dangerous as a self-select filter.**
  "Are you a woman?" as a filter checkbox feels off. But if the
  page *infers* it (Maria says she's an ag operator in
  Washington County, page surfaces women-rural-ag stuff
  automatically), that's the right mood.
- **`service_type` x 25 values is too many for a primary filter.**
  Group these. Probable groupings: funding (5 of them),
  ecosystem/community (chamber, trade-association, ecosystem-org,
  econ-dev, gov-agency), workspace (coworking, makerspace,
  real-estate, incubator, accelerator), people-help (mentorship,
  training, education, talent), specialized (legal, marketing-
  sales, export-trade, data-research), event (event, networking).
- **Geography is two layers.** Region (the closed enum, Utah
  buckets) is useful for filtering. County/city is useful for
  display ("serves Washington County") and for "near me" sorting.
- **Cards probably need:** title, short_description, primary
  service, stage chips, geography chip, free/cost chip, funding
  range if relevant, funding type if relevant, application type
  hint. Maybe alumni count badge for accelerators.
- **Detail page probably needs:** all of the above plus
  long_description, key_offerings (the structured list with
  optional `when` predicates), eligibility_summary, deadlines,
  notable_alumni, programs_attended, contact info, application_url
  CTA.
- **Map view is plausible** for resources with lat/lng. But many
  resources won't have a single point — `regions_served` is a
  set, not a coordinate. So map can't be the primary view.
