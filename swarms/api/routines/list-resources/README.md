# list-resources

`POST /hackathon/api/list-resources` — filterable, paginated list of state-curated resources. Backs the founder-facing Resources Navigator. Public (no auth required); admins can pass `include=deleted` to surface soft-deleted rows.

## Input

Inputs may be supplied via JSON body (preferred for multi-value fields) or query parameters. All inputs are optional; AND across, OR within multi-value fields.

```json
{
  "q": "women loan",
  "service_type": ["funding-loan", "mentorship"],
  "target_stage": ["seed"],
  "geographic_scope": "statewide",
  "is_free": true,
  "limit": 50,
  "offset": 0
}
```

### Fields

| field | type | notes |
|---|---|---|
| `q` | string | Free-text. ILIKE OR across `title`, `short_description`, `long_description`, `key_offerings`, `tags`. |
| `service_type` | string[] | Closed enum. Array overlap (`&&`). |
| `target_stage` | string[] | Closed enum. Array overlap. |
| `target_demographics` | string[] | Closed enum. Array overlap. |
| `industry_focus` | string[] | Closed enum. Array overlap. |
| `regions_served` | string[] | Closed enum. Array overlap. |
| `funding_type` | string[] | Closed enum. Array overlap. |
| `geographic_scope` | string | Closed enum. Single value. |
| `application_type` | string | Closed enum. Single value. |
| `is_free` | boolean | Exact match. Omit to include both. |
| `include` | string | Admin-only. `"deleted"` includes soft-deleted rows. |
| `limit` | int | Default 50, max 200. |
| `offset` | int | Default 0. |

Closed-enum vocabularies match the `/hackathon/resource` data model exactly. See `data-models/resource/model.yaml` for the canonical lists.

Query-param form accepts repeated keys (`?service_type=mentorship&service_type=training`) and comma-separated values (`?service_type=mentorship,training`).

## Output

```json
{
  "resources": [<Resource>...],
  "total": 248,
  "limit": 50,
  "offset": 0
}
```

`Resource` mirrors the `/hackathon/resource` data model exactly: snake_case keys, every field always present (empty arrays returned, not omitted; nullable fields like `lat`/`lng`/`source_added_by` may be `null`).

## Errors

| status | body | when |
|---|---|---|
| 400 | `{"error": "invalid <field> value: <value>"}` | An enum filter value isn't in the closed list. |
| 400 | `{"error": "limit must be <= 200"}` | Page size too large. |
| 400 | `{"error": "is_free must be true/false"}` | Bad boolean coercion from query string. |
| 403 | `{"error": "include=deleted requires admin authentication"}` | Non-admin tried to surface soft-deleted rows. |
| 500 | `{"error": "..."}` | Underlying execute-query failure. |

## Tool definition

Registered as `list_resources`. When called with `X-Agent-Id` set, the response is markdown rather than JSON — a leading paragraph with the total + applied filters, then a result table, then a hint pointing at `get_resource`.

## Web component

```html
<list-resources></list-resources>
```

Dual-mode form: "Run as agent" sends `X-Agent-Id` to exercise the markdown branch; "Run as API" sends a vanilla request to exercise the JSON branch.

## Dependencies

- `/webapp-core/database/execute-query` — the only persistence path.
- Data model: `/hackathon/resource`.
