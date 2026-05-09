# Startup Directory — Data Schema

The schema for a single startup entry in the directory data, plus what each field contains. Source of truth: `context/map.json` (220 entries).

Cross-link with `data-issues.md` for operational caveats.

## Schema

```jsonc
{
  // === Identity ===
  "id": "alcomy",                      // slug of name; used as primary key
  "slug": "alcomy",                    // == id; URL-safe form of name
  "name": "Alcomy",                    // company name

  // === Description ===
  "description": "...",                // free-text. May be empty. Some entries
                                       // describe a different company than the
                                       // row name (see data-issues.md).

  // === Web links ===
  "website": "https://alcomy.com",
  "linkedin_url": "http://www.linkedin.com/company/alcomy",

  // === Address ===
  "address": "815 West 1250 South, Orem, UT",  // full address string
  "street": "815 West 1250 South",     // parsed
  "city": "Orem",                      // parsed
  "state": "UT",                       // parsed
  "lat": 40.2742934,                   // Nominatim geocode
  "lng": -111.7148543,
  "lat_lng_precision": null,           // null (146) | "city-jittered" (64) | "state-fallback" (10)

  // === Classification ===
  "stage": null,                       // null | bootstrapped | pre-seed | seed |
                                       // series-a | series-b | series-c | series-d-plus
                                       // Source-spreadsheet field. Null on the majority
                                       // of rows (~146 of 220).
  "employees": "2-10",                 // 2-10 | 11-50 | 51-200 | 201-500 | 501-1000 | 1000-5000
  "sector": "b2b-software",            // b2b-software | bio-medtech | consumer | energy |
                                       // fintech | marketplaces | security

  // === Brief-required fields, mostly null until enriched ===
  "founded_year": null,                // null on most source rows; populated by enrichment
  "is_hiring": null,                   // null on most source rows; populated by enrichment
  "job_postings_url": null,            // null on most source rows; populated by enrichment
  "logo_url": null,                    // null on most source rows; populated by enrichment
  "photo_gallery": [],                 // empty on all source rows
  "tags": [],                          // empty on all source rows

  // === Cross-links to resources.json ===
  "programs_attended": [               // 63 of 220 rows have ≥1
    {
      "resource_id": "2611",
      "title": "Kickstart Fund",
      "source": "https://kickstart.com/companies"
    }
  ],

  // === Enrichment fields (null until enrichment pipeline runs) ===
  "employees_count": 94,               // real headcount — more precise than employees bucket
  "open_positions_count": 3,           // open job count as of last enrichment run; 0 = checked, none

  // === Funding panel (null on un-enriched rows) ===
  "funding_total_usd": 12000000,       // whole USD (not cents)
  "funding_last_round_series": "Series A",
                                       // CLOSED 9-VALUE MIXED-CASE ENUM:
                                       // Bootstrapped | Pre-seed | Seed | Series A | Series B |
                                       // Series C | Series D | Series E+ | Acquired
                                       // NOTE: different vocabulary AND different value style from
                                       // `stage` (lowercase-hyphen). They do not interchange.
  "funding_last_round_year": 2023,     // year only (no month/day); 1900–2030

  // === Company lifecycle ===
  "company_status": "active",          // active | acquired | shutdown
                                       // Distinct from verification_status (data quality).
                                       // list-startups DEFAULTS to active-only when the
                                       // company_status filter is omitted.
  "status_note": null,                 // free-text explanation when company_status != active
                                       // (e.g. "Acquired by Motorola Solutions in Nov 2025.")

  // === Provenance / verification ===
  "verification_status": "imported",   // imported | scraped | verified — currently "imported" on all
                                       // source rows. Tracks data quality, not company state.
  "source": "state-provided",          // free-text origin label; vocabulary will grow

  // === Timestamps ===
  "created_at": "2025-01-15T10:30:00Z",
  "updated_at": "2025-01-15T10:30:00Z"
}
```

### Fields removed from the response

For anyone porting from older agent prompts or fixtures, these fields no longer
exist on the `list-startups` / `get-startup` response: `description_verified`,
`industry_linkedin`, `headquarters`, `funding_last_round_date`,
`funding_last_round_amount_usd`, `funding_investors`, `field_provenance`.

