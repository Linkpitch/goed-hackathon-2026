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

// ============================================================================
// Context, DB, auth types
// ============================================================================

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
	AgentId          string              `json:"agentId"`
	PathParams       map[string]string   `json:"pathParams"`
	Metadata         map[string]any      `json:"metadata"`
	IsInternal       bool                `json:"isInternal"`
	ProjectName      string              `json:"projectName"`
	ProjectDirectory string              `json:"projectDirectory"`
	Environment      string              `json:"environment"`
}

type ExecuteQueryRequest struct {
	Database string `json:"database"`
	Query    string `json:"query"`
	Params   []any  `json:"params"`
	Action   string `json:"action"`
}
type ExecuteQueryResponse struct {
	Rows     []map[string]any `json:"rows"`
	RowCount int              `json:"rowCount"`
	Error    string           `json:"error,omitempty"`
}
type ValidateSessionRequest struct {
	Action       string `json:"action"`
	SessionToken string `json:"sessionToken"`
	AppName      string `json:"appName"`
}
type ValidateSessionResponse struct {
	Valid     bool   `json:"valid"`
	UserId    string `json:"userId"`
	UserEmail string `json:"userEmail"`
	Error     string `json:"error,omitempty"`
}

const routinePath = "/hackathon/api/list-my-startups"
const database = "hackathon"
const appName = "hackathon"

// ============================================================================
// Response shape
// ============================================================================

type Item struct {
	Startup   map[string]any `json:"startup"`
	IsPrimary bool           `json:"is_primary"`
	ClaimedAt any            `json:"claimed_at"`
}

type Response struct {
	Items []Item `json:"items"`
}

// ============================================================================
// main
// ============================================================================

