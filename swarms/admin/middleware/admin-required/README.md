# admin-required

Gatekeeps GOEO admin-only routes for the hackathon project. Runs **after**
webapp-core's `auth` middleware has authenticated the session and injected
`userId` into `ctx.Metadata`. Verifies the user has an active row in the
`admin_users` table; otherwise rejects.

## Purpose

The hackathon app has two admin tiers:

- **System admins** (`system_admins` table, gated by `webapp-core/middleware/sysadmin`)
  — platform-level access across all webapp-core apps.
- **GOEO admins** (`admin_users` table, gated by **this middleware**) — application
  admins who manage resources, override startup edits, and add/remove other admins.

This middleware is the gate for the GOEO admin tier. It assumes auth has
already run; its only job is the admin-membership check.

## Configuration

Auto-registered via `middleware.yaml`. The middleware is intentionally declared
with **empty `routes:`** — it does not apply on its own. Consuming swarms scope it
explicitly:

- `/hackathon/admin/swarm.yaml` lists this middleware in its chain so every page
  under `/hackathon/admin/*` is admin-gated.
- Admin-only routines in `/hackathon/api/*` (e.g. `add-admin`,
  `deactivate-admin`, admin-override startup edits) list it in their
  `routine.yaml` middleware blocks.

```yaml
# middleware.yaml
runOnInternal: false
overridable: false
tags: [authz, admin]
swarm:
  dependencies:
    - /webapp-core/database/execute-query
```

`overridable: false` — child swarms and routines cannot exclude this gate from
below. `runOnInternal: false` — internal subrequests skip the check entirely.

## Behavior

### Sysadmin auto-provisioning

A webapp-core **sysadmin** (a row in `system_admins`, populated from
`webapp.yaml` `systemAdminEmails`) is treated as a hackathon admin **by
default**, without anyone having to run `add-admin` for them. On the cold
paths of the regular admin lookup (no row, or row with `is_active = false`),
the middleware probes `system_admins`. If the caller is a sysadmin, an
`admin_users` row is upserted (created if absent, reactivated if deactivated)
and the request is allowed with `isAdmin = true`. After that first hit,
subsequent requests find the active row through the regular `admin_users`
lookup and never reach the sysadmin probe.

The upsert sets `added_by_user_id` to the sysadmin's own user_id
(self-promotion). Sysadmin status **trumps app-level deactivation**: a
deactivated `admin_users` row owned by a sysadmin is auto-reactivated.
This means `deactivate-admin` is silently undone on the next request from a
sysadmin user. That is intentional.

The sysadmin probe is only triggered on the cold paths. The hot path (active
admin row already exists) is unchanged — one query, no extra work.

### Allows when

- The request is internal (`ctx.IsInternal = true`). Internal subrequests
  inherit the original caller's authorization, which already passed both auth
  and admin-required.
- `ctx.Metadata.userId` is present **and** the corresponding row in `admin_users`
  has `is_active = true`.
- `ctx.Metadata.userId` is present, the regular admin lookup misses (no row
  or `is_active = false`), and the user has a row in `system_admins` — the
  middleware auto-provisions an active `admin_users` row and allows.

### Rejects when

| Condition | Status | Body |
|---|---|---|
| `ctx.Metadata` is nil or `userId` is missing — auth middleware did not run | 500 | `{"error": "admin-required ran without auth"}` |
| No row in `admin_users` and the user is **not** a sysadmin | 403 | `{"error": "admin access required"}` |
| Row exists with `is_active = false` and the user is **not** a sysadmin | 403 | `{"error": "admin account deactivated"}` |
| `execute-query` errors on the admin_users lookup (transport or DB error) | 500 | `{"error": "Authorization check failed"}` |
| `execute-query` errors during the sysadmin probe or auto-provision upsert | 500 | `{"error": "Authorization check failed"}` |
| Sysadmin's email cannot be resolved (missing from metadata and users table) | 500 | `{"error": "Authorization check failed"}` |
| Failed to read or parse stdin | 500 | `{"error": "Failed to read input"}` / `{"error": "Invalid JSON input"}` |