### Free-text `q` scope

`list-startups`'s `q` parameter searches **`name` and `description` only**. It
does NOT cover address/city, tags, programs_attended, or any other field. Use
the closed-enum filters for everything else; there is no city or location
filter today.

## Closed enums

### `stage`
```
null, bootstrapped, pre-seed, seed, series-a, series-b, series-c, series-d-plus
```

Source-spreadsheet field, lowercase-hyphenated. Null on ~146 of 220 rows. **This
is the only stage-shaped field that `list-startups` filters on.** Do not confuse
with `funding_last_round_series` (different enum, different value style — see
below).

### `funding_last_round_series`
```
Bootstrapped, Pre-seed, Seed, Series A, Series B, Series C, Series D, Series E+, Acquired
```

**Closed 9-value mixed-case enum** — display strings as they appear on the
record, e.g. `"Series A"`, not `"series-a"`. Sourced from the enrichment
pipeline; null on un-enriched rows. Available **on the response** but **not**
as a filter on `list-startups` — use `stage` for filtering. Unlike `stage`,
this enum includes `Series E+` and `Acquired`.

### `company_status`
```
active, acquired, shutdown
```

Lifecycle status of the company itself. **`list-startups` defaults to
`active`-only when the `company_status` filter is omitted or empty.** Pass an
explicit list (e.g. `["active", "acquired"]` or `["acquired"]`) to opt out.
Distinct from `verification_status`, which tracks data quality.

### `employees`
```
2-10, 11-50, 51-200, 201-500, 501-1000, 1000-5000
```
Distribution: `2-10` (73), `11-50` (87), `51-200` (41), `201-500` (13), `501-1000` (5), `1000-5000` (1).

### `sector`
```
b2b-software, bio-medtech, consumer, energy, fintech, marketplaces, security
```

**Seven categories — that's it.** No `aerospace-defense`, `agriculture`, `medtech`, `cybersecurity`, `manufacturing`, `software-it`, `cpg`, `outdoor-rec` etc. `b2b-software` is overloaded; `bio-medtech` collapses bio + medical device + diagnostics; `security` mixes cybersecurity and physical security.

This is also a **different vocabulary** from `industry_focus` in `resources.json` (22 values, much wider). The two never reconcile.

### `lat_lng_precision`
- `null` (146 rows) — precise address geocoded via Nominatim
- `city-jittered` (64 rows) — city center + ~2-mile deterministic jitter so pins don't stack
- `state-fallback` (10 rows) — no city info; pinned to downtown SLC

UI implication: 34% of pins (`city-jittered` + `state-fallback`) are not actually where the company is. Either show all pins identically (deceptive at high zoom), style them differently, or don't show pins.

### `verification_status`
```
imported, scraped, verified
```
Verification ladder for the row. Currently `imported` on every source row
(no enrichment or human review yet). Transitions are one-way:
`imported → scraped → verified`.

### `source`
Free-text provenance label. Currently `"state-provided"` on every source row.
Not a closed enum — vocabulary will grow as new ingest paths appear
(e.g. `"manual"`, `"linkedin-import"`).

## Cross-link distribution

`programs_attended` is the only field carrying genuinely *new* knowledge — what programs / accelerators / VCs each company went through, cross-linked to `resources.json` by `resource_id`.

- **63 of 220 companies** have ≥1 program attended.
- **83 total cross-links** across those 63 companies.
- **157 companies have an empty array** (~71% of the dataset).

Most-cited resources: Kickstart Fund (`2611`), Lassonde (`2582`), and a handful of VCs / accelerators. Each link entry's `source` URL points at the program's "portfolio" or "alumni" page.

## What's missing vs. what the brief asks for

The brief's "rich company profile pages must include": *Name, Website, Employees, Sector, Year founded, LinkedIn, Description, Address, Hiring status, Job postings, Photo gallery.*

