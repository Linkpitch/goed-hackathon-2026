# revoke-startup-claim

Admin-only soft-revoke of a single startup-owner claim. Sets `revoked_at = now()`
on the target row. If the revoked claim was primary, finds the oldest other
active (non-revoked) claim on the same startup and promotes it to primary in
the same transaction; if none exists, the startup ends up unclaimed (allowed).

## Transactional guarantee

The revoke + promote pair runs in a single `execute-query` transaction so the
partial unique index `uq_startup_owner_claims_primary` (unique on `startup_id`
WHERE `is_primary = true AND revoked_at IS NULL`) never observes zero or two
primaries simultaneously.

## Auth

Requires an authenticated session and an active row in `admin_users`.

## Input

```json
{
  "claim_id": "550e8400-e29b-41d4-a716-446655440000",
  "reason": "Email domain ownership disputed; resolved with founder via call."
}
```

`reason` is optional and recorded in the routine audit log.

## Output

```json
{
  "revoked_claim_id": "550e8400-e29b-41d4-a716-446655440000",
  "new_primary_claim_id": "660e8400-e29b-41d4-a716-446655440002"
}
```

`new_primary_claim_id` is `null` when:
- the revoked claim was not primary, OR
- the revoked claim was primary but no other active claim exists for the startup.

## Errors

| Status | Condition |
|--------|-----------|
| 400 | Missing `claim_id` |
| 401 | No session cookie or invalid session |
| 403 | Authenticated user is not an active admin |
| 404 | Claim not found |
| 409 | Claim is already revoked (preflight or detected mid-transaction) |
| 500 | App resolution / DB failures |

## Dependencies

- `/webapp-core/config/watcher`
- `/webapp-core/auth/validate-session`
- `/webapp-core/database/execute-query`

## Web Component

```html
<revoke-startup-claim></revoke-startup-claim>
```
