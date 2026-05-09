# admin-detect

Soft-detects whether the authenticated user is an active GOEO admin and
injects `isAdmin` / `adminUserId` into `ctx.Metadata`. **Never rejects.**
Non-admins, anonymous callers, and DB errors all pass through cleanly with
no metadata change.

For `/hackathon/api/*` routes that are public by default but offer admin-only
extras when an admin is calling.

## When to use this vs `admin-required`

| | `admin-required` | `admin-detect` |
|---|---|---|
| Contract | Gate — non-admins get 403 | Soft signal — non-admins pass through |
| Rejects? | Yes (403 / 500) | Never |
| `runOnInternal` | false | false |
| `overridable` | false | true |
| Use on | `/hackathon/admin/*` pages, admin-only `/hackathon/api/*` routines | Public-with-extras `/hackathon/api/*` routines (e.g. `get-resource`, `list-resources` with `include=deleted`) |

Use `admin-required` when an entire route requires admin access. Use
`admin-detect` when the route is public but branches on admin status — e.g.
`get-resource` accepts `?include=deleted` only when `ctx.Metadata.isAdmin` is
true, but the route itself stays callable by anyone.

## Purpose

Webapp-core's `auth` middleware populates `userId`, `userEmail`, and `appName`
in metadata, but it knows nothing about the hackathon-specific `admin_users`
table. Public-with-extras routes still need to know "is this caller an admin?"
without taking on the responsibility of querying the admin table themselves.

`admin-detect` is that bridge: run it after auth on a public route, and the
routine sees `ctx.Metadata["isAdmin"] = true` exactly when the authenticated
user has an active row in `admin_users`. Otherwise the key is absent and the
routine's zero-value branch handles non-admin behavior.

## Configuration

Auto-registered via `middleware.yaml`. Declared with **empty `routes:`** — it
does not apply on its own. Consuming routines wire it explicitly:

```yaml
# routine.yaml — public-with-extras routine
middleware:
  routines:
    - routine: /hackathon/admin/middleware/admin-detect
```

```yaml
# middleware.yaml
runOnInternal: false
overridable: true
tags: [authz, admin-detect]
swarm:
  dependencies:
    - /webapp-core/database/execute-query
```

`overridable: true` — child routines may opt out (this is metadata enrichment,
not a gate). `runOnInternal: false` — internal subrequests skip the lookup.

The tag is **`admin-detect`**, not `admin`, intentionally. `admin-required`
carries `tags: [authz, admin]`. Keeping the two on distinct tags means a
swarm doing `exclude: [{tag: admin}]` to suppress `admin-required` won't
also wipe `admin-detect`, which has different override semantics.

## Behavior

### Sysadmin auto-provisioning

A webapp-core **sysadmin** (a row in `system_admins`, populated from
`webapp.yaml` `systemAdminEmails`) is treated as a hackathon admin **by
default**, without anyone having to run `add-admin` for them. On the cold
paths of the regular admin lookup (no row, or row with `is_active = false`),
the middleware probes `system_admins`. If the caller is a sysadmin, an
`admin_users` row is upserted (created if absent, reactivated if deactivated)
and the request proceeds with `isAdmin = true`. After that first hit,
subsequent requests find the active row through the regular `admin_users`
lookup and never reach the sysadmin probe.

The upsert sets `added_by_user_id` to the sysadmin's own user_id
(self-promotion). Sysadmin status **trumps app-level deactivation**: a
deactivated `admin_users` row owned by a sysadmin is auto-reactivated.
This means `deactivate-admin` is silently undone on the next request from a
sysadmin user. That is intentional.

The sysadmin probe is only triggered on the cold paths. The hot path (active
admin row already exists) is unchanged — one query, no extra work.

### Always allows (status 200)

