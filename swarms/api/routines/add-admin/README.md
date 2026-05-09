# add-admin

Admin-only. Promotes an existing webapp-core user to admin, or reactivates a
previously-deactivated admin row for that user.

Auth is enforced by `/hackathon/admin/middleware/admin-required`. The
middleware sets `ctx.Metadata["adminUserId"]` to the calling admin's
webapp-core `user_id`, which this routine writes into the audit field
`admin_users.added_by_user_id`.

## Input

```json
{ "email": "alice@goeo.utah.gov" }
```

### Fields

- `email` (required) — email of the user to promote. Lookup against the
  webapp-core `users` table is case-insensitive (`lower(email) = lower($1)`).

## Behavior

The routine looks up the user by email and then branches on the state of any
existing `admin_users` row for that user (`user_id` has a UNIQUE constraint,
so at most one row exists per user):

| State | Result |
|-------|--------|
| No `users` row matches the email | **404** `{"error":"user not found", "message":"User with that email must log in via magic-link first."}` |
| Active `admin_users` row exists | **409** `{"error":"already an admin"}` |
| Deactivated `admin_users` row exists | Reactivate: `is_active=true`, `deactivated_at=NULL`, `added_by_user_id=<caller>`, `email=<canonical email from users>`. **200**. |
| No `admin_users` row exists | INSERT a fresh row with `added_by_user_id=<caller>`. **200**. |

### Why no placeholder users

We deliberately ship the simpler behavior: an email that has never logged in
gets rejected with 404. Creating placeholder `users` rows would split the
"who can be promoted" from "who has authenticated", and would need its own
reconciliation flow when the placeholder eventually logs in. For the
hackathon scope, "ask them to log in first" is the right tradeoff.

### Reactivation and the partial unique index

`admin_users` has a partial unique index on `lower(email) WHERE is_active = true`.
When an admin is deactivated (see `deactivate-admin`), `is_active` flips to
`false`, which removes that row from the index. Reactivation flips it back —
so re-adding a deactivated admin works, and the index correctly enforces
"at most one active admin per email" the whole time.

## Output

```json
{
  "admin": {
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "alice@goeo.utah.gov",
    "created_at": "2024-11-01T15:04:05Z"
  }
}
```

`created_at` is the original creation time of the row — it is **not**
updated on reactivation.

## Errors

| Status | Body | When |
|--------|------|------|
| 400 | `{"error":"email is required"}` | empty/missing email |
| 400 | `{"error":"email must be a valid email address"}` | email lacks `@` |
| 401 | `{"error":"admin context missing"}` | middleware didn't populate `adminUserId` (defensive) |
| 401 / 403 | _(from middleware)_ | not authenticated / not an active admin |
| 404 | `{"error":"user not found", "message":"..."}` | no matching `users` row |
| 409 | `{"error":"already an admin"}` | active `admin_users` row already exists |
| 500 | `{"error":"Database error: ..."}` | execute-query / database error |

## Web Component

```html
<add-admin></add-admin>
```

Single-mode (Run as API). Enter an email, click Run, see the JSON response.
You must already be an authenticated admin in the calling session.
