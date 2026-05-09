package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

const routinePath = "/hackathon/api/add-admin"
const appName = "hackathon"

// RoutineContext — input from the API server via stdin.
type RoutineContext struct {
	Body             json.RawMessage     `json:"body"`
	Method           string              `json:"method"`
	Path             string              `json:"path"`
	QueryParams      map[string][]string `json:"queryParams"`
	Headers          map[string][]string `json:"headers"`
	PathParams       map[string]string   `json:"pathParams"`
	WorkingDirectory string              `json:"workingDirectory"`
	ApiRootDirectory string              `json:"apiRootDirectory"`
	RequestId        string              `json:"requestId"`
	AgentId          string              `json:"agentId"`
	SwarmUri         string              `json:"swarmUri"`
	Metadata         map[string]any      `json:"metadata"`
	IsInternal       bool                `json:"isInternal"`
}

type Request struct {
	Email string `json:"email"`
}

type AdminPayload struct {
	UserId    string `json:"user_id"`
	Email     string `json:"email"`
	CreatedAt string `json:"created_at"`
}

type Response struct {
	Admin AdminPayload `json:"admin"`
}

type QueryResult struct {
	Rows     []map[string]any `json:"rows"`
	RowCount int              `json:"rowCount"`
	Error    string           `json:"error,omitempty"`
	Code     string           `json:"code,omitempty"`
}

type ExecuteResult struct {
	RowsAffected int    `json:"rowsAffected"`
	Error        string `json:"error,omitempty"`
	Code         string `json:"code,omitempty"`
}

type LogEvent struct {
	Timestamp string         `json:"ts,omitempty"`
	Level     string         `json:"level"`
	Type      string         `json:"type"`
	RequestId string         `json:"requestId,omitempty"`
	AgentId   string         `json:"agentId,omitempty"`
	Routine   string         `json:"routine,omitempty"`
	Data      map[string]any `json:"data,omitempty"`
}

