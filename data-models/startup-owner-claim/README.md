# startup-owner-claim

Ownership claims over startups in the directory. Backs the domain-claim policy: a user
whose email domain matches a startup's website domain can claim edit rights over that
startup if no active primary claim exists yet.

## Domain-claim policy

1. User authenticates and attempts to claim a startup.
2. Server extracts `email_domain` from their email and `website_domain` from the
   startup's `website` field.
3. If they match and no active primary claim exists (`is_primary = true AND revoked_at
   IS NULL`), the claim is created with `is_primary = true`.
4. If a primary claim already exists, the attempt is rejected — only the existing
   primary owner can grant access to additional users.
5. A primary owner can add co-owners by creating rows with `is_primary = false` and
   `granted_by_user_id` set to their own `user_id`. Co-owners get edit rights but
   cannot themselves grant or revoke access.

Both `email_domain` and `website_domain` are stored at claim time and never recomputed.
If a startup's website changes after a claim is made, the stored `website_domain` still
reflects what was matched at claim time — the claim remains valid.

## Soft-revoke semantics

Claims are never deleted. Revocation sets `revoked_at` to the current timestamp.

- `revoked_at IS NULL` → claim is active; user has edit rights.
- `revoked_at IS NOT NULL` → claim is inactive; user has no edit rights.

Both partial unique indexes filter on `revoked_at IS NULL`, so a revoked claim does not
block re-granting. A primary owner can be revoked and a new primary designated; a
co-owner can be revoked and re-added later.

The audit trail is permanent: every claim, grant, and revocation is preserved as rows,
giving admins a complete history of who had access and when.

## Dispute resolution

Ownership disputes (e.g., a squatter claims a startup before the real founder) are
admin-mediated. Admins can revoke any claim via the admin claim-dispute pages, which
clears the way for the legitimate owner to claim. There is no automated dispute
resolution — admin intervention is required.

See the admin claim-dispute pages for the UI surface.

## Unique constraints (partial unique indexes)

Two partial unique indexes enforce the ownership policy at the schema level:

| Index | Columns | Where | Enforces |
|---|---|---|---|
| `uq_startup_owner_claims_active` | `(startup_id, user_id)` | `revoked_at IS NULL` | One active claim per (startup, user) |
| `uq_startup_owner_claims_primary` | `(startup_id)` | `is_primary = true AND revoked_at IS NULL` | At most one active primary per startup |

These are Postgres partial unique indexes, not column-level `UNIQUE` constraints, because
the `WHERE` clause is required. Standard `UNIQUE` constraints cannot express conditional
uniqueness.
