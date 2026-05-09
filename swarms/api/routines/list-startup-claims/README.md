# list-startup-claims

Admin-only listing of every claim (active and revoked) for a startup, joined
twice against `users` — once for the claim owner, once for the granting admin.
Used by the admin claim-dispute view.

## Auth

Requires an authenticated session and an active row in `admin_users`. The
canonical gate is the `/hackathon/admin/middleware/admin-required` middleware;
this routine re-checks for defense-in-depth.

## Input

```json
{ "startup_id": "alcomy" }
```

## Output

```json
[
  {
    "claim_id": "550e8400-e29b-41d4-a716-446655440000",
    "user_id":  "660e8400-e29b-41d4-a716-446655440001",
    "user_email": "founder@alcomy.com",
    "is_primary": true,
    "claimed_at": "2026-04-12T10:30:00Z",
    "revoked_at": null,
    "granted_by_user_email": null
  },
  {
    "claim_id": "550e8400-e29b-41d4-a716-446655440002",
    "user_id":  "660e8400-e29b-41d4-a716-446655440003",
    "user_email": "cofounder@alcomy.com",
    "is_primary": false,
    "claimed_at": "2026-04-15T14:00:00Z",
    "revoked_at": "2026-04-20T09:00:00Z",
    "granted_by_user_email": "founder@alcomy.com"
  }
]
```

Ordered by `claimed_at` ascending. `revoked_at` is `null` for active claims.
`granted_by_user_email` is `null` for self-claims (where the claimant's
email domain matched the startup's website domain directly).

## Errors

| Status | Condition |
|--------|-----------|
| 400 | Missing `startup_id` |
| 401 | No session cookie or invalid session |
| 403 | Authenticated user is not an active admin |
| 404 | Startup not found |
| 500 | App resolution / DB failures |

## Dependencies

- `/webapp-core/config/watcher`
- `/webapp-core/auth/validate-session`
- `/webapp-core/database/execute-query`

## Web Component

```html
<list-startup-claims></list-startup-claims>
```
