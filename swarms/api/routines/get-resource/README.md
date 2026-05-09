# get-resource

`POST /hackathon/api/get-resource` — fetch a single resource by id or slug. Public (no auth); admins can pass `include=deleted` to surface a soft-deleted row.

## Input

```json
{ "id": "2543" }
```

or

```json
{ "slug": "utah-dws" }
```

### Fields

| field | type | notes |
|---|---|---|
| `id` | string | Provide either id or slug, not both. |
| `slug` | string | URL-safe slug. |
| `include` | string | Admin-only. `"deleted"` returns the row even if soft-deleted. |

Both `id` and `slug` may also be passed via query string or path params.

## Output

```json
{ "resource": <Resource> }
```

`Resource` mirrors the `/hackathon/resource` data model — same shape returned by `list-resources`, `create-resource`, and `update-resource`.

## Errors

| status | body | when |
|---|---|---|
| 400 | `{"error": "either id or slug is required"}` | Neither provided. |
| 400 | `{"error": "provide either id or slug, not both"}` | Both provided. |
| 403 | `{"error": "include=deleted requires admin authentication"}` | Non-admin asked for a soft-deleted row. |
| 404 | `{"error": "resource not found"}` | No row matches (or matches but is soft-deleted and caller isn't admin). |
| 500 | `{"error": "..."}` | Underlying execute-query failure. |

## Tool definition

Registered as `get_resource`. When called with `X-Agent-Id` set, returns a markdown summary of the resource; otherwise returns the JSON shape above.

## Web component

```html
<get-resource></get-resource>
```

Dual-mode form for testing the markdown vs JSON branches.

## Dependencies

- `/webapp-core/database/execute-query`
- Data model: `/hackathon/resource`.
