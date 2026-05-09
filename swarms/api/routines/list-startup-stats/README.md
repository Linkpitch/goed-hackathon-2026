# list-startup-stats

Aggregate stats for the Startup Directory — total companies, total
funding raised, acquisitions count, cities represented, and an optional
per-cluster breakdown. Powers the homepage "by the numbers" chyron, the
mini-map cluster badges, and the sector / city / program section-page
numbers strips.

Public — no auth required, matching `list-startups`.

> **Note: response keys are camelCase**, intentionally diverging from the
> snake_case used elsewhere in the hackathon API (e.g. `funding_total_usd`).
> This is a computed payload, not a row from the `startups` table — the
> spec calls for camelCase verbatim and we honor it.

## Input

```json
{ "scope": { "sector": "fintech", "city": "Lehi", "program_id": "2611" } }
```

All fields are optional. Empty body, missing `scope`, or `scope: {}` all
mean "global aggregate."

### Fields

- `scope` (optional object) — restricts every aggregate.
  - `scope.sector` — one of `b2b-software`, `bio-medtech`, `consumer`,
    `energy`, `fintech`, `marketplaces`, `security`. Validated.
  - `scope.city` — exact case-insensitive match on the raw `city`
    column. The column is messy free text (see caveat below); callers
    should pass the precise value they want.
  - `scope.program_id` — resource id. Matches startups whose
    `programs_attended` jsonb contains `{resource_id: <id>}`.

## Output

```json
{
  "totalCompanies": 220,
  "fundingRaisedUsd": 2100000000,
  "acquisitionsCount": 42,
  "citiesRepresented": 73,
  "perCluster": {
    "salt-lake-city": { "companies": 87, "fundingRaisedUsd": 950000000 },
    "lehi":           { "companies": 28, "fundingRaisedUsd": 410000000 },
    "provo":          { "companies": 19, "fundingRaisedUsd": 220000000 },
    "park-city":      { "companies": 12, "fundingRaisedUsd": 180000000 },
    "ogden":          { "companies":  6, "fundingRaisedUsd":  40000000 },
    "st-george":      { "companies":  3, "fundingRaisedUsd":  10000000 }
  }
}
```

### Field definitions

- `totalCompanies` — count of rows where `company_status IN ('active','acquired')` and the scope filters match.
- `fundingRaisedUsd` — `SUM(funding_total_usd)` over the same set, in whole US dollars (not cents). Frontend formats (e.g. `$2.1B`).
- `acquisitionsCount` — count of rows where `company_status='acquired'` and the scope filters match.
- `citiesRepresented` — `COUNT(DISTINCT lower(trim(city)))` over `company_status IN ('active','acquired')` plus scope, with NULL/blank cities excluded.
- `perCluster` — present when `scope.city` and `scope.program_id` are both unset. Returns one entry per curated cluster (six total), with all six keys always present (zero values when no companies match). Sector scope flows through — sector-scoped requests return the sector-filtered cluster breakdown.

### Implicit filters

- **`shutdown` rows are excluded from every metric.** The base filter is `company_status IN ('active','acquired')` everywhere except `acquisitionsCount`, which targets `'acquired'` specifically.
- This gives marketing-chyron framing: "what currently exists, including those that exited" — Utah's all-time-real ecosystem footprint, not just the active subset.

### `perCluster` rules

`perCluster` is included when scope has neither `city` nor `program_id`:

| Scope                          | `perCluster` |
| ------------------------------ | ------------ |
| Global (no scope)              | yes (all six clusters, unfiltered) |
| Sector only                    | yes (sector-filtered breakdown) |
| City only                      | omitted |
| Program only                   | omitted |
| Sector + city / sector + program | omitted |

The six curated cluster slugs are hardcoded in the routine
(`salt-lake-city`, `lehi`, `provo`, `park-city`, `ogden`, `st-george`).
Adding a cluster requires a routine update — accepted v1 trade-off; the
allowlist matches the directory plan exactly.

Cluster matching is case-insensitive substring match on `lower(trim(city))`:
"Salt Lake City", "South Salt Lake", "Salt Lake County" all bucket into
`salt-lake-city`. Cities outside the allowlist (e.g. "Murray", "Sandy")
are dropped from the breakdown — they're still counted in
`totalCompanies` and `citiesRepresented`.

## Errors

```json
{ "error": "invalid value \"saas\" for scope.sector" }
```

- `400` — `scope.sector` not in the closed enum.
- `500` — DB failure (logged with `headline_query_failed` or `cluster_query_failed`).

## Caching

**No caching.** Routines run as ephemeral subprocesses spawned per
request, so a process-local TTL cache would never share state between
invocations — it'd be dead code. If query volume justifies it later,
the right fix is to switch the routine to `executionMode: resident`
(WebSocket-based, persistent process) and add a real in-memory cache
keyed on serialized scope. For v1 the queries are small and the table
is small (~220 rows); two round-trips against `execute-query` is fine.

## Caveats

- **`citiesRepresented` overcounts.** The source `city` column has
  garbage values (`"Utah"`, `"UT 84043"`, `"dr. Park City"`) per the
  startup data model README. Simple distinct-lower-trim accepts a
  handful of spurious distincts. The right fix is upstream cleanup of
  the `city` column, not router-side dedupe.
- **Cluster allowlist is fixed in code.** Six cluster slugs hardcoded.
  If the directory plan grows to seven, this routine and any consumers
  that hardcode the six keys (frontend chyron, mini-map) need updates.
- **`scope.city` is exact-match.** Because the column is messy, exact
  match is the most predictable behavior. If you want a "loose" city
  match, pass each variant as a separate scope.

## Web component

```html
<list-startup-stats></list-startup-stats>
<list-startup-stats dir="/custom/path"></list-startup-stats>
```

Dual-mode: "Run as agent" sets `X-Agent-Id`; "Run as API" doesn't.
Both render the JSON response in a `<pre>` block.

## SQL approach

Two queries against `/webapp-core/database/execute-query`:

1. **Headline**: single `SELECT` with `FILTER (...)` conditional aggregates returning `total_companies`, `funding_raised_usd`, `acquisitions_count`, `cities_represented` in one row.
2. **Per-cluster** (only when emitted): single `GROUP BY lower(trim(city))` returning per-city counts and sums; the routine buckets into the six clusters in Go and zero-fills missing slugs.

When `scope.city` or `scope.program_id` is set, only query 1 runs.
