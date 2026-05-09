package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"time"
)

const middlewareName = "/hackathon/admin/middleware/admin-detect"

// RoutineContext is the full context passed from the server.
type RoutineContext struct {
	Body             json.RawMessage     `json:"body"`
	Method           string              `json:"method"`
	Path             string              `json:"path"`
	Host             string              `json:"host"`
	QueryParams      map[string][]string `json:"queryParams"`
	Headers          map[string][]string `json:"headers"`
	Cookies          map[string]string   `json:"cookies"`
	ClientIP         string              `json:"clientIP"`
	WorkingDirectory string              `json:"workingDirectory"`
	ApiRootDirectory string              `json:"apiRootDirectory"`
	RequestId        string              `json:"requestId"`
	AgentPath        string              `json:"agentPath,omitempty"`
	AgentId          string              `json:"agentId,omitempty"`
	PathParams       map[string]string   `json:"pathParams,omitempty"`
	Metadata         map[string]any      `json:"metadata,omitempty"`
	IsInternal       bool                `json:"isInternal"`
	SourceContext    *RoutineContext     `json:"sourceContext,omitempty"`
	Environment      string              `json:"environment,omitempty"`
	ProjectName      string              `json:"projectName,omitempty"`
	ProjectDirectory string              `json:"projectDirectory,omitempty"`
}

// ExecuteQueryRequest is the payload for the execute-query routine.
type ExecuteQueryRequest struct {
	Query    string `json:"query"`
	Params   []any  `json:"params"`
	Action   string `json:"action"`
	Database string `json:"database,omitempty"`
}

// ExecuteQueryResponse is the response from execute-query for action: query.
type ExecuteQueryResponse struct {
	Rows     []map[string]any `json:"rows"`
	RowCount int              `json:"rowCount"`
	Error    string           `json:"error,omitempty"`
}

// LogEvent represents a log entry for /_logs.
type LogEvent struct {
	Timestamp string         `json:"ts,omitempty"`
	Level     string         `json:"level"`
	Type      string         `json:"type"`
	RequestId string         `json:"requestId,omitempty"`
	AgentId   string         `json:"agentId,omitempty"`
	Routine   string         `json:"routine,omitempty"`
	Data      map[string]any `json:"data,omitempty"`
}

func writeLog(requestId, level, eventType string, data map[string]any) {
	event := LogEvent{
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		Level:     level,
		Type:      eventType,
		RequestId: requestId,
		Routine:   middlewareName,
		Data:      data,
	}
	body, err := json.Marshal(event)
	if err != nil {
		return
	}
	rid := requestId
	go func() {
		req, err := http.NewRequest("POST", "http://localhost:4808/_logs", bytes.NewReader(body))
		if err != nil {
			return
		}
		req.Header.Set("Content-Type", "application/json")
		if rid != "" {
			req.Header.Set("X-Internal-Request-Id", rid)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			return
		}
		io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
	}()
}

func logInfo(requestId, eventType string, data map[string]any) {
	writeLog(requestId, "info", eventType, data)
}

func logWarn(requestId, eventType string, data map[string]any) {
	writeLog(requestId, "warn", eventType, data)
}

func logError(requestId, eventType string, data map[string]any) {
	writeLog(requestId, "error", eventType, data)
}

func logDebug(requestId, eventType string, data map[string]any) {
	writeLog(requestId, "debug", eventType, data)
}

// allow emits a 200 response. metadata == nil means "no metadata change".
func allow(metadata map[string]any) {
	response := map[string]any{"_statusCode": 200}
	if metadata != nil {
		response["_metadata"] = metadata
	}
	json.NewEncoder(os.Stdout).Encode(response)
}

// callExecuteQuery calls /webapp-core/database/execute-query as an internal request.
func callExecuteQuery(requestId string, req ExecuteQueryRequest) (*ExecuteQueryResponse, error) {
	body, err := json.Marshal(req)
	if err != nil {
		return nil, err
	}

	httpReq, err := http.NewRequest("POST", "http://localhost:4808/webapp-core/database/execute-query", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}

	httpReq.Header.Set("Content-Type", "application/json")
	if requestId != "" {
		httpReq.Header.Set("X-Internal-Request-Id", requestId)
	}

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var result ExecuteQueryResponse
	if err := json.Unmarshal(respBody, &result); err != nil {
		return nil, err
	}

	return &result, nil
}

// pickDatabase mirrors the resolution used by admin-required: honor an
// explicit override from metadata.authDatabase if upstream middleware sets
// it, otherwise fall back to the project's only database, "hackathon".
func pickDatabase(ctx RoutineContext) string {
	if ctx.Metadata != nil {
		if v, ok := ctx.Metadata["authDatabase"].(string); ok && v != "" {
			return v
		}
	}
	return "hackathon"
}