func main() {
	var ctx RoutineContext
	if err := json.NewDecoder(os.Stdin).Decode(&ctx); err != nil {
		outputError("Failed to parse request context: "+err.Error(), 400)
		return
	}

	var req Request
	if len(ctx.Body) > 0 && string(ctx.Body) != "null" {
		if err := json.Unmarshal(ctx.Body, &req); err != nil {
			outputError("Failed to parse request body: "+err.Error(), 400)
			return
		}
	}

	logInfo(ctx, "routine_start", map[string]any{"method": ctx.Method})
	startTime := time.Now()

	// admin-required middleware has already gated us. The caller's admin user_id
	// is in ctx.Metadata["adminUserId"] — used as added_by_user_id audit field.
	callerUserId := metadataString(ctx, "adminUserId")
	if callerUserId == "" {
		// Defensive — middleware should never let an unauthenticated request through.
		logError(ctx, "missing_admin_metadata", nil)
		outputError("admin context missing", 401)
		return
	}

	// Validate input.
	email := strings.TrimSpace(req.Email)
	if email == "" {
		outputError("email is required", 400)
		return
	}
	if !strings.Contains(email, "@") {
		outputError("email must be a valid email address", 400)
		return
	}

	// 1. Look up user by email in webapp-core users (case-insensitive).
	userQ, err := executeQuery(ctx, map[string]any{
		"action": "query",
		"query":  `SELECT id, email FROM users WHERE lower(email) = lower($1) LIMIT 1`,
		"params": []any{email},
	})
	if err != nil {
		logError(ctx, "user_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to look up user: "+err.Error(), 500)
		return
	}
	var userRes QueryResult
	if err := json.Unmarshal(userQ, &userRes); err != nil {
		logError(ctx, "parse_user_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to parse user lookup: "+err.Error(), 500)
		return
	}
	if userRes.Error != "" {
		logError(ctx, "user_lookup_db_error", map[string]any{"error": userRes.Error})
		outputError("Database error: "+userRes.Error, 500)
		return
	}
	if len(userRes.Rows) == 0 {
		// Per spec: simpler-to-ship — no placeholder user rows. Tell the caller
		// the target needs to log in via magic-link first to provision the user.
		outputErrorWithMessage(
			"user not found",
			"User with that email must log in via magic-link first.",
			404,
		)
		return
	}
	targetUserId := toString(userRes.Rows[0]["id"])
	canonicalEmail := toString(userRes.Rows[0]["email"])
	if targetUserId == "" {
		logError(ctx, "user_id_empty", map[string]any{"email": email})
		outputError("Internal error: user record missing id", 500)
		return
	}

	// 2. Look up any existing admin_users row for this user (active or not).
	//    user_id has a UNIQUE constraint, so at most one row exists.
	adminQ, err := executeQuery(ctx, map[string]any{
		"action": "query",
		"query":  `SELECT id, is_active FROM admin_users WHERE user_id = $1 LIMIT 1`,
		"params": []any{targetUserId},
	})
	if err != nil {
		logError(ctx, "admin_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to look up admin record: "+err.Error(), 500)
		return
	}
	var adminRes QueryResult
	if err := json.Unmarshal(adminQ, &adminRes); err != nil {
		logError(ctx, "parse_admin_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to parse admin lookup: "+err.Error(), 500)
		return
	}
	if adminRes.Error != "" {
		logError(ctx, "admin_lookup_db_error", map[string]any{"error": adminRes.Error})
		outputError("Database error: "+adminRes.Error, 500)
		return
	}

	// 3a. Already active admin — 409.
	if len(adminRes.Rows) > 0 && toBool(adminRes.Rows[0]["is_active"]) {
		outputError("already an admin", 409)
		return
	}

	// 3b. Deactivated admin — reactivate. Clearing deactivated_at and bumping
	// added_by_user_id to the current promoter preserves the audit trail.
	// The partial unique index on lower(email) WHERE is_active=true is now
	// vacant for this email (the row was deactivated), so the flip is safe.
	if len(adminRes.Rows) > 0 && !toBool(adminRes.Rows[0]["is_active"]) {
		execResp, err := executeQuery(ctx, map[string]any{
			"action": "query",
			"query": `UPDATE admin_users
			             SET is_active = true,
			                 deactivated_at = NULL,
			                 email = $1,
			                 added_by_user_id = $2
			           WHERE user_id = $3
			       RETURNING user_id, email, created_at`,
			"params": []any{canonicalEmail, callerUserId, targetUserId},
		})
		if err != nil {
			logError(ctx, "reactivate_failed", map[string]any{"error": err.Error()})
			outputError("Failed to reactivate admin: "+err.Error(), 500)
			return
		}
		var rqr QueryResult
		if err := json.Unmarshal(execResp, &rqr); err != nil {
			outputError("Failed to parse reactivation result: "+err.Error(), 500)
			return
		}
		if rqr.Error != "" {
			logError(ctx, "reactivate_db_error", map[string]any{"error": rqr.Error, "code": rqr.Code})
			outputError("Database error: "+rqr.Error, 500)
			return
		}
		if len(rqr.Rows) == 0 {
			outputError("Reactivation did not return a row", 500)
			return
		}
		row := rqr.Rows[0]
		logInfo(ctx, "admin_reactivated", map[string]any{
			"target_user_id": toString(row["user_id"]),
			"email":          toString(row["email"]),
			"added_by":       callerUserId,
			"durationMs":     time.Since(startTime).Milliseconds(),
		})
		outputJSON(Response{Admin: AdminPayload{
			UserId:    toString(row["user_id"]),
			Email:     toString(row["email"]),
			CreatedAt: toString(row["created_at"]),
		}}, 200)
		return
	}

	// 3c. No admin row exists — insert a fresh one.
	insertResp, err := executeQuery(ctx, map[string]any{
		"action": "query",
		"query": `INSERT INTO admin_users (user_id, email, added_by_user_id)
		          VALUES ($1, $2, $3)
		          RETURNING user_id, email, created_at`,
		"params": []any{targetUserId, canonicalEmail, callerUserId},
	})
	if err != nil {
		logError(ctx, "insert_failed", map[string]any{"error": err.Error()})
		outputError("Failed to create admin: "+err.Error(), 500)
		return
	}
	var iqr QueryResult
	if err := json.Unmarshal(insertResp, &iqr); err != nil {
		outputError("Failed to parse insert result: "+err.Error(), 500)
		return
	}
	if iqr.Error != "" {
		// 23505 = unique_violation — race against the partial unique index.
		// Surface it as 409.
		if iqr.Code == "23505" {
			outputError("already an admin", 409)
			return
		}
		logError(ctx, "insert_db_error", map[string]any{"error": iqr.Error, "code": iqr.Code})
		outputError("Database error: "+iqr.Error, 500)
		return
	}
	if len(iqr.Rows) == 0 {
		outputError("Insert did not return a row", 500)
		return
	}
	row := iqr.Rows[0]

	logInfo(ctx, "admin_added", map[string]any{
		"target_user_id": toString(row["user_id"]),
		"email":          toString(row["email"]),
		"added_by":       callerUserId,
		"durationMs":     time.Since(startTime).Milliseconds(),
	})

	outputJSON(Response{Admin: AdminPayload{
		UserId:    toString(row["user_id"]),
		Email:     toString(row["email"]),
		CreatedAt: toString(row["created_at"]),
	}}, 200)
}

