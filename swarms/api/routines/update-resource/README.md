# update-resource

`POST /hackathon/api/update-resource` — admin-only patch of a resource by id.

Admin gating is enforced upstream by `/hackathon/admin/middleware/admin-required` (which runs after webapp-core's auth middleware). This routine does not re-check.

## Input

A JSON object containing `id` plus any subset of writable fields. Fields not present in the payload are not touched. `updated_at` is bumped automatically on every successful patch.

```json
{
  "id": "2543",
  "verification_status": "verified",
  "verification_notes": "Confirmed eligibility on /apply page",
  "tags": ["women-owned", "first-time-founder"]
}
```

### Special behaviour

- **Array fields** are replaced wholesale, not merged. Pass the new full list.
- **Nullable enum fields** (`application_type`, `source_added_by`) accept JSON `null` to clear the value.
- **JSONB fields** (`notable_alumni`, `programs_attended`) accept any JSON value and are passed through with a `::jsonb` cast.

### Closed enums

Same vocabularies as create-resource. Any enum value in the payload is validated before the UPDATE runs.

## Output

```json
{ "resource": <Resource> }
```

`Resource` is identical to the shape returned by list/get/create.

## Errors

| status | body | when |
|---|---|---|
| 400 | `{"error": "id is required"}` | id missing. |
| 400 | `{"error": "no updatable fields provided"}` | Body contained only `id`. |
| 400 | `{"error": "invalid <field> value: <value>", "field": "...", "value": "..."}` | Enum validation failure. |
| 400 | `{"error": "invalid <col>: ..."}` | A field couldn't be coerced (e.g. `lat` not a number). |
| 404 | `{"error": "resource not found"}` | No row with that id. |
| 409 | `{"error": "slug collision: ..."}` | Caller supplied a `slug` that collides with another row. |
| 500 | `{"error": "..."}` | Underlying execute-query failure. |

## Tool definition

None. This is a pure-API admin routine.

## Web component

```html
<update-resource></update-resource>
```

Single-mode form: a free-text JSON payload editor and a submit button.

## Dependencies

- `/webapp-core/database/execute-query`
- Data model: `/hackathon/resource`.
