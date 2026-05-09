package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"time"
)

const middlewareName = "/hackathon/admin/middleware/admin-required"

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

func allow(metadata map[string]any) {
	response := map[string]any{"_statusCode": 200}
	if metadata != nil {
		response["_metadata"] = metadata
	}
	json.NewEncoder(os.Stdout).Encode(response)
}

func reject(statusCode int, message string) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_statusCode": statusCode,
		"_json":       map[string]string{"error": message},
	})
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

// pickDatabase returns the database name to query. The hackathon project has a
// single database named "hackathon" (see projects/hackathon/webapp.yaml). We
// accept an override from metadata.authDatabase if upstream middleware ever
// resolves it explicitly, but fall back to the project default.
func pickDatabase(ctx RoutineContext) string {
	if ctx.Metadata != nil {
		if v, ok := ctx.Metadata["authDatabase"].(string); ok && v != "" {
			return v
		}
	}
	return "hackathon"
}

func main() {
	// 1. Read and parse stdin.
	input, err := io.ReadAll(os.Stdin)
	if err != nil {
		reject(500, "Failed to read input")
		return
	}

	var ctx RoutineContext
	if err := json.Unmarshal(input, &ctx); err != nil {
		reject(500, "Invalid JSON input")
		return
	}

	logDebug(ctx.RequestId, "admin_required_start", map[string]any{
		"path":       ctx.Path,
		"method":     ctx.Method,
		"clientIP":   ctx.ClientIP,
		"isInternal": ctx.IsInternal,
	})

	// 2. Internal subrequests bypass — auth and admin checks already happened
	// on the original external request. (runOnInternal: false in the manifest
	// makes this redundant, but the explicit check is cheap insurance.)
	if ctx.IsInternal {
		logDebug(ctx.RequestId, "admin_required_skip_internal", nil)
		allow(nil)
		return
	}

	// 3. Verify auth middleware ran upstream and populated user identity.
	// Missing userId here is a wiring bug, not a user error — fail with 500.
	if ctx.Metadata == nil {
		logError(ctx.RequestId, "admin_required_no_metadata", map[string]any{
			"path": ctx.Path,
		})
		reject(500, "admin-required ran without auth")
		return
	}

	userId, _ := ctx.Metadata["userId"].(string)
	if userId == "" {
		logError(ctx.RequestId, "admin_required_no_user_id", map[string]any{
			"path": ctx.Path,
		})
		reject(500, "admin-required ran without auth")
		return
	}

	// 4. Look the user up in admin_users.
	database := pickDatabase(ctx)
	startTime := time.Now()

	queryResult, err := callExecuteQuery(ctx.RequestId, ExecuteQueryRequest{
		Query:    "SELECT user_id, is_active FROM admin_users WHERE user_id = $1 LIMIT 1",
		Params:   []any{userId},
		Action:   "query",
		Database: database,
	})
	queryDuration := time.Since(startTime)

	if err != nil {
		logError(ctx.RequestId, "admin_required_query_error", map[string]any{
			"error":      err.Error(),
			"userId":     userId,
			"database":   database,
			"durationMs": queryDuration.Milliseconds(),
		})
		// Fail closed.
		reject(500, "Authorization check failed")
		return
	}

	if queryResult.Error != "" {
		logError(ctx.RequestId, "admin_required_query_db_error", map[string]any{
			"dbError":    queryResult.Error,
			"userId":     userId,
			"database":   database,
			"durationMs": queryDuration.Milliseconds(),
		})
		reject(500, "Authorization check failed")
		return
	}

	// 5. Three-way result handling. The cold paths (no row / deactivated row)
	//    each get a sysadmin probe before the 403 — a webapp-core sysadmin is
	//    an admin in the hackathon app by default, and we auto-provision their
	//    admin_users row on first hit. See provision.go.

	// a) No row → maybe a sysadmin who's never been promoted. Probe.
	if queryResult.RowCount == 0 || len(queryResult.Rows) == 0 {
		if tryProvisionSysadmin(ctx, database, userId, "no_row", queryDuration) {
			return
		}
		logWarn(ctx.RequestId, "admin-denied-not-admin", map[string]any{
			"userId":     userId,
			"route":      ctx.Path,
			"clientIP":   ctx.ClientIP,
			"durationMs": queryDuration.Milliseconds(),
		})
		reject(403, "admin access required")
		return
	}

	row := queryResult.Rows[0]

	// is_active comes back as a bool from execute-query's JSON encoding.
	isActive, _ := row["is_active"].(bool)
	if !isActive {
		// b) Deactivated row. Sysadmin trumps app-level deactivation: probe
		//    and, if they're a sysadmin, auto-reactivate.
		if tryProvisionSysadmin(ctx, database, userId, "deactivated", queryDuration) {
			return
		}
		logWarn(ctx.RequestId, "admin-denied-deactivated", map[string]any{
			"userId":     userId,
			"route":      ctx.Path,
			"clientIP":   ctx.ClientIP,
			"durationMs": queryDuration.Milliseconds(),
		})
		reject(403, "admin account deactivated")
		return
	}

	//    c) Row with is_active = true → allow.
	adminUserId, _ := row["user_id"].(string)
	if adminUserId == "" {
		// Should be unreachable — we filtered by user_id — but be defensive.
		adminUserId = userId
	}

	logInfo(ctx.RequestId, "admin-allowed", map[string]any{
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
// admin-required. Returns true if it produced a terminal response (allow on
// success, reject(500) on any provisioning error). Returns false if the user
// is not a sysadmin, in which case the caller continues with its own 403.
//
// `branch` is a label for logs distinguishing "no row" from "deactivated".
// `priorDuration` is the elapsed time of the original admin_users lookup,
// included in the not-a-sysadmin debug log so the cold-path cost is visible.
//
// admin-required is fail-closed: any DB or transport error here logs at
// error level and produces a 500, consistent with how the middleware already
// handles execute-query errors on the admin lookup itself.
func tryProvisionSysadmin(ctx RoutineContext, database, userId, branch string, priorDuration time.Duration) bool {
	sysStart := time.Now()
	isSysadmin, err := isSystemAdmin(ctx.RequestId, database, userId)
	sysDuration := time.Since(sysStart)

	if err != nil {
		logError(ctx.RequestId, "admin_required_sysadmin_check_error", map[string]any{
			"error":      err.Error(),
			"userId":     userId,
			"database":   database,
			"branch":     branch,
			"durationMs": sysDuration.Milliseconds(),
		})
		reject(500, "Authorization check failed")
		return true
	}

	if !isSysadmin {
		logDebug(ctx.RequestId, "admin_required_sysadmin_check", map[string]any{
			"userId":           userId,
			"isSysadmin":       false,
			"branch":           branch,
			"adminLookupMs":    priorDuration.Milliseconds(),
			"sysadminLookupMs": sysDuration.Milliseconds(),
		})
		return false
	}

	// Sysadmin confirmed. Resolve email and run the upsert.
	email := resolveCanonicalEmail(ctx, database, userId)
	if email == "" {
		logError(ctx.RequestId, "admin_required_sysadmin_email_missing", map[string]any{
			"userId":   userId,
			"database": database,
			"branch":   branch,
			"reason":   "could not resolve email from metadata or users table",
		})
		reject(500, "Authorization check failed")
		return true
	}

	provStart := time.Now()
	provisioned, err := ensureAdminRow(ctx, database, userId, email)
	provDuration := time.Since(provStart)

	if err != nil {
		logError(ctx.RequestId, "admin_required_sysadmin_provision_failed", map[string]any{
			"error":      err.Error(),
			"userId":     userId,
			"database":   database,
			"branch":     branch,
			"durationMs": provDuration.Milliseconds(),
		})
		reject(500, "Authorization check failed")
		return true
	}

	if provisioned {
		event := "admin-allowed-sysadmin-provisioned"
		if branch == "deactivated" {
			event = "admin-allowed-sysadmin-reactivated"
		}
		logInfo(ctx.RequestId, event, map[string]any{
			"userId":     userId,
			"email":      email,
			"route":      ctx.Path,
			"clientIP":   ctx.ClientIP,
			"durationMs": provDuration.Milliseconds(),
		})
	} else {
		// Upsert was a no-op — row was already active. This means a regular
		// admin row exists for this user, which the original admin_users
		// lookup somehow missed (e.g. created by a racing request between
		// our SELECT and our upsert). Treat as a successful allow.
		logInfo(ctx.RequestId, "admin-allowed-sysadmin-already-active", map[string]any{
			"userId":     userId,
			"route":      ctx.Path,
			"clientIP":   ctx.ClientIP,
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