func main() {
	var ctx RoutineContext
	if err := json.NewDecoder(os.Stdin).Decode(&ctx); err != nil {
		outputError("Failed to parse request context: "+err.Error(), 400)
		return
	}

	logInfo(ctx, "routine_start", map[string]any{"method": ctx.Method})
	startTime := time.Now()

	// Auth.
	sessionToken := ctx.Cookies["session"]
	if sessionToken == "" {
		outputError("unauthorized", 401)
		return
	}
	userId, _, err := lookupSession(ctx, sessionToken)
	if err != nil {
		logError(ctx, "session_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to validate session: "+err.Error(), 500)
		return
	}
	if userId == "" {
		outputError("unauthorized", 401)
		return
	}

	// Join active claims to startups for the calling user.
	q := `SELECT
        c.is_primary,
        c.claimed_at,
        ` + startupColumnList("s.") + `
      FROM startup_owner_claims c
      JOIN startups s ON s.id = c.startup_id
      WHERE c.user_id = $1 AND c.revoked_at IS NULL
      ORDER BY c.claimed_at DESC`
	resp, err := runQuery(ctx, q, []any{userId})
	if err != nil {
		logError(ctx, "list_failed", map[string]any{"error": err.Error()})
		outputError("Failed to list claims: "+err.Error(), 500)
		return
	}

	items := make([]Item, 0, len(resp.Rows))
	for _, row := range resp.Rows {
		items = append(items, Item{
			Startup:   rowToStartup(row),
			IsPrimary: boolFromAny(row["is_primary"]),
			ClaimedAt: row["claimed_at"],
		})
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"userId":     userId,
		"count":      len(items),
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	outputJSON(Response{Items: items}, 200)
}

// ============================================================================
// Auth helper
// ============================================================================

func lookupSession(ctx RoutineContext, sessionToken string) (string, string, error) {
	respBytes, err := callInternalAPI(ctx, "/webapp-core/auth/validate-session",
		ValidateSessionRequest{Action: "validate", SessionToken: sessionToken, AppName: appName})
	if err != nil {
		return "", "", err
	}
	var resp ValidateSessionResponse
	if err := json.Unmarshal(respBytes, &resp); err != nil {
		return "", "", fmt.Errorf("parse validate-session: %w", err)
	}
	if resp.Error != "" {
		return "", "", fmt.Errorf("validate-session: %s", resp.Error)
	}
	if !resp.Valid {
		return "", "", nil
	}
	return resp.UserId, resp.UserEmail, nil
}

// ============================================================================
// Startup column list & row → JSON mapping
// ============================================================================

// startupColumnList renders the list of startup columns optionally prefixed
// (e.g. "s." for "s.id, s.slug, ..."). The columns are aliased to bare names
// so rowToStartup works unchanged.
func startupColumnList(prefix string) string {
	cols := []string{
		"id", "slug", "name",
		"description",
		"website", "linkedin_url",
		"address", "street", "city", "state", "lat", "lng", "lat_lng_precision",
		"stage", "employees", "sector",
		"founded_year", "is_hiring", "job_postings_url", "logo_url",
		"photo_gallery", "tags",
		"programs_attended",
		"employees_count", "open_positions_count",
		"funding_total_usd", "funding_last_round_series", "funding_last_round_year",
		"company_status", "status_note",
		"verification_status", "source",
		"created_at", "updated_at",
	}
	out := ""
	for i, c := range cols {
		if i > 0 {
			out += ", "
		}
		// Alias to bare column name for rowToStartup.
		if prefix == "" {
			out += c
		} else {
			out += prefix + c + " AS " + c
		}
	}
	return out
}

func rowToStartup(row map[string]any) map[string]any {
	return map[string]any{
		// Identity
		"id":   rowAny(row, "id"),
		"slug": rowAny(row, "slug"),
		"name": rowAny(row, "name"),

		// Description
		"description": rowAny(row, "description"),

		// Web links
		"website":      rowAny(row, "website"),
		"linkedin_url": rowAny(row, "linkedin_url"),

		// Address
		"address":           rowAny(row, "address"),
		"street":            rowAny(row, "street"),
		"city":              rowAny(row, "city"),
		"state":             rowAny(row, "state"),
		"lat":               rowAny(row, "lat"),
		"lng":               rowAny(row, "lng"),
		"lat_lng_precision": rowAny(row, "lat_lng_precision"),

		// Classification
		"stage":     rowAny(row, "stage"),
		"employees": rowAny(row, "employees"),
		"sector":    rowAny(row, "sector"),

		// Brief / placeholder profile fields
		"founded_year":     rowAny(row, "founded_year"),
		"is_hiring":        rowAny(row, "is_hiring"),
		"job_postings_url": rowAny(row, "job_postings_url"),
		"logo_url":         rowAny(row, "logo_url"),
		"photo_gallery":    rowArrayOrEmpty(row, "photo_gallery"),
		"tags":             rowArrayOrEmpty(row, "tags"),

		// Programs / cross-links
		"programs_attended": rowJSONOrEmpty(row, "programs_attended"),

		// Enrichment
		"employees_count":      rowAny(row, "employees_count"),
		"open_positions_count": rowAny(row, "open_positions_count"),

		// Funding panel
		"funding_total_usd":         rowAny(row, "funding_total_usd"),
		"funding_last_round_series": rowAny(row, "funding_last_round_series"),
		"funding_last_round_year":   rowAny(row, "funding_last_round_year"),

		// Lifecycle
		"company_status": rowAny(row, "company_status"),
		"status_note":    rowAny(row, "status_note"),

		// Provenance / verification
		"verification_status": rowAny(row, "verification_status"),
		"source":              rowAny(row, "source"),

		// Timestamps
		"created_at": rowAny(row, "created_at"),
		"updated_at": rowAny(row, "updated_at"),
	}
}

func rowAny(row map[string]any, k string) any {
	v, ok := row[k]
	if !ok {
		return nil
	}
	return v
}

func rowArrayOrEmpty(row map[string]any, k string) []any {
	v, ok := row[k]
	if !ok || v == nil {
		return []any{}
	}
	if arr, ok := v.([]any); ok {
		return arr
	}
	return []any{}
}

func rowJSONOrEmpty(row map[string]any, k string) any {
	v, ok := row[k]
	if !ok || v == nil {
		return []any{}
	}
	return v
}

func boolFromAny(v any) bool {
	if v == nil {
		return false
	}
	if b, ok := v.(bool); ok {
		return b
	}
	return false
}

// ============================================================================
// DB / HTTP / output / logging plumbing
// ============================================================================

func runQuery(ctx RoutineContext, q string, params []any) (*ExecuteQueryResponse, error) {
	respBytes, err := callInternalAPI(ctx, "/webapp-core/database/execute-query",
		ExecuteQueryRequest{Database: database, Query: q, Params: params, Action: "query"})
	if err != nil {
		return nil, err
	}
	var resp ExecuteQueryResponse
	if err := json.Unmarshal(respBytes, &resp); err != nil {
		return nil, fmt.Errorf("parse query response: %w", err)
	}
	if resp.Error != "" {
		return nil, fmt.Errorf("query error: %s", resp.Error)
	}
	return &resp, nil
}

func callInternalAPI(ctx RoutineContext, path string, payload any) ([]byte, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("marshal: %w", err)
	}
	req, err := http.NewRequest("POST", "http://localhost:4808"+path, bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("new request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if ctx.RequestId != "" {
		req.Header.Set("X-Internal-Request-Id", ctx.RequestId)
	}
	if ctx.WorkingDirectory != "" {
		req.Header.Set("X-Working-Directory", ctx.WorkingDirectory)
	}
	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("call %s: %w", path, err)
	}
	defer resp.Body.Close()
	respBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("read response: %w", err)
	}
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("%s -> %d: %s", path, resp.StatusCode, string(respBytes))
	}
	return respBytes, nil
}

func outputJSON(data any, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{"_json": data, "_statusCode": status})
}
func outputError(msg string, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json": map[string]any{"error": msg}, "_statusCode": status,
	})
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

func writeLog(ctx RoutineContext, level, t string, d map[string]any) {
	body, err := json.Marshal(LogEvent{
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		Level:     level, Type: t, RequestId: ctx.RequestId, AgentId: ctx.AgentId,
		Routine: routinePath, Data: d,
	})
	if err != nil {
		return
	}
	rid := ctx.RequestId
	go func() {
		req, err := http.NewRequest("POST", "http://localhost:4808/_logs", bytes.NewReader(body))
		if err != nil {
			return
		}
		req.Header.Set("Content-Type", "application/json")
		if rid != "" {
			req.Header.Set("X-Internal-Request-Id", rid)
		}
		c := &http.Client{Timeout: 2 * time.Second}
		resp, err := c.Do(req)
		if err != nil {
			return
		}
		io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
	}()
	time.Sleep(3 * time.Millisecond)
}
func logInfo(ctx RoutineContext, t string, d map[string]any)  { writeLog(ctx, "info", t, d) }
func logError(ctx RoutineContext, t string, d map[string]any) { writeLog(ctx, "error", t, d) }