| Field | In data? | Notes |
|---|---|---|
| Name | ✓ | populated |
| Website | ✓ | populated |
| Employees | ✓ | populated (bucket); `employees_count` adds a real number when enriched |
| Sector | ✓ | populated (narrow 7-value enum) |
| **Year founded** | partial | `founded_year` exists as a real field; null on un-enriched rows |
| LinkedIn | ✓ | populated |
| Description | ✓ | populated (sometimes for a different company than the row — see data-issues.md) |
| Address | ✓ | populated |
| **Hiring status** | partial | `is_hiring` exists; null on un-enriched rows. `open_positions_count` is the richer signal when present. |
| **Job postings** | partial | `job_postings_url` exists; null on un-enriched rows |
| **Photo gallery** | ✗ | `photo_gallery` is `[]` until populated by self-service profile flow |

All eleven required fields now exist as real columns. Most are populated on
source rows; the rest become available as the enrichment pipeline runs and as
founders self-service their profiles via the claim flow.

## Enrichment opportunities

Acquiring richer profile data — beyond the brief's required fields populated — means pulling from sources outside the source spreadsheet.

**LinkedIn company pages, unauthenticated and publicly visible, surface most of what a directory needs.** Per the company-overview page for a typical Utah startup:

- Tagline + About-us paragraph
- Industry (LinkedIn's own taxonomy — broader than the 7-sector enum)
- Company size bucket *and* a real employee count ("View all 94 employees")
- Headquarters
- Founded year (structured field, when set)
- Type (Privately Held / Public / etc.)
- All locations
- Logo + cover image
- Follower count
- **Funding panel when present:** total rounds, last round (series + date), last round amount in USD, named investors with logos
- **Jobs tab:** every open role with title, location, posted date; click-through gives full JD and applicant count

Basically the investor-facing fact sheet, free, per company. The Crunchbase paywall only matters for cap-table-level detail a directory doesn't need.

### Tier-list of enrichable fields

| Field | Where it lives | Effort |
|---|---|---|
| `founded_year` | LinkedIn company page ("Founded" field, structured) | low |
| `logo_url` / cover image | LinkedIn page, or Clearbit `logo.clearbit.com/{domain}`, or `{website}/favicon.ico` | trivial |
| `funding_total_usd` + `funding_last_round_series` + `funding_last_round_year` | LinkedIn funding panel (when present) | low |
| `employees_count` (real number, not bucket) | LinkedIn "View all N employees" | low |
| Verified description / tagline | LinkedIn About + company website /about page | low |
| `is_hiring` / `job_postings_url` / `open_positions_count` | LinkedIn jobs tab on the company page | low — direct boolean, link, and count |
| Open roles with detail | LinkedIn jobs tab + click-through per role | medium — N+1 fetches per company |
| Twitter/X handle | Website footer, LinkedIn page | low |
| Founders / leadership | LinkedIn employees panel filtered to founder-level titles | medium — noisy without judgment |
| `photo_gallery` | Company website's about/team/office pages | medium — quality varies wildly |
| Press mentions / news | Google News, TechCrunch RSS | medium — noisy |
| Tech stack / what they do (refined) | Website /about + LLM summarization | medium |
| `company_status` + `status_note` (acquired / shutdown signal) | Press releases, LinkedIn page banners, Crunchbase exit data | medium — date and acquirer often need a manual confirmation |

What's *plausibly impossible* without the self-service flow:
- Any **subjective signal** the company chooses to share — culture, perks, hero photos
- **Anything paywalled** at scale — Crunchbase Pro cap-table data, full PitchBook pulls
- **Real-time signals** — exact hiring velocity, headcount changes (decay fast; needs re-fetching)

### Merge / override policy when scraped data conflicts with source

- **LinkedIn wins for company-self-published facts** — `founded_year`, real employee count / size bucket, HQ, description, industry. The company maintains its own LinkedIn page; the spreadsheet is whoever-typed-it.
- **Source wins for non-LinkedIn knowledge** — `programs_attended` doesn't appear on LinkedIn. `stage` is source-only; LinkedIn's funding panel gives funding round dates, a stronger signal than the spreadsheet's free-text `stage`, but `stage` stays source-only until there's a decision to derive stage from the funding panel instead.
- **Each merged field carries provenance.** A scraped field stores `source: "linkedin"`, `fetched_at: "..."`, and the raw value. UI can show "as of <date>".
- **Verification status becomes real.** Untouched row → `imported`. Successfully scraped → `scraped`. Manually corrected → `verified`.