// --- Helpers ---

func executeQuery(ctx RoutineContext, payload map[string]any) ([]byte, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("marshal: %v", err)
	}
	req, err := http.NewRequest("POST", "http://localhost:4808/webapp-core/database/execute-query", bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("new request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-App-Name", appName)
	if ctx.RequestId != "" {
		req.Header.Set("X-Internal-Request-Id", ctx.RequestId)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("call: %v", err)
	}
	defer resp.Body.Close()
	return io.ReadAll(resp.Body)
}

func metadataString(ctx RoutineContext, key string) string {
	if ctx.Metadata == nil {
		return ""
	}
	if v, ok := ctx.Metadata[key].(string); ok {
		return v
	}
	return ""
}

func toString(v any) string {
	if v == nil {
		return ""
	}
	switch val := v.(type) {
	case string:
		return val
	default:
		return fmt.Sprintf("%v", val)
	}
}

func toBool(v any) bool {
	if v == nil {
		return false
	}
	switch val := v.(type) {
	case bool:
		return val
	case string:
		return val == "true" || val == "t" || val == "TRUE"
	default:
		return false
	}
}

func outputJSON(data any, statusCode int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json":       data,
		"_statusCode": statusCode,
	})
}

func outputError(msg string, statusCode int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json":       map[string]any{"error": msg},
		"_statusCode": statusCode,
	})
}

func outputErrorWithMessage(errCode, message string, statusCode int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json": map[string]any{
			"error":   errCode,
			"message": message,
		},
		"_statusCode": statusCode,
	})
}

func writeLog(ctx RoutineContext, level, eventType string, data map[string]any) {
	event := LogEvent{
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		Level:     level,
		Type:      eventType,
		RequestId: ctx.RequestId,
		AgentId:   ctx.AgentId,
		Routine:   routinePath,
		Data:      data,
	}
	body, err := json.Marshal(event)
	if err != nil {
		return
	}
	requestId := ctx.RequestId
	go func() {
		req, err := http.NewRequest("POST", "http://localhost:4808/_logs", bytes.NewReader(body))
		if err != nil {
			return
		}
		req.Header.Set("Content-Type", "application/json")
		if requestId != "" {
			req.Header.Set("X-Internal-Request-Id", requestId)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			return
		}
		io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
	}()
}

func logInfo(ctx RoutineContext, t string, d map[string]any)  { writeLog(ctx, "info", t, d) }
func logError(ctx RoutineContext, t string, d map[string]any) { writeLog(ctx, "error", t, d) }
