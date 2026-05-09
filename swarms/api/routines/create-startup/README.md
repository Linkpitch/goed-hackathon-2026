# create-startup

Founder self-service startup creation. Auth required. Inserts the startup row and an atomic primary owner claim when the email domain matches the website domain.

## Input

```json
{
  "name": "Limit Break",
  "website": "https://www.limitbreak.com",
  "description": "We do things",
  "sector": "b2b-software",
  "stage": "seed",
  "employees": "11-50",
  "is_hiring": true,
  "tags": ["ai", "platform"]
}
```

### Fields

- `name` (required): Display name. Used to generate `id` and `slug` (kebab-case, collision-suffixed `-2`, `-3`, ...).
- `website` (required): Full URL. Normalized to a host (lowercase, port-stripped, leading `www.` stripped) for domain comparison.
- `description`, `linkedin_url`, `address`, `street`, `city`, `state` — strings.
- `lat`, `lng` — numbers.
- `lat_lng_precision` — `city-jittered` | `state-fallback`.
- `sector` — closed enum (defaults to `b2b-software` when omitted, per `sector NOT NULL` schema constraint).
- `stage`, `employees` — closed enums.
- `founded_year` — integer, `1900..2030`.
- `is_hiring` — boolean.
- `job_postings_url`, `logo_url` — URLs.
- `tags` — string array.

## Behavior

- Auth required. 401 if no/invalid session.
- Generates a unique slug from `name`. On `name = "Limit Break"`, base slug is `limit-break`; collisions suffix `-2`, `-3`, etc.
- INSERT into `startups` runs with `verification_status = 'imported'` and `source = 'self-service'`. `company_status` falls back to the schema DEFAULT (`'active'`); funding-panel, lifecycle, and enrichment-pipeline fields are not founder-settable on creation.
- Computes `email_domain = lower(part-after-@)` of session user's email.
- Computes `website_domain` from the supplied website URL: lowercase host, port stripped, leading `www.` stripped.
- If domains match AND no active primary claim exists, inserts a `startup_owner_claims` row with `is_primary = true` in the **same DB transaction**. `claim_status: "primary"`.
- If domains differ, the startup is still created. `claim_status: "domain_mismatch"`.

## Output

```json
{
  "startup": { "id": "limit-break", "...": "..." },
  "claim_status": "primary",
  "claim_id": "550e8400-e29b-41d4-a716-446655440000"
}
```

`claim_status` is one of `"primary"` (claim inserted), `"domain_mismatch"` (no claim), or `"none"` (reserved for future paths). `claim_id` is null unless a claim was inserted.

## Errors

- `unauthorized` (401) — no/invalid session.
- `name is required` / `website is required` (400).
- `invalid value "<v>" for <field>` (400) — sector/stage/employees/lat_lng_precision.
- `founded_year must be between 1900 and 2030` (400).
- `slug collision` (409) — couldn't allocate a unique slug after retries.

## Web Component

```html
<create-startup></create-startup>
```

The session cookie is sent via `credentials: 'same-origin'` so the dev component works when the user is authenticated against `hackathon.localhost`.

## Dependencies

- `/webapp-core/database/execute-query`
- `/webapp-core/auth/validate-session`
