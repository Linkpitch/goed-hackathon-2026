# list-my-startups

Every startup the calling user has an active claim on. Auth required.

## Input

No fields. The user is identified from the session cookie.

## Output

```json
{
  "items": [
    {
      "startup": { "id": "limit-break", "...": "..." },
      "is_primary": true,
      "claimed_at": "2026-05-08T10:30:00Z"
    }
  ]
}
```

Empty array when the user has no active claims:

```json
{ "items": [] }
```

`startup` follows the full `/hackathon/startup` data model.

`is_primary` reflects whether the user is the primary owner (vs a granted secondary owner).

Sorted by `claimed_at DESC` — most recently claimed first.

## Behavior

- Joins `startup_owner_claims` (active rows, `revoked_at IS NULL`, `user_id = <session>`) → `startups`.
- Returns one item per active claim. A user with claims on multiple startups gets multiple items.

## Errors

- `unauthorized` (401) — no/invalid session.

## Web Component

```html
<list-my-startups></list-my-startups>
```

## Dependencies

- `/webapp-core/database/execute-query`
- `/webapp-core/auth/validate-session`
