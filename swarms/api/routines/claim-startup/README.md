# claim-startup

Founder claims edit ownership of an existing startup via email-domain match. Auth required.

## Input

```json
{ "id": "altitude-ai" }
```

or

```json
{ "slug": "altitude-ai" }
```

### Fields

- `id` (string): Slug-form primary key. Mutually exclusive with `slug`.
- `slug` (string): URL-safe slug. Mutually exclusive with `id`.

At least one is required.

## Behavior

- 401 if no/invalid session.
- 404 if the startup doesn't exist.
- Computes `user_domain = lower(part-after-@)` of session email.
- Computes `website_domain` from the startup's `website`: lowercase host, port stripped, leading `www.` stripped.
- **Idempotent path**: if the calling user already has an active (non-revoked) claim on this startup, returns `{ claim_status: "primary"|"granted", claim_id }` with status 200.
- **Domain mismatch**: if `user_domain != website_domain`, returns 403 with `{ error: "domain mismatch", user_domain, website_domain, claim_status: "domain_mismatch" }`.
- **Match, no primary**: inserts a `startup_owner_claims` row with `is_primary = true`, returns `{ claim_status: "primary", claim_id }` with status 201.
- **Match, primary held by another**: returns 409 with `{ claim_status: "pending", primary_user_email_redacted: "j***@<domain>" }`. (Future: notify the primary to grant rights.)
- Race-safe against the partial unique indexes `uq_startup_owner_claims_primary` and `uq_startup_owner_claims_active` — a constraint violation surfaces as a `pending` 409.

## Output

Successful primary claim:

```json
{
  "claim_status": "primary",
  "claim_id": "550e8400-e29b-41d4-a716-446655440000"
}
```

Domain mismatch:

```json
{
  "claim_status": "domain_mismatch",
  "error": "domain mismatch",
  "user_domain": "limitbreak.com",
  "website_domain": "altitude-ai.com"
}
```

Pending (another primary):

```json
{
  "claim_status": "pending",
  "error": "another user is the primary owner",
  "primary_user_email_redacted": "j***@altitude-ai.com"
}
```

## Errors

- `unauthorized` (401)
- `id or slug is required` (400)
- `startup not found` (404)
- `domain mismatch` (403)
- `another user is the primary owner` / `another user just claimed primary` (409)

## Web Component

```html
<claim-startup></claim-startup>
```

## Dependencies

- `/webapp-core/database/execute-query`
- `/webapp-core/auth/validate-session`
