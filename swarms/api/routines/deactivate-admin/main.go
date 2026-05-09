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

const routinePath = "/hackathon/api/deactivate-admin"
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
	UserId string `json:"user_id"`
}

type Response struct {
	DeactivatedUserId string `json:"deactivated_user_id"`
}

type QueryResult struct {
	Rows     []map[string]any `json:"rows"`
	RowCount int              `json:"rowCount"`
	Error    string           `json:"error,omitempty"`
	Code     string           `json:"code,omitempty"`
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

	callerUserId := metadataString(ctx, "adminUserId")
	if callerUserId == "" {
		logError(ctx, "missing_admin_metadata", nil)
		outputError("admin context missing", 401)
		return
	}

	targetUserId := strings.TrimSpace(req.UserId)
	if targetUserId == "" {
		outputError("user_id is required", 400)
		return
	}

	// 1. Confirm there is an active admin row for this user_id. We need this
	//    check first so we can return 404 when there is no such admin —
	//    distinguishing "wrong id" from "last admin".
	targetQ, err := executeQuery(ctx, map[string]any{
		"action": "query",
		"query":  `SELECT id, is_active FROM admin_users WHERE user_id = $1 AND is_active = true LIMIT 1`,
		"params": []any{targetUserId},
	})
	if err != nil {
		logError(ctx, "target_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to look up admin: "+err.Error(), 500)
		return
	}
	var tqr QueryResult
	if err := json.Unmarshal(targetQ, &tqr); err != nil {
		outputError("Failed to parse target lookup: "+err.Error(), 500)
		return
	}
	if tqr.Error != "" {
		logError(ctx, "target_lookup_db_error", map[string]any{"error": tqr.Error})
		outputError("Database error: "+tqr.Error, 500)
		return
	}
	if len(tqr.Rows) == 0 {
		outputError("no active admin found for that user_id", 404)
		return
	}

	// 2. Count active admins. Refuse if there is only one — deactivating it
	//    would lock the system out of admin operations entirely.
	countQ, err := executeQuery(ctx, map[string]any{
		"action": "query",
		"query":  `SELECT COUNT(*) AS active_count FROM admin_users WHERE is_active = true`,
		"params": []any{},
	})
	if err != nil {
		logError(ctx, "count_failed", map[string]any{"error": err.Error()})
		outputError("Failed to count active admins: "+err.Error(), 500)
		return
	}
	var cqr QueryResult
	if err := json.Unmarshal(countQ, &cqr); err != nil {
		outputError("Failed to parse count result: "+err.Error(), 500)
		return
	}
	if cqr.Error != "" {
		logError(ctx, "count_db_error", map[string]any{"error": cqr.Error})
		outputError("Database error: "+cqr.Error, 500)
		return
	}
	if len(cqr.Rows) == 0 {
		outputError("Unexpected empty result counting admins", 500)
		return
	}
	activeCount := toFloat64(cqr.Rows[0]["active_count"])
	if activeCount <= 1 {
		outputError("cannot deactivate the last active admin", 409)
		return
	}

	// 3. Flip is_active=false and stamp deactivated_at. Setting is_active=false
	//    clears the slot in the partial unique index on lower(email) WHERE
	//    is_active=true, so the same email can be re-added later.
	upQ, err := executeQuery(ctx, map[string]any{
		"action": "query",
		"query": `UPDATE admin_users
		             SET is_active = false,
		                 deactivated_at = now()
		           WHERE user_id = $1
		             AND is_active = true
		       RETURNING user_id`,
		"params": []any{targetUserId},
	})
	if err != nil {
		logError(ctx, "deactivate_failed", map[string]any{"error": err.Error()})
		outputError("Failed to deactivate admin: "+err.Error(), 500)
		return
	}
	var uqr QueryResult
	if err := json.Unmarshal(upQ, &uqr); err != nil {
		outputError("Failed to parse update result: "+err.Error(), 500)
		return
	}
	if uqr.Error != "" {
		logError(ctx, "deactivate_db_error", map[string]any{"error": uqr.Error, "code": uqr.Code})
		outputError("Database error: "+uqr.Error, 500)
		return
	}
	if len(uqr.Rows) == 0 {
		// Race: the row was deactivated between our check and the update.
		outputError("no active admin found for that user_id", 404)
		return
	}

	deactivatedId := toString(uqr.Rows[0]["user_id"])
	logInfo(ctx, "admin_deactivated", map[string]any{
		"target_user_id":     deactivatedId,
		"deactivated_by":     callerUserId,
		"active_count_after": activeCount - 1,
		"durationMs":         time.Since(startTime).Milliseconds(),
	})

	outputJSON(Response{DeactivatedUserId: deactivatedId}, 200)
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

func toFloat64(v any) float64 {
	if v == nil {
		return 0
	}
	switch val := v.(type) {
	case float64:
		return val
	case int:
		return float64(val)
	case int64:
		return float64(val)
	case string:
		var f float64
		fmt.Sscanf(val, "%f", &f)
		return f
	default:
		return 0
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
