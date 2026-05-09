package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"
)

const routinePath = "/hackathon/api/list-admins"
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

// AdminEntry is one row in the response list.
type AdminEntry struct {
	UserId       string  `json:"user_id"`
	Email        string  `json:"email"`
	AddedByEmail *string `json:"added_by_email"` // null for the bootstrap admin
	CreatedAt    string  `json:"created_at"`
}

// Response shape: {"admins": [...]}.
type Response struct {
	Admins []AdminEntry `json:"admins"`
}

// QueryResult mirrors the shape returned by /webapp-core/database/execute-query.
type QueryResult struct {
	Rows     []map[string]any `json:"rows"`
	RowCount int              `json:"rowCount"`
	Error    string           `json:"error,omitempty"`
	Code     string           `json:"code,omitempty"`
}

// LogEvent is the wire shape for /_logs.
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

	logInfo(ctx, "routine_start", map[string]any{"method": ctx.Method})
	startTime := time.Now()

	// admin-required middleware has already gated us; routine does not re-check auth.

	queryResp, err := executeQuery(ctx, map[string]any{
		"action": "query",
		"query": `SELECT a.user_id,
		                a.email,
		                u.email AS added_by_email,
		                a.created_at
		           FROM admin_users a
		           LEFT JOIN users u ON u.id = a.added_by_user_id
		          WHERE a.is_active = true
		          ORDER BY a.created_at ASC`,
		"params": []any{},
	})
	if err != nil {
		logError(ctx, "query_failed", map[string]any{"error": err.Error()})
		outputError("Failed to list admins: "+err.Error(), 500)
		return
	}

	var qr QueryResult
	if err := json.Unmarshal(queryResp, &qr); err != nil {
		logError(ctx, "parse_query_result_failed", map[string]any{"error": err.Error()})
		outputError("Failed to parse query result: "+err.Error(), 500)
		return
	}
	if qr.Error != "" {
		logError(ctx, "query_error", map[string]any{"error": qr.Error, "code": qr.Code})
		outputError("Database error: "+qr.Error, 500)
		return
	}

	admins := make([]AdminEntry, 0, len(qr.Rows))
	for _, row := range qr.Rows {
		admins = append(admins, AdminEntry{
			UserId:       toString(row["user_id"]),
			Email:        toString(row["email"]),
			AddedByEmail: toNullableString(row["added_by_email"]),
			CreatedAt:    toString(row["created_at"]),
		})
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"count":      len(admins),
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	outputJSON(Response{Admins: admins}, 200)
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

func toNullableString(v any) *string {
	if v == nil {
		return nil
	}
	s := toString(v)
	if s == "" {
		return nil
	}
	return &s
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
