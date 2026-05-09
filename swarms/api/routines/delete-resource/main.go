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

// =========================================================================
// RoutineContext
// =========================================================================

type RoutineContext struct {
	Body             json.RawMessage     `json:"body"`
	Method           string              `json:"method"`
	Path             string              `json:"path"`
	QueryParams      map[string][]string `json:"queryParams"`
	Headers          map[string][]string `json:"headers"`
	Cookies          map[string]string   `json:"cookies"`
	ClientIP         string              `json:"clientIP"`
	WorkingDirectory string              `json:"workingDirectory"`
	ApiRootDirectory string              `json:"apiRootDirectory"`
	RequestId        string              `json:"requestId"`
	AgentId          string              `json:"agentId,omitempty"`
	PathParams       map[string]string   `json:"pathParams"`
	Metadata         map[string]any      `json:"metadata"`
	IsInternal       bool                `json:"isInternal"`
}

type Request struct {
	Id string `json:"id"`
}

type ExecuteQueryRequest struct {
	Query    string `json:"query,omitempty"`
	Params   []any  `json:"params,omitempty"`
	Action   string `json:"action"`
	Database string `json:"database,omitempty"`
}

type QueryResponse struct {
	Rows     []map[string]any `json:"rows,omitempty"`
	RowCount int              `json:"rowCount,omitempty"`
	Error    string           `json:"error,omitempty"`
	Code     string           `json:"code,omitempty"`
}

const (
	routinePath  = "/hackathon/api/delete-resource"
	databaseName = "hackathon"
)

func main() {
	var ctx RoutineContext
	if err := json.NewDecoder(os.Stdin).Decode(&ctx); err != nil {
		outputError("Failed to parse request context: "+err.Error(), 400)
		return
	}

	var req Request
	if len(ctx.Body) > 0 && string(ctx.Body) != "null" {
		if err := json.Unmarshal(ctx.Body, &req); err != nil {
			outputError("failed to parse request body: "+err.Error(), 400)
			return
		}
	}
	// Allow id in query / path as a convenience.
	if req.Id == "" {
		if vs, ok := ctx.QueryParams["id"]; ok && len(vs) > 0 {
			req.Id = vs[0]
		}
	}
	if req.Id == "" {
		if v, ok := ctx.PathParams["id"]; ok {
			req.Id = v
		}
	}

	logInfo(ctx, "routine_start", map[string]any{"id": req.Id})
	startTime := time.Now()

	if req.Id == "" {
		outputError("id is required", 400)
		return
	}

	// Soft-delete with explicit guards on missing / already-deleted rows.
	// The query returns:
	//   * the row id+deleted_at when the soft-delete actually happened
	//   * an existing deleted_at when the row was already soft-deleted
	//     (we surface that as 409)
	//   * no rows when the id doesn't exist (we surface that as 404)
	query := `
		WITH target AS (
			SELECT id, deleted_at FROM resources WHERE id = $1
		),
		updated AS (
			UPDATE resources
			SET deleted_at = now(), updated_at = now()
			WHERE id = $1 AND deleted_at IS NULL
			RETURNING id, deleted_at
		)
		SELECT
			t.id AS id,
			t.deleted_at AS prior_deleted_at,
			u.deleted_at AS new_deleted_at
		FROM target t
		LEFT JOIN updated u ON u.id = t.id
	`

	respBody, err := callExecuteQuery(ctx, ExecuteQueryRequest{
		Action:   "query",
		Database: databaseName,
		Query:    query,
		Params:   []any{req.Id},
	})
	if err != nil {
		logError(ctx, "delete_failed", map[string]any{"error": err.Error()})
		outputError("delete failed: "+err.Error(), 500)
		return
	}

	var qr QueryResponse
	if err := json.Unmarshal(respBody, &qr); err != nil {
		outputError("failed to parse delete response: "+err.Error(), 500)
		return
	}
	if qr.Error != "" {
		logError(ctx, "delete_error", map[string]any{"error": qr.Error, "code": qr.Code})
		outputError("delete error: "+qr.Error, 500)
		return
	}

	if len(qr.Rows) == 0 {
		outputError("resource not found", 404)
		return
	}

	row := qr.Rows[0]
	newDeletedAt := stringOrNil(row["new_deleted_at"])
	priorDeletedAt := stringOrNil(row["prior_deleted_at"])

	if newDeletedAt == "" {
		// Row exists but UPDATE didn't fire — already soft-deleted.
		logInfo(ctx, "delete_conflict", map[string]any{
			"id":             req.Id,
			"priorDeletedAt": priorDeletedAt,
		})
		writeJSONStatus(map[string]any{
			"error":      "resource is already soft-deleted",
			"id":         req.Id,
			"deleted_at": priorDeletedAt,
		}, 409)
		return
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"id":         req.Id,
		"deleted_at": newDeletedAt,
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	writeJSON(map[string]any{
		"deleted_resource_id": req.Id,
		"deleted_at":          newDeletedAt,
	}, 200)
}

// stringOrNil returns the string value or "" if nil/empty.
func stringOrNil(v any) string {
	if v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	return fmt.Sprintf("%v", v)
}

// =========================================================================
// HTTP / output / logging
// =========================================================================

func writeJSON(data any, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json":       data,
		"_statusCode": status,
	})
}

func writeJSONStatus(data any, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json":       data,
		"_statusCode": status,
	})
}

func outputError(msg string, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json":       map[string]any{"error": msg},
		"_statusCode": status,
	})
}

func callExecuteQuery(ctx RoutineContext, eqReq ExecuteQueryRequest) ([]byte, error) {
	body, err := json.Marshal(eqReq)
	if err != nil {
		return nil, fmt.Errorf("marshal execute-query request: %v", err)
	}
	httpReq, err := http.NewRequest("POST",
		"http://localhost:4808/webapp-core/database/execute-query",
		bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("new request: %v", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")
	if ctx.RequestId != "" {
		httpReq.Header.Set("X-Internal-Request-Id", ctx.RequestId)
	}
	resp, err := http.DefaultClient.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("call execute-query: %v", err)
	}
	defer resp.Body.Close()
	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read response: %v", err)
	}
	return respBody, nil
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
