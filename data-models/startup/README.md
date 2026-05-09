# Startup

The `startups` table is the core of the Utah Startup Directory. Each row is one company.

## Source data

220 startups loaded from `context/map.json`, which was compiled from a Utah state-provided spreadsheet. Every row arrives with `verification_status: "imported"` and `source: "state-provided"`. No row in the source data has been independently research-confirmed.

The source data is good enough to build a directory — names, websites, LinkedIn URLs, addresses, geocoordinates, employee buckets, sector classifications, and company lifecycle status are all present.

### Known source data issues

- **Description-name mismatches**: At least one row (`alcomy`) carries a description written for a different company (`alphaMountain`). Both companies are in the dataset. A sweep before launch is recommended.
- **Duplicate `id` values**: `referpro`, `neighbor`, and `solo` each appear twice in `map.json`. The import task uses `ON CONFLICT (id) DO NOTHING` — the second occurrence is silently dropped. The surviving row is whichever was inserted first.
- **Garbage in `city`/`state`**: Some rows have zip codes in `state` (e.g. `"UT 84043"`), full state names (e.g. `"Utah 84041"`), or address fragments in `city` (e.g. `"dr. Park City"`). These are inherited from the source spreadsheet and are not normalized by the model.
- **Geocoding precision**: 146 rows are precisely geocoded. 64 rows are city-jittered (~2-mile deterministic offset so pins don't stack). 10 rows fall back to downtown SLC. See `lat_lng_precision`.

## Enrichment flow

After the initial import, the enrichment pipeline populates additional fields for each startup. Sources include LinkedIn, Crunchbase, Tracxn, Pitchbook, and job board APIs. The pipeline targets:

- Company lifecycle: `company_status`, `status_note`
- Headcount: `employees_count` (from source field `employee_count_exact`)
- Hiring: `is_hiring`, `job_postings_url`, `open_positions_count`
- Funding panel (when available): `funding_total_usd`, `funding_last_round_series`, `funding_last_round_year`
- Profile: `founded_year`, `logo_url`

After a successful enrichment pass, `verification_status` advances to `"scraped"`.

The funding panel is the investor-legibility headline. Investors browsing the directory can immediately see which companies have raised, how much, and at what stage — without clicking through to external sources.

## Merge policy

When enriched data conflicts with source data, the following rules apply:

| Field | Winner | Rationale |
|-------|--------|-----------|
| `founded_year` | Enrichment | Structured field from enrichment sources is more reliable than the spreadsheet |
| `employees_count` | Enrichment | Real count from enrichment pipeline |
| `employees` (bucket) | Enrichment | Update the bucket if the enrichment clearly contradicts the source |
| `funding_*` fields | Enrichment | Enrichment pipeline is the authoritative public source |
| `company_status` | Enrichment | Lifecycle status (active/acquired/shutdown) sourced from enrichment |
| `programs_attended` | Source | Does not appear in enrichment sources; source spreadsheet is the only record |
| `stage` | Source | Enrichment funding panel gives round labels, not stage labels; stage stays source-authoritative |
| `sector` | Source | Enrichment taxonomy doesn't map to the 7-value sector enum |

## Verification ladder

```
imported → scraped → verified
```

- **`imported`**: Row loaded from source spreadsheet. No additional verification.
- **`scraped`**: At least one field enriched via the enrichment pipeline.
- **`verified`**: A human (owner via claim flow, or admin) has reviewed and confirmed the data.

Transitions are one-way. A verified row that gets re-enriched stays `verified`.

## Indexes

```sql
PRIMARY KEY (id)
UNIQUE (slug)
INDEX ON (sector)
INDEX ON (stage)
INDEX ON (employees)
INDEX ON (is_hiring)
INDEX ON (company_status)
GIN INDEX ON (programs_attended)   -- jsonb
```

The filter indexes (`sector`, `stage`, `employees`, `is_hiring`, `company_status`) support the directory's primary filter UI. The GIN index on `programs_attended` supports queries like "show me all startups that went through Kickstart Fund".

## Cross-model relationships

- **`startup_owner_claims`** (see `/hackathon/startup-owner-claim`): the claim model holds a `startup_id` FK pointing to `startups.id`. A startup row does not carry a `claim_id` — the relationship is owned by the claim.
- **`resources`** (see `/hackathon/resource`): `programs_attended[].resource_id` references `resources.id`. This is a denormalized jsonb cross-link, not a foreign key constraint. The `title` is denormalized into each entry for read performance.
- **`admin_users`** (see `/hackathon/admin-user`): admin users may set `verification_status: "verified"`.
