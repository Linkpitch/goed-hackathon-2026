# promote-claim-to-primary

Admin-only transfer of the primary role from one active claim to another for
the same startup. Used to resolve ownership disputes from the admin claims
page. The previous primary stays active (granted, not revoked) but loses
`is_primary = true`.

## Transactional guarantee

The demote + promote pair runs in a single `execute-query` transaction so the
partial unique index `uq_startup_owner_claims_primary` never observes two
primaries simultaneously. The demote happens first; the promote second.

Each `UPDATE` re-asserts its preconditions (`is_primary = true/false AND
revoked_at IS NULL`) in the `WHERE` clause, so concurrent writers cause a
409 ("changed concurrently; please retry") rather than a silent indexed
violation.

## Auth

Requires an authenticated session and an active row in `admin_users`.

## Input

```json
{
  "claim_id": "550e8400-e29b-41d4-a716-446655440002",
  "reason": "Co-founder swap — primary moving from outgoing to incoming founder."
}
```

`reason` is optional and recorded in the routine audit log.

## Output

```json
{
  "startup_id": "alcomy",
  "new_primary_claim_id": "550e8400-e29b-41d4-a716-446655440002",
  "demoted_claim_id":     "550e8400-e29b-41d4-a716-446655440000"
}
```

`demoted_claim_id` is `null` if no prior primary existed for the startup.

## Errors

| Status | Condition |
|--------|-----------|
| 400 | Missing `claim_id` |
| 401 | No session cookie or invalid session |
| 403 | Authenticated user is not an active admin |
| 404 | Claim not found |
| 409 | Claim is already primary, claim is revoked, or a concurrent write changed the rows mid-transaction |
| 500 | App resolution / DB failures |

## Dependencies

- `/webapp-core/config/watcher`
- `/webapp-core/auth/validate-session`
- `/webapp-core/database/execute-query`

## Web Component

```html
<promote-claim-to-primary></promote-claim-to-primary>
```