| Condition | Metadata set | Log |
|---|---|---|
| Internal subrequest (`ctx.IsInternal`) | none | `admin_detect_skip_internal` (debug) |
| `ctx.Metadata` is nil | none | `admin_detect_no_metadata` (debug) |
| `userId` missing or empty | none | `admin_detect_no_user_id` (debug) |
| No row in `admin_users` and not a sysadmin | none | `admin_detect_not_admin` (debug) |
| Row exists, `is_active = false`, not a sysadmin | none | `admin_detect_deactivated` (info) |
| `execute-query` transport error on the admin lookup | none | `admin_detect_query_error` (error) |
| `execute-query` returned a DB error on the admin lookup | none | `admin_detect_query_db_error` (error) |
| `execute-query` error during sysadmin probe or upsert | none | `admin_detect_sysadmin_*` (error) |
| Sysadmin email could not be resolved | none | `admin_detect_sysadmin_email_missing` (error) |
| Row exists, `is_active = true` | `{ isAdmin: true, adminUserId }` | `admin_detect_detected` (info) |
| Sysadmin auto-provisioned (insert) | `{ isAdmin: true, adminUserId }` | `admin_detect_sysadmin_provisioned` (info) |
| Sysadmin auto-reactivated | `{ isAdmin: true, adminUserId }` | `admin_detect_sysadmin_reactivated` (info) |
| Sysadmin upsert no-op (row already active) | `{ isAdmin: true, adminUserId }` | `admin_detect_sysadmin_already_active` (info) |

### Rejects with 500 (one path only)

The middleware can return 500 in exactly one situation: it failed to read or
parse stdin. That's a server/middleware-host bug — not a user condition —
and there's nothing to gracefully pass through, since we have no `requestId`
to log against and no context to emit.

| Condition | Status | Body |
|---|---|---|
| Failed to read stdin | 500 | `{"error": "Failed to read input"}` |
| Failed to parse stdin JSON | 500 | `{"error": "Invalid JSON input"}` |

Every other path — including DB transport errors and DB-reported errors —
ends in `allow(nil)`.

### Internal requests

`runOnInternal: false` in the manifest causes the server to skip this
middleware on internal subrequests. The code also short-circuits on
`ctx.IsInternal = true` as defense in depth.

### Why fail-open on DB errors?

`admin-detect` is metadata enrichment, not an authorization gate. The routes
it runs on (e.g. `get-resource`, `list-resources`) are public by default;
admin status only unlocks extras like `include=deleted`. Returning 500 from
this middleware on a flaky DB would 500 every public read of those routes,
which is the wrong failure mode.

Failing open here means: on DB error, the caller is treated as a non-admin.
The downstream `include=deleted` branch in the routine will then return a
clean 403 ("admin authentication required") rather than a 500. Errors are
still surfaced via the structured logs (`admin_detect_query_error`,
`admin_detect_query_db_error`), so the operational signal is preserved.

The general "middleware fails closed" rule is about *gates*. `admin-detect`
is not a gate; it has no rejection contract to fail closed against.

## Metadata Injected

| Key | Type | Description |
|---|---|---|
| `isAdmin` | bool | Set to `true` only when an active admin is detected. **Never set to `false` explicitly** — when the caller is not an admin, the key is absent. Routines should read with `isAdmin, _ := ctx.Metadata["isAdmin"].(bool)` and rely on the zero value. |
| `adminUserId` | string | The `admin_users.user_id` value. Set only alongside `isAdmin: true`. |

`userId` and other auth-injected keys are not touched.

## Context Modifications

None. Path, method, headers, working directory pass through unchanged.

## Database Queries

All queries go to the resolved app database (default `hackathon`, from
`ctx.Metadata.authDatabase` if upstream middleware sets it). Both webapp-core
auth tables and hackathon app tables live in the single `hackathon` database.

**Hot path — every invocation:**

```sql
SELECT user_id, is_active FROM admin_users WHERE user_id = $1 LIMIT 1
```

**Cold path — only when the hot lookup returns no row or `is_active = false`:**

```sql
SELECT 1 FROM system_admins WHERE user_id = $1 LIMIT 1
```

**Auto-provision — only when the sysadmin probe returns a row:** a single
upsert that inserts a fresh active row, reactivates a deactivated one, or
leaves an already-active row untouched. The `WHERE admin_users.is_active =
false` guard on `DO UPDATE` is what preserves audit fields when the row is
already active (e.g. a racing concurrent request).

