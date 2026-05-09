package main

// Sysadmin auto-provisioning for admin-detect.
//
// Policy: a webapp-core sysadmin (a row in `system_admins`) is an admin in
// the hackathon app by default. The first time such a user hits an admin-
// aware route, this middleware ensures an active row exists in `admin_users`
// for them — creating one if absent, or reactivating one that was previously
// soft-deactivated. After that first hit, subsequent requests find the active
// row through the regular admin_users lookup and never reach this code.
//
// Sysadmin status trumps app-level deactivation: a deactivated row owned by
// a sysadmin is reactivated, with `added_by_user_id` set to the sysadmin's
// own user_id (self-promotion). The `deactivate-admin` routine remains
// effective for non-sysadmin admins; for sysadmins, deactivation is silently
// undone on their next request. That is intentional — see the README.

import (
	"strings"
)

// isSystemAdmin returns true if the given user_id has a row in the
// webapp-core `system_admins` table on the resolved database.
//
// Returns (false, err) on any DB or transport error so callers can
// distinguish "definitively not a sysadmin" from "we don't know."
// admin-detect's caller treats both as "skip the auto-provision path"
// (fail-open), but logs the error case loudly.
func isSystemAdmin(requestId, database, userId string) (bool, error) {
	res, err := callExecuteQuery(requestId, ExecuteQueryRequest{
		Query:    "SELECT 1 FROM system_admins WHERE user_id = $1 LIMIT 1",
		Params:   []any{userId},
		Action:   "query",
		Database: database,
	})
	if err != nil {
		return false, err
	}
	if res.Error != "" {
		return false, &dbError{msg: res.Error}
	}
	return res.RowCount > 0 && len(res.Rows) > 0, nil
}

// dbError lets us return execute-query's reported db error as a Go error
// without inventing a richer error type.
type dbError struct{ msg string }

func (e *dbError) Error() string { return e.msg }

// resolveCanonicalEmail returns the email to use when inserting an
// admin_users row. Prefers ctx.Metadata["userEmail"] (set by webapp-core
// auth); falls back to looking the email up in the users table by id.
// Returns "" if neither source produces a non-empty value.
func resolveCanonicalEmail(ctx RoutineContext, database, userId string) string {
	if ctx.Metadata != nil {
		if email, ok := ctx.Metadata["userEmail"].(string); ok {
			email = strings.TrimSpace(email)
			if email != "" {
				return email
			}
		}
	}

	logWarn(ctx.RequestId, "admin_detect_email_fallback_lookup", map[string]any{
		"userId": userId,
		"reason": "ctx.Metadata.userEmail missing or empty; falling back to users table",
	})

	res, err := callExecuteQuery(ctx.RequestId, ExecuteQueryRequest{
		Query:    "SELECT email FROM users WHERE id = $1 LIMIT 1",
		Params:   []any{userId},
		Action:   "query",
		Database: database,
	})
	if err != nil {
		logError(ctx.RequestId, "admin_detect_email_fallback_query_error", map[string]any{
			"error":    err.Error(),
			"userId":   userId,
			"database": database,
		})
		return ""
	}
	if res.Error != "" {
		logError(ctx.RequestId, "admin_detect_email_fallback_db_error", map[string]any{
			"dbError":  res.Error,
			"userId":   userId,
			"database": database,
		})
		return ""
	}
	if res.RowCount == 0 || len(res.Rows) == 0 {
		return ""
	}
	if email, ok := res.Rows[0]["email"].(string); ok {
		return strings.TrimSpace(email)
	}
	return ""
}

// ensureAdminRow runs a single upsert that:
//   - inserts a fresh active admin_users row for `userId` if none exists,
//   - reactivates an existing deactivated row (sets is_active=true,
//     deactivated_at=NULL, refreshes email, sets added_by_user_id to the
//     sysadmin's own user_id),
//   - leaves an already-active row untouched (preserves the original
//     promoter's audit data when a sysadmin happens to also have been added
//     the regular way).
//
// The WHERE on DO UPDATE is what makes the no-op-on-already-active case
// work without stomping audit fields. RETURNING is empty in that case;
// the caller treats that as "row already active, fine."
//
// Returns (provisioned, err) where provisioned is true only when a row was
// actually inserted or reactivated. err is non-nil only on DB/transport
// failure that should be logged at error level.
func ensureAdminRow(ctx RoutineContext, database, userId, email string) (bool, error) {
	res, err := callExecuteQuery(ctx.RequestId, ExecuteQueryRequest{
		Query: `INSERT INTO admin_users (user_id, email, added_by_user_id, is_active)
		        VALUES ($1, $2, $1, true)
		        ON CONFLICT (user_id) DO UPDATE
		           SET is_active = true,
		               deactivated_at = NULL,
		               email = EXCLUDED.email,
		               added_by_user_id = EXCLUDED.added_by_user_id
		         WHERE admin_users.is_active = false
		     RETURNING user_id`,
		Params:   []any{userId, email},
		Action:   "query",
		Database: database,
	})
	if err != nil {
		return false, err
	}
	if res.Error != "" {
		return false, &dbError{msg: res.Error}
	}
	provisioned := res.RowCount > 0 && len(res.Rows) > 0
	return provisioned, nil
}
