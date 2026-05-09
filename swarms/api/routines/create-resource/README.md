# create-resource

`POST /hackathon/api/create-resource` — admin-only authoring of a new resource entry.

Admin gating is enforced upstream by `/hackathon/admin/middleware/admin-required` (which runs after webapp-core's auth middleware). This routine does not re-check; it assumes the request reached it because the middleware accepted it.

## Input

A JSON object whose fields mirror every writable field on the `/hackathon/resource` data model. The only required fields are `title`, `primary_service`, and `geographic_scope` — id, slug, and verification_status are derived if not provided.

```json
{
  "title": "Utah Department of Workforce Services",
  "short_description": "Job placement, workforce training, microloans for working capital.",
  "primary_service": "gov-agency",
  "service_type": ["gov-agency", "talent", "training"],
  "geographic_scope": "statewide",
  "regions_served": ["statewide"],
  "is_free": true,
  "link": "https://jobs.utah.gov/",
  "application_type": "self-serve"
}
```

### Generated fields

| field | derivation |
|---|---|
| `id` | `NN_<8 hex>` if not supplied (matches the `net-new` provenance convention). |
| `slug` | kebab-case of `title`. Collision-suffixed with `-2`, `-3`, ... |
| `verification_status` | Defaults to `"imported"`. |
| `service_type` | `primary_service` is auto-prepended if absent (data model invariant). |

### Closed enums

`primary_service`, `service_type`, `target_stage`, `target_demographics`, `industry_focus`, `geographic_scope`, `regions_served`, `application_type`, `funding_type`, `verification_status`, `source_added_by` — see `data-models/resource/model.yaml`.

## Output

```json
{ "resource": <Resource> }
```

Status code `201`. `Resource` is identical to the shape returned by list/get/update.

## Errors

| status | body | when |
|---|---|---|
| 400 | `{"error": "title is required"}` (or `primary_service`, `geographic_scope`) | Missing required field. |
| 400 | `{"error": "invalid <field> value: <value>", "field": "...", "value": "..."}` | Enum validation failure. The offending field name is echoed in the response. |
| 400 | `{"error": "request body is required"}` | Empty body. |
| 409 | `{"error": "slug or id collision: ..."}` | Slug uniqueness retry exhausted, or caller-supplied id collided. |
| 500 | `{"error": "..."}` | Underlying execute-query failure. |

## Tool definition

None. This is a pure-API admin routine; agents should not author resources directly.

## Web component

```html
<create-resource></create-resource>
```

Single-mode JSON-payload form for development/testing. Renders a textarea, prefilled with a minimal valid example.

## Dependencies

- `/webapp-core/database/execute-query`
- Data model: `/hackathon/resource`.