// emitJSON writes an arbitrary response envelope. Used only for the
// "couldn't even read stdin" case where we have nothing structured to say.
// In every other path we allow(nil) — admin-detect never rejects.
func emitJSON(v any) {
	json.NewEncoder(os.Stdout).Encode(v)
}

func main() {
	// 1. Read and parse stdin. A failure here is a server/middleware-host bug,
	//    not a user-visible condition. Return 500 — this is the one place
	//    admin-detect can't gracefully pass through, because it has no context
	//    to attach to a pass-through and no requestId to log against.
	input, err := io.ReadAll(os.Stdin)
	if err != nil {
		emitJSON(map[string]any{
			"_statusCode": 500,
			"_json":       map[string]string{"error": "Failed to read input"},
		})
		return
	}

	var ctx RoutineContext
	if err := json.Unmarshal(input, &ctx); err != nil {
		emitJSON(map[string]any{
			"_statusCode": 500,
			"_json":       map[string]string{"error": "Invalid JSON input"},
		})
		return
	}

	logDebug(ctx.RequestId, "admin_detect_start", map[string]any{
		"path":       ctx.Path,
		"method":     ctx.Method,
		"clientIP":   ctx.ClientIP,
		"isInternal": ctx.IsInternal,
	})

	// 2. Internal subrequests bypass entirely. The original external request
	//    already passed through admin-detect (or chose not to wire it), and
	//    re-running the DB lookup on every internal hop is wasted work.
	//    runOnInternal: false in the manifest makes this redundant; the
	//    explicit check is cheap insurance.
	if ctx.IsInternal {
		logDebug(ctx.RequestId, "admin_detect_skip_internal", nil)
		allow(nil)
		return
	}

	// 3. No metadata or no userId → caller is anonymous (or auth wasn't wired
	//    on this route). That's fine for a soft-detect: pass through with no
	//    admin metadata. The routine's ctx.Metadata["isAdmin"].(bool) zero
	//    value will read false and the public-with-extras branch will deny
	//    admin-only flags appropriately.
	if ctx.Metadata == nil {
		logDebug(ctx.RequestId, "admin_detect_no_metadata", map[string]any{
			"path": ctx.Path,
		})
		allow(nil)
		return
	}

	userId, _ := ctx.Metadata["userId"].(string)
	if userId == "" {
		logDebug(ctx.RequestId, "admin_detect_no_user_id", map[string]any{
			"path": ctx.Path,
		})
		allow(nil)
		return
	}

	// 4. Look the user up in admin_users — same query as admin-required.
	database := pickDatabase(ctx)
	startTime := time.Now()

	queryResult, err := callExecuteQuery(ctx.RequestId, ExecuteQueryRequest{
		Query:    "SELECT user_id, is_active FROM admin_users WHERE user_id = $1 LIMIT 1",
		Params:   []any{userId},
		Action:   "query",
		Database: database,
	})
	queryDuration := time.Since(startTime)

	// 5. Fail OPEN on DB errors. admin-detect is metadata enrichment, not an
	//    authorization gate. A flaky DB shouldn't 500 every public read of
	//    /hackathon/api/get-resource. Log loudly so the failure is visible,
	//    then pass through with no admin metadata. The downstream branch
	//    (e.g. include=deleted) will deny admin-only extras as if the caller
	//    weren't an admin — which is the safe direction for a soft-detect.
	if err != nil {
		logError(ctx.RequestId, "admin_detect_query_error", map[string]any{
			"error":      err.Error(),
			"userId":     userId,
			"database":   database,
			"durationMs": queryDuration.Milliseconds(),
		})
		allow(nil)
		return
	}

	if queryResult.Error != "" {
		logError(ctx.RequestId, "admin_detect_query_db_error", map[string]any{
			"dbError":    queryResult.Error,
			"userId":     userId,
			"database":   database,
			"durationMs": queryDuration.Milliseconds(),
		})
		allow(nil)
		return
	}

	// 6. Three-way result handling. The cold paths (no row / deactivated row)
	//    each get a sysadmin probe before deciding — a webapp-core sysadmin is
	//    an admin in the hackathon app by default, and we auto-provision their
	//    admin_users row on first hit. See provision.go.

	// a) No row → maybe a sysadmin who's never been promoted. Probe.
	if queryResult.RowCount == 0 || len(queryResult.Rows) == 0 {
		if tryProvisionSysadmin(ctx, database, userId, "no_row", queryDuration) {
			return
		}
		logDebug(ctx.RequestId, "admin_detect_not_admin", map[string]any{
			"userId":     userId,
			"durationMs": queryDuration.Milliseconds(),
		})
		allow(nil)
		return
	}

	row := queryResult.Rows[0]

	// b) Row exists but is_active = false. Sysadmin trumps app-level
	//    deactivation: probe and, if they're a sysadmin, auto-reactivate.
	isActive, _ := row["is_active"].(bool)
	if !isActive {
		if tryProvisionSysadmin(ctx, database, userId, "deactivated", queryDuration) {
			return
		}
		logInfo(ctx.RequestId, "admin_detect_deactivated", map[string]any{
			"userId":     userId,
			"durationMs": queryDuration.Milliseconds(),
		})
		allow(nil)
		return
	}

	// c) Row with is_active = true → admin detected. Inject metadata in the
	//    same shape admin-required uses, so consuming routines (get-resource,
	//    list-resources, etc.) can read ctx.Metadata["isAdmin"] uniformly
	//    regardless of which middleware set it.
	adminUserId, _ := row["user_id"].(string)
	if adminUserId == "" {
		// Should be unreachable — we filtered by user_id — but be defensive.
		adminUserId = userId
	}

	logInfo(ctx.RequestId, "admin_detect_detected", map[string]any{
		"userId":      userId,
		"adminUserId": adminUserId,
		"route":       ctx.Path,
		"durationMs":  queryDuration.Milliseconds(),
	})

	allow(map[string]any{
		"isAdmin":     true,
		"adminUserId": adminUserId,
	})
}