```sql
INSERT INTO admin_users (user_id, email, added_by_user_id, is_active)
VALUES ($1, $2, $1, true)
ON CONFLICT (user_id) DO UPDATE
   SET is_active = true,
       deactivated_at = NULL,
       email = EXCLUDED.email,
       added_by_user_id = EXCLUDED.added_by_user_id
 WHERE admin_users.is_active = false
RETURNING user_id
```

**Email fallback — only when `ctx.Metadata.userEmail` is missing:**

```sql
SELECT email FROM users WHERE id = $1 LIMIT 1
```

## Logging

| Event Type | Level | When | Data |
|---|---|---|---|
| `admin_detect_start` | debug | Middleware invoked | `path`, `method`, `clientIP`, `isInternal` |
| `admin_detect_skip_internal` | debug | Internal request bypass | — |
| `admin_detect_no_metadata` | debug | `ctx.Metadata` is nil (anonymous or unauthed route) | `path` |
| `admin_detect_no_user_id` | debug | `userId` missing from metadata | `path` |
| `admin_detect_query_error` | error | Transport error from admin_users lookup — fail open | `error`, `userId`, `database`, `durationMs` |
| `admin_detect_query_db_error` | error | DB error from admin_users lookup — fail open | `dbError`, `userId`, `database`, `durationMs` |
| `admin_detect_not_admin` | debug | No row in `admin_users` and not a sysadmin | `userId`, `durationMs` |
| `admin_detect_deactivated` | info | Row exists, `is_active = false`, not a sysadmin | `userId`, `durationMs` |
| `admin_detect_detected` | info | Active admin row found | `userId`, `adminUserId`, `route`, `durationMs` |
| `admin_detect_sysadmin_check` | debug | Sysadmin probe ran, user is not a sysadmin | `userId`, `branch`, `adminLookupMs`, `sysadminLookupMs` |
| `admin_detect_sysadmin_check_error` | error | Error during system_admins probe — fail open | `error`, `userId`, `database`, `branch`, `durationMs` |
| `admin_detect_email_fallback_lookup` | warn | `userEmail` missing from metadata; falling back to users table | `userId`, `reason` |
| `admin_detect_email_fallback_query_error` | error | Transport error during email fallback — fail open | `error`, `userId`, `database` |
| `admin_detect_email_fallback_db_error` | error | DB error during email fallback — fail open | `dbError`, `userId`, `database` |
| `admin_detect_sysadmin_email_missing` | error | Couldn't resolve email even from users table — fail open | `userId`, `database`, `branch`, `reason` |
| `admin_detect_sysadmin_provision_failed` | error | Upsert failed — fail open | `error`, `userId`, `database`, `branch`, `durationMs` |
| `admin_detect_sysadmin_provisioned` | info | Sysadmin auto-inserted into admin_users | `userId`, `email`, `route`, `durationMs` |
| `admin_detect_sysadmin_reactivated` | info | Sysadmin's deactivated admin_users row was reactivated | `userId`, `email`, `route`, `durationMs` |
| `admin_detect_sysadmin_already_active` | info | Upsert was a no-op (row already active, e.g. race) | `userId`, `route`, `branch`, `durationMs` |

All logs include `requestId` for chain correlation. Logging is fire-and-forget
on a goroutine and never blocks the request.

Note: many of these are `debug` rather than `warn` because non-admin
pass-through is the normal case for this middleware — it would be noisy at
higher levels. The two error logs (`*_query_error`, `*_query_db_error`)
are deliberately at `error` level despite the fail-open behavior, because
DB problems still warrant operator attention.

## Dependencies

- `/webapp-core/database/execute-query` — the `admin_users` lookup.

Implicit ordering dependency (positional, not in the dependency graph):
`webapp-core/middleware/auth` should run before this middleware so `userId`
is populated when an authenticated user is calling. If auth doesn't run or
hasn't authenticated the caller, `admin-detect` simply allows through with
no metadata — that's a valid configuration for a public route.

## Failure Modes

`admin-detect` fails **open**. Any unexpected condition in the lookup path
results in a 200 pass-through with no admin metadata. The only 500 path is
"can't even read stdin," which is not a user-facing failure mode.
