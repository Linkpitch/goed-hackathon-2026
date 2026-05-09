# list-admins

Admin-only. Lists all currently active admin users.

Auth is enforced by `/hackathon/admin/middleware/admin-required` — the routine
itself does not re-check auth. The middleware sets
`ctx.Metadata["adminUserId"]` upstream; this routine doesn't need to read it.

## Input

No inputs. Send an empty body or omit the body entirely:

```json
{}
```

## Output

```json
{
  "admins": [
    {
      "user_id": "550e8400-e29b-41d4-a716-446655440000",
      "email": "alice@goeo.utah.gov",
      "added_by_email": null,
      "created_at": "2024-11-01T15:04:05Z"
    },
    {
      "user_id": "550e8400-e29b-41d4-a716-446655440001",
      "email": "bob@goeo.utah.gov",
      "added_by_email": "alice@goeo.utah.gov",
      "created_at": "2024-11-02T15:04:05Z"
    }
  ]
}
```

### Fields

- `user_id` — webapp-core `users.id` UUID for this admin.
- `email` — admin's email (mirrored from `users.email` at promotion time).
- `added_by_email` — the email of the admin who promoted this admin.
  `null` for the bootstrap admin, where `added_by_user_id` is `NULL`.
- `created_at` — ISO-8601 UTC timestamp when the admin row was created.

The list is filtered to `is_active = true` and ordered by `created_at ASC`,
so the bootstrap admin (the oldest active row) appears first.

## Errors

```json
{ "error": "Failed to list admins: <details>" }
```

| Status | When |
|--------|------|
| 401 | (from middleware) caller is not authenticated |
| 403 | (from middleware) authenticated but not an active admin |
| 500 | execute-query / database error |

## Web Component

```html
<list-admins></list-admins>
```

The dev component fires the API call against this routine and renders the
JSON response. It does not authenticate — for live testing, browse to it
through an admin-authenticated session.
