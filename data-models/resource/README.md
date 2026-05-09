# Resource Data Model

The `resource` model is the DB shape behind the Resources Navigator. Every row
is a single state-curated resource for founders — funding programs, mentorship
orgs, accelerators, coworking spaces, trade associations, government agencies,
and more.

## Data origin

The data flows through three stages:

1. **Source sheet → JSON.** A state-provided spreadsheet was processed into
   `context/resources.json` (248 entries). Fields were enriched, service types
   were reclassified, and raw pipe-delimited strings were preserved in
   `*_original` columns for audit.

2. **JSON → Postgres (one-shot import).** A one-time import task reads
   `resources.json` and hydrates the `resources` table. The model is designed
   so this import requires minimal translation — field names match the JSON
   keys exactly. The two exceptions that need transform logic are noted below.

3. **Ongoing writes.** The `create-resource`, `update-resource`, and
   `delete-resource` routines maintain the table after the initial import.

## Closed-enum philosophy

Every field the UI filters on is a closed enum. No free-text in filter-facing
columns. This is enforced at the application layer (not as Postgres enum types
for array fields, which would make vocabulary expansion painful). The closed
vocabularies are documented in `model.yaml` under each field's `enum` list and
in `context/resources-schema.md`.

The single-valued fields (`primary_service`, `geographic_scope`,
`application_type`, `verification_status`, `source_added_by`) are stored as
Postgres enum types. The multi-valued array fields (`service_type`,
`target_stage`, `target_demographics`, `industry_focus`, `regions_served`,
`funding_type`, `goals_served`) are stored as `text[]` — keeping vocabulary
expansion cheap. `key_offerings` is stored as `jsonb` (structured objects, not
a flat string array).

## Import transform notes

Three fields require transform logic in the import script before insertion:

### `funding_type`

The source JSON has `funding_type` as a **pipe-delimited string or empty
string** (e.g. `"equity|convertible"`, `"grant"`, `""`). The model stores it
as `text[]`. The import must:

```js
// coerce funding_type from wire format to array
row.funding_type = (row.funding_type || "")
  .split("|")
  .map(s => s.trim())
  .filter(Boolean);
```

The `resources-schema.md` includes a jq one-liner for a bulk rewrite of the
JSON file itself if preferred.

### `is_free`

The source JSON has `is_free` as `true`, `false`, or `""`. The model stores it
as `boolean` nullable. The import must coerce `""` → `NULL`.

### `key_offerings`

Each item in the source JSON is an object with `text` (string) and `when`
(object or null). The `when` value maps directly to jsonb — no transform
needed beyond coercing JSON null to SQL NULL:

```js
// when: null in source → SQL NULL in the jsonb column
row.key_offerings = (row.key_offerings || []).map(item => ({
  text: item.text,
  when: item.when ?? null,
}));
```

### Other coercions

- `lat` / `lng`: `""` → `NULL`
- `phone`: `null` or `""` → `NULL`
- `source_added_by`: `""` → `NULL`
- `notable_alumni`: absent key → `NULL` (not empty array)
- `programs_attended`: absent key → `NULL`
- `goals_served`: always present in source; `[]` is a valid value and stored as-is

## `verification_status`

Two parallel states — there is no pipeline or progression between them:

- **`verified`** — confirmed against the resource's own site by a human or
  agent. The majority of `resources.json` entries carry this status after the
  enrichment pass.
- **`inferred`** — rule-based classification without direct confirmation; the
  agent could not reach the site, the site was JS-rendered and unscrapable, or
  the description relied on secondary sources.

The `verification_notes` column records the specifics (date, URL, what was
confirmed or why it was inferred).

## Soft delete

`deleted_at` is a nullable `timestamptz` defaulting to `NULL`. Active records
have `deleted_at IS NULL`. The `delete-resource` routine sets it to `now()`;
it never hard-deletes rows.

`list-resources` and `get-resource` filter to `deleted_at IS NULL` by default.
An admin-only `?include=deleted` flag surfaces soft-deleted rows. There is a
plain index on `deleted_at` so the default filter stays cheap.

## Indexes

Beyond the primary key and unique slug:

| Index | Type | Purpose |
|---|---|---|
| `idx_resources_deleted_at` | btree | Cheap soft-delete filter |
| `idx_resources_service_type` | GIN | Array containment filter |
| `idx_resources_target_stage` | GIN | Array containment filter |
| `idx_resources_target_demographics` | GIN | Array containment filter |
| `idx_resources_industry_focus` | GIN | Array containment filter |
| `idx_resources_regions_served` | GIN | Geographic array filter |
| `idx_resources_tags` | GIN | Tag search |
| `idx_resources_geographic_scope` | btree | Single-value scope filter |
| `idx_resources_verification_status` | btree | Admin data-quality queries |
| `idx_resources_goals_served` | GIN | Goals-served filter (primary Resources Navigator facet) |
| `idx_resources_key_offerings` | GIN | jsonb containment queries on `key_offerings.when` predicates |

## Known data issues

See `context/data-issues.md` for the full list. Key items affecting this table:

- **Eight broken-link resources** — `link` is empty or unreachable for IDs
  2651, 2682, 2562, 2584, 2587, 2620, 2642, 2718. The `link` column stores
  whatever the source has; the UI should suppress the "Visit website" button
  when `link` is empty.

- **Duplicate entries** — Several pairs are flagged as near-duplicates
  (e.g. 2668/2694, 2695/2733, 2657/2909). The import loads all rows as-is;
  deduplication is a separate curation task.

- **`source_added_by` empty strings** — ~12 entries have `""` for this field.
  These are stored as `NULL` in the DB.

- **`funding_type` pipe-delimited** — See import transform notes above.
