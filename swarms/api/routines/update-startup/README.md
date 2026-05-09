# update-startup

Owner-only edit of a startup. Auth + active claim required. Bumps `verification_status` from `imported`/`scraped` to `verified` on any successful patch.

## Input

```json
{
  "id": "limit-break",
  "description": "We do many things now",
  "is_hiring": true,
  "tags": ["ai", "platform", "b2b"]
}
```

### Fields

- `id` (required): The startup's id.
- Any subset of writable fields. The whitelist (matching the `startups` table columns):

  Identity & description: `name`, `description`
  Web: `website`, `linkedin_url`
  Address: `address`, `street`, `city`, `state`, `lat`, `lng`, `lat_lng_precision`
  Classification: `stage`, `employees`, `sector`
  Profile: `founded_year`, `is_hiring`, `job_postings_url`, `logo_url`, `photo_gallery`, `tags`
  Enrichment: `employees_count`, `open_positions_count`
  Funding: `funding_total_usd`, `funding_last_round_series`, `funding_last_round_year`

  Closed-enum fields (`stage`, `employees`, `sector`, `lat_lng_precision`, `funding_last_round_series`) are validated against their enums in the routine — invalid values produce a 400 with a clear message rather than a 500 from Postgres. Numeric fields are bounds-checked (`founded_year` and `funding_last_round_year` 1900..2030; `employees_count` ≥ 1; `open_positions_count` and `funding_total_usd` ≥ 0).

  Passing a field with `null` writes SQL NULL (subject to schema NOT NULL constraints — `sector`, `name`, `id`, `slug`, `company_status` cannot be cleared).

### Not owner-editable

The following fields are intentionally excluded from the whitelist:

- `id`, `slug`, `created_at`, `updated_at` — managed by the system.
- `verification_status`, `source` — provenance ladder, system-managed.
- `programs_attended` — denormalised cross-link to resources, not owner-edit territory.
- `company_status`, `status_note` — lifecycle/curation. A founder should not be able to self-mark their company as `acquired` or `shutdown` via the public update endpoint. These move together and are managed by admin paths.

Sending any of these fields in the patch returns 400 `field "<key>" is not editable`.

## Behavior

- 401 if no/invalid session.
- 403 if the calling user has no active (non-revoked) claim on the startup.
- 404 if the startup doesn't exist.
- 400 on invalid enum value, unknown/non-writable field, type mismatch, or empty patch.
- Bumps `verification_status` from `imported` or `scraped` → `verified` on any successful patch. Already-`verified` rows stay `verified`.
- Sets `updated_at = now()`.

## Output

```json
{ "startup": { "id": "limit-break", "...": "..." } }
```

The returned `startup` object reflects the post-update row, including the new fields `open_positions_count`, `funding_last_round_year`, `company_status`, and `status_note` (the latter two read-only via this endpoint).

## Errors

- `unauthorized` (401)
- `forbidden: no active owner claim on this startup` (403)
- `startup not found` (404)
- `id is required` (400)
- `no editable fields supplied` (400)
- `field "<key>" is not editable` (400)
- `invalid value "<v>" for <field>` (400)
- `<field> must be between 1900 and 2030` / `<field> must be >= 0` / `<field> must be >= 1` (400)

## Web Component

```html
<update-startup></update-startup>
```

The dev component is a freeform JSON textarea — no per-field UI to maintain.

## Dependencies

- `/webapp-core/database/execute-query`
- `/webapp-core/auth/validate-session`
