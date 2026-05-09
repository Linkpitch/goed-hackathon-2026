# get-startup

Fetch a single startup by id or slug, with active owner-claim count and the calling user's claim status.

**Public** — auth is optional. When authenticated, `is_claimed_by_me` reflects whether the calling user has an active claim. Otherwise it is always `false`.

## Input

```json
{ "id": "altitude-ai" }
```

or

```json
{ "slug": "altitude-ai" }
```

### Fields

- `id` (string): Slug-form primary key. Mutually exclusive with `slug`.
- `slug` (string): URL-safe slug. Mutually exclusive with `id`.

Exactly one must be provided.

## Output

```json
{
  "startup": { "id": "altitude-ai", "slug": "altitude-ai", "name": "Altitude AI", "...": "..." },
  "claim_count": 1,
  "is_claimed_by_me": false
}
```

`startup` follows the full `/hackathon/startup` data model.

## Errors

```json
{ "error": "startup not found" }
```

- `provide exactly one of id or slug` (400) — both or neither supplied.
- `startup not found` (404).

## Web Component

```html
<get-startup></get-startup>
<get-startup dir="/x/alera/projects/hackathon"></get-startup>
```

## Dependencies

- `/webapp-core/database/execute-query`
- `/webapp-core/auth/validate-session` — used only when a session cookie is present.
