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

const routinePath = "/hackathon/api/get-startup"
const database = "hackathon"
const appName = "hackathon"

// ============================================================================
// Request / Response
// ============================================================================

type Request struct {
	Id   string `json:"id"`
	Slug string `json:"slug"`
}

type Response struct {
	Startup       map[string]any `json:"startup"`
	ClaimCount    int            `json:"claim_count"`
	IsClaimedByMe bool           `json:"is_claimed_by_me"`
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

	var req Request
	if len(ctx.Body) > 0 && string(ctx.Body) != "null" {
		if err := json.Unmarshal(ctx.Body, &req); err != nil {
			outputError("Failed to parse request body: "+err.Error(), 400)
			return
		}
	}

	logInfo(ctx, "routine_start", map[string]any{"method": ctx.Method})
	startTime := time.Now()

	hasId := req.Id != ""
	hasSlug := req.Slug != ""
	if hasId == hasSlug {
		outputError("provide exactly one of id or slug", 400)
		return
	}

	// Optional session lookup — non-fatal. Used only to compute is_claimed_by_me.
	userId := ""
	if sessionToken := ctx.Cookies["session"]; sessionToken != "" {
		uid, _, err := lookupSession(ctx, sessionToken)
		if err != nil {
			logDebug(ctx, "session_lookup_warning", map[string]any{"error": err.Error()})
		}
		userId = uid
	}

	// Fetch startup row.
	var (
		row map[string]any
		err error
	)
	if hasId {
		row, err = fetchStartupBy(ctx, "id", req.Id)
	} else {
		row, err = fetchStartupBy(ctx, "slug", req.Slug)
	}
	if err != nil {
		logError(ctx, "startup_fetch_failed", map[string]any{"error": err.Error()})
		outputError("Failed to fetch startup: "+err.Error(), 500)
		return
	}
	if row == nil {
		outputError("startup not found", 404)
		return
	}

	startupId := rowString(row, "id")

	// Active (not revoked) claim count.
	claimCount, err := fetchActiveClaimCount(ctx, startupId)
	if err != nil {
		logError(ctx, "claim_count_failed", map[string]any{"error": err.Error()})
		outputError("Failed to count claims: "+err.Error(), 500)
		return
	}

	// is_claimed_by_me — only if authenticated.
	isMine := false
	if userId != "" {
		mine, err := userHasActiveClaim(ctx, startupId, userId)
		if err != nil {
			logError(ctx, "mine_check_failed", map[string]any{"error": err.Error()})
			outputError("Failed to check ownership: "+err.Error(), 500)
			return
		}
		isMine = mine
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"startupId":     startupId,
		"claimCount":    claimCount,
		"isClaimedByMe": isMine,
		"durationMs":    time.Since(startTime).Milliseconds(),
	})

	outputJSON(Response{
		Startup:       rowToStartup(row),
		ClaimCount:    claimCount,
		IsClaimedByMe: isMine,
	}, 200)
}

// ============================================================================
// DB helpers
// ============================================================================

func fetchStartupBy(ctx RoutineContext, column, value string) (map[string]any, error) {
	q := startupSelectColumns + " FROM startups WHERE " + column + " = $1 LIMIT 1"
	resp, err := runQuery(ctx, q, []any{value})
	if err != nil {
		return nil, err
	}
	if len(resp.Rows) == 0 {
		return nil, nil
	}
	return resp.Rows[0], nil
}

func fetchActiveClaimCount(ctx RoutineContext, startupId string) (int, error) {
	resp, err := runQuery(ctx,
		`SELECT COUNT(*) AS n FROM startup_owner_claims
		  WHERE startup_id = $1 AND revoked_at IS NULL`,
		[]any{startupId})
	if err != nil {
		return 0, err
	}
	if len(resp.Rows) == 0 {
		return 0, nil
	}
	return rowInt(resp.Rows[0], "n"), nil
}

func userHasActiveClaim(ctx RoutineContext, startupId, userId string) (bool, error) {
	resp, err := runQuery(ctx,
		`SELECT 1 FROM startup_owner_claims
		  WHERE startup_id = $1 AND user_id = $2 AND revoked_at IS NULL
		  LIMIT 1`,
		[]any{startupId, userId})
	if err != nil {
		return false, err
	}
	return len(resp.Rows) > 0, nil
}