The 500 on missing `userId` is intentional — that's a wiring bug
(this middleware was scoped to a route that auth doesn't cover), not a user
error, and it should be visible immediately rather than silently denying.

### Internal requests

`runOnInternal: false` in the manifest causes the server to skip this
middleware entirely on internal subrequests. The code also short-circuits on
`ctx.IsInternal = true` as defense in depth in case the manifest setting ever
gets flipped or overridden.

## Metadata Injected

| Key | Type | Description |
|-----|------|-------------|
| `isAdmin` | bool | Always `true` on allow. |
| `adminUserId` | string | The `admin_users.user_id` value (= `users.id`). Downstream routines (`add-admin`, `deactivate-admin`, etc.) read this for audit-trail fields like `added_by_user_id`. |

`userId` is already present from upstream auth and is not overwritten.

## Context Modifications

None. Path, method, headers, working directory are passed through unchanged.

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
| `admin_required_start` | debug | Middleware invoked | `path`, `method`, `clientIP`, `isInternal` |
| `admin_required_skip_internal` | debug | Internal request bypass | — |
| `admin_required_no_metadata` | error | `ctx.Metadata` is nil | `path` |
| `admin_required_no_user_id` | error | `userId` missing from metadata | `path` |
| `admin_required_query_error` | error | Transport error from admin_users lookup — 500 | `error`, `userId`, `database`, `durationMs` |
| `admin_required_query_db_error` | error | DB error from admin_users lookup — 500 | `dbError`, `userId`, `database`, `durationMs` |
| `admin-denied-not-admin` | warn | No row in `admin_users` and not a sysadmin | `userId`, `route`, `clientIP`, `durationMs` |
| `admin-denied-deactivated` | warn | Row exists, `is_active = false`, not a sysadmin | `userId`, `route`, `clientIP`, `durationMs` |
| `admin-allowed` | info | Allow path (regular active admin row) | `userId`, `adminUserId`, `route`, `durationMs` |
| `admin_required_sysadmin_check` | debug | Sysadmin probe ran, user is not a sysadmin | `userId`, `branch`, `adminLookupMs`, `sysadminLookupMs` |
| `admin_required_sysadmin_check_error` | error | Error during system_admins probe — 500 | `error`, `userId`, `database`, `branch`, `durationMs` |
| `admin_required_email_fallback_lookup` | warn | `userEmail` missing from metadata; falling back to users table | `userId`, `reason` |
| `admin_required_email_fallback_query_error` | error | Transport error during email fallback | `error`, `userId`, `database` |
| `admin_required_email_fallback_db_error` | error | DB error during email fallback | `dbError`, `userId`, `database` |
| `admin_required_sysadmin_email_missing` | error | Couldn't resolve email even from users table — 500 | `userId`, `database`, `branch`, `reason` |
| `admin_required_sysadmin_provision_failed` | error | Upsert failed — 500 | `error`, `userId`, `database`, `branch`, `durationMs` |
| `admin-allowed-sysadmin-provisioned` | info | Sysadmin auto-inserted and allowed | `userId`, `email`, `route`, `clientIP`, `durationMs` |
| `admin-allowed-sysadmin-reactivated` | info | Sysadmin's deactivated row reactivated and allowed | `userId`, `email`, `route`, `clientIP`, `durationMs` |
| `admin-allowed-sysadmin-already-active` | info | Sysadmin upsert was a no-op (row already active, e.g. race) | `userId`, `route`, `clientIP`, `branch`, `durationMs` |

All logs include `requestId` for chain correlation. Logging is fire-and-forget
on a goroutine and never blocks the request.

## Dependencies

- `/webapp-core/database/execute-query` — the admin_users lookup.

Implicit ordering dependency (not in the dependency graph since it's a
positional, not a call relationship): `webapp-core/middleware/auth` MUST run
before this middleware. The consuming swarm chain ensures this — auth is
declared at `/webapp-core` (a member of `/hackathon`), and admin-required is
declared at `/hackathon/admin`.

## Failure Modes

The middleware fails closed: any unexpected condition (parse failure, DB
error, missing wiring, sysadmin probe error, auto-provision failure) results
in a non-200 response. There is no path through the code that allows the
request after an error — including the sysadmin path, where any failure to
resolve email or run the upsert returns 500.
