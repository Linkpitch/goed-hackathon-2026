# upload-startup-asset

Founder-owner upload of a logo or photo-gallery image to the `hackathon-assets`
S3 bucket. Validates content type and size, generates a ULID-keyed object key,
writes via webapp-core's object-storage routine, and updates the relevant
startup field.

## Auth

Requires:

1. A valid session cookie (validated via `/webapp-core/auth/validate-session`).
2. An active, non-revoked claim on the startup in `startup_owner_claims` for
   the authenticated user — same active-claim check as `update-startup`.

## Input

```json
{
  "startup_id": "alcomy",
  "asset_type": "logo",
  "filename": "logo.png",
  "content_type": "image/png",
  "data": "<base64-encoded image bytes>"
}
```

### Fields

- `startup_id` (string, required) — slug ID of the startup.
- `asset_type` (enum, required) — `logo` or `photo`.
- `content_type` (enum, required) — `image/png`, `image/jpeg`, or `image/webp`.
- `data` (string, required) — base64-encoded image bytes (decoded payload <= 5 MB).
- `filename` (string, optional) — audit only; the storage key is server-generated.

## Output

```json
{
  "asset_url": "/_storage/hackathon-assets/startups/alcomy/logos/01HABCDXYZ.....png",
  "asset_type": "logo"
}
```

## Behavior

- Object key: `startups/{startup_id}/{logos|photos}/{ulid}.{ext}` where `ext`
  is `png`, `jpg`, or `webp` derived from `content_type`.
- For `asset_type=logo`: sets `startups.logo_url = asset_url`.
- For `asset_type=photo`: appends `asset_url` to `startups.photo_gallery`.
- `startups.updated_at` is set to `now()` on every successful upload.

## Errors

| Status | Condition |
|--------|-----------|
| 400 | Missing/invalid input, disallowed `content_type`, malformed base64 |
| 401 | No session cookie or invalid session |
| 403 | Authenticated user has no active claim on the startup |
| 404 | Startup not found |
| 413 | Decoded payload > 5 MB |
| 500 | App resolution / DB / serialization failures |
| 502 | Object-storage write failed |

## Dependencies

- `/webapp-core/config/watcher` — resolve app config
- `/webapp-core/auth/validate-session` — validate session cookie
- `/webapp-core/database/execute-query` — startup + claim lookup, startup update
- `/webapp-core/storage/object-storage` — write to `hackathon-assets`

## Web Component

```html
<upload-startup-asset></upload-startup-asset>
<upload-startup-asset dir="/custom/path"></upload-startup-asset>
```
