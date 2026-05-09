# deactivate-admin

Admin-only. Soft-deactivates an admin row by flipping `is_active = false` and
stamping `deactivated_at = now()`.

Auth is enforced by `/hackathon/admin/middleware/admin-required`. The caller's
admin user_id is read from `ctx.Metadata["adminUserId"]` for audit logging.

## Input

```json
{ "user_id": "550e8400-e29b-41d4-a716-446655440000" }
```

### Fields

- `user_id` (required) — webapp-core `users.id` UUID of the admin to deactivate
  (matches `admin_users.user_id`).

## Behavior

1. Confirm there is an **active** `admin_users` row for the supplied
   `user_id`. If not, return **404** — distinguishing "wrong id" from
   "last admin".
2. Count active admins. If the count is `<= 1`, refuse with **409**
   `{"error": "cannot deactivate the last active admin"}`.
3. UPDATE the row: `is_active = false`, `deactivated_at = now()`. The
   `WHERE` clause re-asserts `is_active = true` to keep the operation
   safe under concurrent deactivation.

The system requires at least one active admin at all times so that admin
operations remain available. Bootstrapping a brand-new admin while the system
has zero active admins is out of scope here — that happens via direct SQL or
a separate seeder.

### Partial unique index hygiene

`admin_users` has a partial unique index on `lower(email) WHERE is_active = true`.
Setting `is_active = false` removes the row from the index, freeing that
email slot. `add-admin` can later re-add the same email (or reactivate the
existing row) without colliding.

## Output

```json
{ "deactivated_user_id": "550e8400-e29b-41d4-a716-446655440000" }
```

The returned `deactivated_user_id` is the same value supplied in the input,
echoed from the database `RETURNING` clause as confirmation that exactly one
row was updated.

## Errors

| Status | Body | When |
|--------|------|------|
| 400 | `{"error":"user_id is required"}` | empty/missing user_id |
| 401 | `{"error":"admin context missing"}` | middleware didn't populate `adminUserId` (defensive) |
| 401 / 403 | _(from middleware)_ | not authenticated / not an active admin |
| 404 | `{"error":"no active admin found for that user_id"}` | no matching active row |
| 409 | `{"error":"cannot deactivate the last active admin"}` | only one active admin remains |
| 500 | `{"error":"Database error: ..."}` | execute-query / database error |

## Web Component

```html
<deactivate-admin></deactivate-admin>
```

Single-mode (Run as API). Paste a user_id, click Run. You must already be an
authenticated admin in the calling session.
