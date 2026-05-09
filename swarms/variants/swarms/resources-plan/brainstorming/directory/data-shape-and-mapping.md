# What's in a startup record and how it maps to the page

Pulled from `list-startups` and the startup model. Field inventory
first, then mapping notes.

## The fields, by role

### Identity / display
- `name`, `slug` — display + url
- `description` — card and detail
- `logo_url` — card thumbnail, header
- `photo_gallery` — array; the projectable visual material

### External links
- `website`, `linkedin_url`
- `job_postings_url` — only meaningful if `is_hiring`

### Geography (rich)
- `address`, `street`, `city`, `state`
- `lat`, `lng`, `lat_lng_precision`
  - the precision field implies "we don't always know the exact
    address" — useful UI signal (city pin vs street pin)

### Classification (closed enums)
- `sector` (single) — 7 values: b2b-software, bio-medtech,
  consumer, energy, fintech, marketplaces, security
- `stage` (single) — 7 values: bootstrapped, pre-seed, seed,
  series-a, b, c, d-plus
- `employees` (single) — 6 buckets: 2-10, 11-50, 51-200,
  201-500, 501-1000, 1000-5000

### Time / size
- `founded_year`
- `employees_count` (vs the bucket — exact number when known)
- `open_positions_count` (vs is_hiring bool — exact count)

### Hiring
- `is_hiring` (bool)
- `open_positions_count`
- `job_postings_url`

### Funding
- `funding_total_usd`
- `funding_last_round_series`
- `funding_last_round_year`

### Status
- `company_status` — active / acquired / shutdown
- `status_note` — free text ("acquired by X in 2023")

### Cross-links
- `programs_attended` (jsonb array; items reference resource_id)
  — links Directory to Resources Navigator. *This is structurally
  interesting.* "Show me all Lassonde alumni" is one query away.
- `tags` — free-form, probably noisy

### Provenance
- `verification_status` — imported / scraped / verified
- `source`

## Filter inventory at a glance

| Filter | Cardinality | Audience that cares | Type |
|---|---|---|---|
| `sector` | 7 | All three (esp. investor) | multi |
| `stage` | 7 | Investor (B, A) | multi |
| `employees` | 6 | Investor B, founder C | multi |
| `is_hiring` | bool | Founder C, investor B | bool |
| `funding_min/max_usd` | range | Investor B | numeric |
| `has_funding` | bool | Investor B (filter out bootstrapped) | bool |
| `company_status` | 3 | Default active; "acquired" view = ecosystem story | multi |
| `verification_status` | 3 | Mostly internal | multi |
| `programs_attended` | resource_id | Founder C (peers from same program) | id |
| free-text `q` | — | All | text |
| city/region | — | **Not in routine yet** but matters | derive |

**Notable gap:** there's no first-class city/region filter in the
routine. The data has `city` and `lat/lng`. A real directory page
will want this — "show me Park City fintech" is a natural query.
Worth flagging as a probable extension before/during design.

## Data caveats that affect display

- **Sector is single-value.** A consumer-fintech startup gets one
  bucket. Some misfiles inevitable. Cards probably need to handle
  "one tag, possibly slightly wrong."
- **Funding is a single total + last round.** No round-by-round
  history. So the card can show "Series A · 2023 · $8M total"
  but can't show a sparkline of rounds. That's fine — it's enough
  signal for both audiences without overpromising structure.
- **`employees` bucket vs `employees_count`.** When both are
  present, prefer the exact count for display ("47 employees")
  but use the bucket for filtering. Don't show both.
- **`company_status: acquired` records exist.** They're hidden by
  default in the API. *The Directory page should think
  intentionally about whether/how to expose them — they're some
  of the best ecosystem proof points but they pollute "who's
  building now" browse.*
- **`verification_status: imported / scraped` is most of the
  data.** This is real — most companies haven't claimed yet. UI
  should not stamp "UNVERIFIED" all over them or the directory
  looks empty/sketchy. Treat verified as an *upgrade signal*, not
  unverified as a *demerit.*
- **`photo_gallery` is the differentiator** between a directory
  that's a spreadsheet and one that's projectable. Most records
  probably don't have photos yet (claim-driven). The page needs
  to look good at low photo coverage AND scale up gracefully as
  coverage grows.
- **`lat_lng_precision` matters for map view.** Some companies
  have street-level pins, some have city-level. Showing a precise
  pin for a city-precision record is a lie.

## Mapping notes (raw, not decisions)

- **The card has more to say than the resource card.** Logo,
  photo, name, sector chip, stage chip, city, hiring badge,
  funding line — that's a lot to fit. Probably want at least
  two card densities (compact for grid, expanded for list).
- **Investor view wants *funding visible on card.*** Founder view
  wants *city + hiring visible on card.* Same data, different
  emphasis. View modes might be the right answer, not just
  filters.
- **Map view is real for this product.** Unlike resources where
  most records serve regions, every active startup has a single
  HQ point (with varying precision). This makes a map *the*
  natural primary view, especially for the investor-spectacle
  audience.
- **Detail page is richer than the resource detail.** Full photo
  gallery, full description, hiring panel, funding panel, programs
  attended (cross-link to Resources!), claim/edit affordance.
- **Cross-link to Resources is a lever.** If a startup attended
  Lassonde, the detail page can show "Lassonde Founder Catalyst —
  see resource". That's the kind of thing that makes the platform
  feel *integrated* rather than two separate tools.
