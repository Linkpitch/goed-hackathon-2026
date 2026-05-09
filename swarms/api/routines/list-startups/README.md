# list-startups

Filterable, paginated list of startups. Powers all directory views in the Startup Directory.

**Public** — no authentication required.

## Input

```json
{
  "q": "drone",
  "sector": ["b2b-software", "bio-medtech"],
  "stage": ["seed", "series-a"],
  "employees": ["11-50"],
  "is_hiring": true,
  "funding_min_usd": 1000000,
  "funding_max_usd": 50000000,
  "has_funding": true,
  "verification_status": ["verified"],
  "program_id": "2611",
  "city": "salt-lake-city",
  "min_funding_year": 2022,
  "max_funding_year": 2025,
  "has_photo": true,
  "claimed_only": true,
  "sort": "funding_year_desc",
  "limit": 50,
  "offset": 0
}
```

### Fields (all optional)

- `q` (string): Free-text search across `name`, `description`, `description_verified`, `industry_linkedin` (ILIKE).
- `sector` (string[]): One or more of `b2b-software`, `bio-medtech`, `consumer`, `energy`, `fintech`, `marketplaces`, `security`.
- `stage` (string[]): `bootstrapped`, `pre-seed`, `seed`, `series-a`, `series-b`, `series-c`, `series-d-plus`.
- `employees` (string[]): Bucket enum: `2-10`, `11-50`, `51-200`, `201-500`, `501-1000`, `1000-5000`.
- `is_hiring` (bool).
- `funding_min_usd` (int): Lower bound on `funding_total_usd`.
- `funding_max_usd` (int): Upper bound on `funding_total_usd`.
- `has_funding` (bool): `true` ⇒ `funding_total_usd IS NOT NULL`; `false` ⇒ `IS NULL`.
- `verification_status` (string[]): `imported`, `scraped`, `verified`.
- `program_id` (string): Filters to startups whose `programs_attended` jsonb array contains an entry with this `resource_id`.
- `city` (string): Case-insensitive equality on the `city` column (`LOWER(city) = LOWER($city)`). The routine does **not** consult a city allowlist — the caller passes whatever value it wants (typically a normalized slug-form name from the curated city list). Garbage values present in the data (`"Utah"`, `"UT 84043"`, `"dr. Park City"`) won't match any legit query — accepted data-quality tradeoff.
- `min_funding_year` (int): Lower bound on `funding_last_round_year`.
- `max_funding_year` (int): Upper bound on `funding_last_round_year`.
- `has_photo` (bool): `true` ⇒ `COALESCE(array_length(photo_gallery, 1), 0) > 0`; `false` ⇒ `COALESCE(array_length(photo_gallery, 1), 0) = 0`. (`photo_gallery` is a Postgres `text[]` array, not `jsonb`; `array_length` of NULL or an empty array is NULL, which `COALESCE` normalizes to `0`.)
- `claimed_only` (bool): `true` ⇒ only startups with at least one active (non-revoked) owner claim in `startup_owner_claims`. Implemented via `EXISTS` (not a join) so total counts and pagination remain correct.
- `sort` (string): One of `name_asc` (default), `funding_year_desc`, `funding_total_desc`, `acquired_recency`. Unknown values reject with 400. See [Sort](#sort) below.
- `limit` (int): Default `50`, max `500`.
- `offset` (int): Default `0`.

## Sort

The `sort` parameter selects the ORDER BY clause. **All sorts use `name ASC`
as a final tie-breaker** so `LIMIT`/`OFFSET` pagination is stable across
requests, even when the leading sort key has many ties.

| Sort | ORDER BY |
|------|----------|
| `name_asc` (default) | `name ASC` |
| `funding_year_desc` | `funding_last_round_year DESC NULLS LAST, funding_total_usd DESC NULLS LAST, name ASC` |
| `funding_total_desc` | `funding_total_usd DESC NULLS LAST, name ASC` |
| `acquired_recency` | `COALESCE(NULLIF(SUBSTRING(status_note FROM '\d{4}'), '')::int, funding_last_round_year) DESC NULLS LAST, name ASC` |

### `acquired_recency` heuristic

There is no first-class `acquired_year` column today, so this sort is
best-effort: it pulls the **first 4-digit run** out of `status_note` via
Postgres' regex `SUBSTRING(... FROM '\d{4}')`, casts to `int`, and falls back
to `funding_last_round_year` when no year is embedded in the note. Notes like
`"Acquired by Motorola Solutions in Nov 2025."` extract cleanly to `2025`;
notes without a year sort by funding-round year instead, and rows with neither
sort to the bottom (`NULLS LAST`).

The routine does **not** force `company_status = ['acquired']` when this sort
is selected — the frontend pairs the sort with that filter as needed.

## Output

```json
{
  "startups": [
    { "id": "alcomy", "slug": "alcomy", "name": "Alcomy", "...": "..." }
  ],
  "total": 220,
  "limit": 50,
  "offset": 0
}
```

`startups[]` items follow the full `/hackathon/startup` data model — every column on the `startups` table mapped 1:1 with snake_case keys.

## Errors

```json
{ "error": "invalid value \"foo\" for sector" }
```

Common errors:
- `invalid value "<v>" for <field>` — when an enum filter contains a value not in the closed enum (400).
- `limit exceeds maximum of 500` (400).
- `limit must be >= 0`, `offset must be >= 0` (400).

## Web Component

```html
<list-startups></list-startups>
<list-startups dir="/x/alera/projects/hackathon"></list-startups>
```

## Dependencies

- `/webapp-core/database/execute-query` — Postgres gateway.
