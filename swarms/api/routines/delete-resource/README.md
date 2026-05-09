# delete-resource

`POST /hackathon/api/delete-resource` — admin-only soft-delete of a resource.

Sets `deleted_at = now()`. The row stops surfacing in `list-resources` and `get-resource` for non-admin callers; admins can still see it with `?include=deleted`.

Admin gating is enforced upstream by `/hackathon/admin/middleware/admin-required`. This routine does not re-check.

## Input

```json
{ "id": "2543" }
```

`id` may also be provided via query string or path parameter as a convenience.

## Output

```json
{
  "deleted_resource_id": "2543",
  "deleted_at": "2026-05-08T20:14:00Z"
}
```

## Errors

| status | body | when |
|---|---|---|
| 400 | `{"error": "id is required"}` | id missing. |
| 404 | `{"error": "resource not found"}` | No row with that id. |
| 409 | `{"error": "resource is already soft-deleted", "id": "...", "deleted_at": "..."}` | Idempotency guard — the row was previously deleted. The original `deleted_at` is echoed back. |
| 500 | `{"error": "..."}` | Underlying execute-query failure. |

The 404 / 409 distinction comes from a single SQL round trip that joins the existing row against a conditional UPDATE — only one query is run, but the response can tell the caller which case applied.

## Tool definition

None. Admin-only pure-API.

## Web component

```html
<delete-resource></delete-resource>
```

Single-mode form: an id input and a "Delete" button (no confirmation modal — this is a developer / admin-tool surface, not an end-user UI).

## Dependencies

- `/webapp-core/database/execute-query`
- Data model: `/hackathon/resource`.