// ============================================================================
// Auth helper
// ============================================================================

func lookupSession(ctx RoutineContext, sessionToken string) (string, string, error) {
	reqBody := ValidateSessionRequest{
		Action: "validate", SessionToken: sessionToken, AppName: appName,
	}
	respBytes, err := callInternalAPI(ctx, "/webapp-core/auth/validate-session", reqBody)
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
// Startup column list and row → JSON mapping (shared shape)
// ============================================================================

const startupSelectColumns = `SELECT
  id, slug, name,
  description,
  website, linkedin_url,
  address, street, city, state, postal_code, lat, lng, lat_lng_precision,
  stage, employees, sector,
  founded_year, is_hiring, job_postings_url, logo_url,
  photo_gallery, tags,
  programs_attended,
  employees_count, open_positions_count,
  funding_total_usd, funding_last_round_series, funding_last_round_year,
  company_status, status_note,
  verification_status, source,
  created_at, updated_at`

func rowToStartup(row map[string]any) map[string]any {
	return map[string]any{
		"id":                        rowAny(row, "id"),
		"slug":                      rowAny(row, "slug"),
		"name":                      rowAny(row, "name"),
		"description":               rowAny(row, "description"),
		"website":                   rowAny(row, "website"),
		"linkedin_url":              rowAny(row, "linkedin_url"),
		"address":                   rowAny(row, "address"),
		"street":                    rowAny(row, "street"),
		"city":                      rowAny(row, "city"),
		"state":                     rowAny(row, "state"),
		"postal_code":               rowAny(row, "postal_code"),
		"lat":                       rowAny(row, "lat"),
		"lng":                       rowAny(row, "lng"),
		"lat_lng_precision":         rowAny(row, "lat_lng_precision"),
		"stage":                     rowAny(row, "stage"),
		"employees":                 rowAny(row, "employees"),
		"sector":                    rowAny(row, "sector"),
		"founded_year":              rowAny(row, "founded_year"),
		"is_hiring":                 rowAny(row, "is_hiring"),
		"job_postings_url":          rowAny(row, "job_postings_url"),
		"logo_url":                  rowAny(row, "logo_url"),
		"photo_gallery":             rowArrayOrEmpty(row, "photo_gallery"),
		"tags":                      rowArrayOrEmpty(row, "tags"),
		"programs_attended":         rowJSONOrEmpty(row, "programs_attended"),
		"employees_count":           rowAny(row, "employees_count"),
		"open_positions_count":      rowAny(row, "open_positions_count"),
		"funding_total_usd":         rowAny(row, "funding_total_usd"),
		"funding_last_round_series": rowAny(row, "funding_last_round_series"),
		"funding_last_round_year":   rowAny(row, "funding_last_round_year"),
		"company_status":            rowAny(row, "company_status"),
		"status_note":               rowAny(row, "status_note"),
		"verification_status":       rowAny(row, "verification_status"),
		"source":                    rowAny(row, "source"),
		"created_at":                rowAny(row, "created_at"),
		"updated_at":                rowAny(row, "updated_at"),
	}
}

func rowAny(row map[string]any, k string) any {
	v, ok := row[k]
	if !ok {
		return nil
	}
	return v
}

func rowString(row map[string]any, k string) string {
	v, ok := row[k]
	if !ok || v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	return fmt.Sprintf("%v", v)
}

func rowInt(row map[string]any, k string) int {
	v, ok := row[k]
	if !ok || v == nil {
		return 0
	}
	switch n := v.(type) {
	case int:
		return n
	case int64:
		return int(n)
	case float64:
		return int(n)
	case string:
		var i int
		fmt.Sscanf(n, "%d", &i)
		return i
	}
	return 0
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

// ============================================================================
// DB / HTTP / output / logging plumbing
// ============================================================================

func runQuery(ctx RoutineContext, query string, params []any) (*ExecuteQueryResponse, error) {
	respBytes, err := callInternalAPI(ctx, "/webapp-core/database/execute-query",
		ExecuteQueryRequest{Database: database, Query: query, Params: params, Action: "query"})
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
func logDebug(ctx RoutineContext, t string, d map[string]any) { writeLog(ctx, "debug", t, d) }