// tryProvisionSysadmin handles the sysadmin auto-provision path for
// admin-detect. Returns true if it produced a terminal response (success
// path: emitted allow(...) with admin metadata, or failure path: emitted
// allow(nil) after a fail-open log). Returns false if the user is not a
// sysadmin, in which case the caller continues with its own non-admin
// pass-through behavior.
//
// `branch` is a label for logs distinguishing "no row" from "deactivated".
// `priorDuration` is the elapsed time of the original admin_users lookup,
// included in the not-a-sysadmin debug log so the cold-path cost is visible.
//
// admin-detect is fail-open: any DB or transport error here logs at error
// level and pass-throughs with no metadata, never 500.
func tryProvisionSysadmin(ctx RoutineContext, database, userId, branch string, priorDuration time.Duration) bool {
	sysStart := time.Now()
	isSysadmin, err := isSystemAdmin(ctx.RequestId, database, userId)
	sysDuration := time.Since(sysStart)

	if err != nil {
		logError(ctx.RequestId, "admin_detect_sysadmin_check_error", map[string]any{
			"error":      err.Error(),
			"userId":     userId,
			"database":   database,
			"branch":     branch,
			"durationMs": sysDuration.Milliseconds(),
		})
		allow(nil)
		return true
	}

	if !isSysadmin {
		logDebug(ctx.RequestId, "admin_detect_sysadmin_check", map[string]any{
			"userId":            userId,
			"isSysadmin":        false,
			"branch":            branch,
			"adminLookupMs":     priorDuration.Milliseconds(),
			"sysadminLookupMs":  sysDuration.Milliseconds(),
		})
		return false
	}

	// Sysadmin confirmed. Resolve email and run the upsert.
	email := resolveCanonicalEmail(ctx, database, userId)
	if email == "" {
		logError(ctx.RequestId, "admin_detect_sysadmin_email_missing", map[string]any{
			"userId":   userId,
			"database": database,
			"branch":   branch,
			"reason":   "could not resolve email from metadata or users table",
		})
		allow(nil)
		return true
	}

	provStart := time.Now()
	provisioned, err := ensureAdminRow(ctx, database, userId, email)
	provDuration := time.Since(provStart)

	if err != nil {
		logError(ctx.RequestId, "admin_detect_sysadmin_provision_failed", map[string]any{
			"error":      err.Error(),
			"userId":     userId,
			"database":   database,
			"branch":     branch,
			"durationMs": provDuration.Milliseconds(),
		})
		allow(nil)
		return true
	}

	if provisioned {
		event := "admin_detect_sysadmin_provisioned"
		if branch == "deactivated" {
			event = "admin_detect_sysadmin_reactivated"
		}
		logInfo(ctx.RequestId, event, map[string]any{
			"userId":     userId,
			"email":      email,
			"route":      ctx.Path,
			"durationMs": provDuration.Milliseconds(),
		})
	} else {
		// Upsert was a no-op — row was already active. This means a regular
		// admin row exists for this user, which the original admin_users
		// lookup somehow missed (e.g. it was created by a racing request
		// between our SELECT and our upsert). Treat it as a successful
		// detect at info level.
		logInfo(ctx.RequestId, "admin_detect_sysadmin_already_active", map[string]any{
			"userId":     userId,
			"route":      ctx.Path,
			"branch":     branch,
			"durationMs": provDuration.Milliseconds(),
		})
	}

	allow(map[string]any{
		"isAdmin":     true,
		"adminUserId": userId,
	})
	return true
}
