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
	Rows         []map[string]any `json:"rows"`
	RowCount     int              `json:"rowCount"`
	RowsAffected int64            `json:"rowsAffected"`
	Error        string           `json:"error,omitempty"`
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

const routinePath = "/hackathon/api/update-startup"
const database = "hackathon"
const appName = "hackathon"

// ============================================================================
// Closed enums
// ============================================================================

var sectorEnum = map[string]bool{
	"b2b-software": true, "bio-medtech": true, "consumer": true,
	"energy": true, "fintech": true, "marketplaces": true, "security": true,
}
var stageEnum = map[string]bool{
	"bootstrapped": true, "pre-seed": true, "seed": true,
	"series-a": true, "series-b": true, "series-c": true, "series-d-plus": true,
}
var employeesEnum = map[string]bool{
	"2-10": true, "11-50": true, "51-200": true,
	"201-500": true, "501-1000": true, "1000-5000": true,
}
var latLngPrecisionEnum = map[string]bool{
	"city-jittered": true, "state-fallback": true,
}
var verificationEnum = map[string]bool{
	"imported": true, "scraped": true, "verified": true,
}
var fundingLastRoundSeriesEnum = map[string]bool{
	"Bootstrapped": true, "Pre-seed": true, "Seed": true,
	"Series A": true, "Series B": true, "Series C": true,
	"Series D": true, "Series E+": true, "Acquired": true,
}

// ============================================================================
// Field whitelist for owner edits.
//
// Each entry: (column name) → (sqlType for casts when needed). Empty sqlType
// means use the value as-is.
// ============================================================================

type fieldKind int

const (
	kindString fieldKind = iota
	kindStringEnum
	kindInt
	kindBool
	kindFloat
	kindStringArray
	kindJSONB
)

type fieldSpec struct {
	col   string    // sql column name
	kind  fieldKind // value kind
	enum  map[string]bool
	cast  string // optional sql cast (e.g. startup_sector)
}

// Map from API key (snake_case) → fieldSpec.
//
// Owner-editable fields only. Excluded by design:
//   - id, slug, created_at, updated_at  (managed by the system)
//   - verification_status, source       (provenance ladder, system-managed)
//   - programs_attended                 (denormalised cross-link, not owner-edit)
//   - company_status, status_note       (admin/curation territory — a founder
//                                        should not self-mark as acquired/shutdown
//                                        via the public update endpoint)
var writableFields = map[string]fieldSpec{
	"name":                      {col: "name", kind: kindString},
	"description":               {col: "description", kind: kindString},
	"website":                   {col: "website", kind: kindString},
	"linkedin_url":              {col: "linkedin_url", kind: kindString},
	"address":                   {col: "address", kind: kindString},
	"street":                    {col: "street", kind: kindString},
	"city":                      {col: "city", kind: kindString},
	"state":                     {col: "state", kind: kindString},
	"postal_code":               {col: "postal_code", kind: kindString},
	"lat":                       {col: "lat", kind: kindFloat},
	"lng":                       {col: "lng", kind: kindFloat},
	"lat_lng_precision":         {col: "lat_lng_precision", kind: kindStringEnum, enum: latLngPrecisionEnum, cast: "startup_lat_lng_precision"},
	"stage":                     {col: "stage", kind: kindStringEnum, enum: stageEnum, cast: "startup_stage"},
	"employees":                 {col: "employees", kind: kindStringEnum, enum: employeesEnum, cast: "startup_employees"},
	"sector":                    {col: "sector", kind: kindStringEnum, enum: sectorEnum, cast: "startup_sector"},
	"founded_year":              {col: "founded_year", kind: kindInt},
	"is_hiring":                 {col: "is_hiring", kind: kindBool},
	"job_postings_url":          {col: "job_postings_url", kind: kindString},
	"logo_url":                  {col: "logo_url", kind: kindString},
	"photo_gallery":             {col: "photo_gallery", kind: kindStringArray},
	"tags":                      {col: "tags", kind: kindStringArray},
	"employees_count":           {col: "employees_count", kind: kindInt},
	"open_positions_count":      {col: "open_positions_count", kind: kindInt},
	"funding_total_usd":         {col: "funding_total_usd", kind: kindInt},
	"funding_last_round_series": {col: "funding_last_round_series", kind: kindStringEnum, enum: fundingLastRoundSeriesEnum, cast: "startup_funding_last_round_series"},
	"funding_last_round_year":   {col: "funding_last_round_year", kind: kindInt},
}

// ============================================================================
// Request / Response
// ============================================================================

type Response struct {
	Startup map[string]any `json:"startup"`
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

	// Parse body as a generic map so we can iterate the supplied fields.
	var raw map[string]any
	if len(ctx.Body) > 0 && string(ctx.Body) != "null" {
		if err := json.Unmarshal(ctx.Body, &raw); err != nil {
			outputError("Failed to parse request body: "+err.Error(), 400)
			return
		}
	}
	if raw == nil {
		raw = map[string]any{}
	}

	logInfo(ctx, "routine_start", map[string]any{"method": ctx.Method})
	startTime := time.Now()

	// id required.
	idVal, _ := raw["id"].(string)
	idVal = strings.TrimSpace(idVal)
	if idVal == "" {
		outputError("id is required", 400)
		return
	}
	delete(raw, "id")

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

	// Verify the startup exists. 404 if not — even before the claim check, so
	// the error surfaces correctly to clients passing a stale id.
	exists, currentVerification, err := fetchStartupVerification(ctx, idVal)
	if err != nil {
		logError(ctx, "fetch_verification_failed", map[string]any{"error": err.Error()})
		outputError("Failed to load startup: "+err.Error(), 500)
		return
	}
	if !exists {
		outputError("startup not found", 404)
		return
	}

	// Owner check: caller must hold an active (non-revoked) claim on this startup.
	hasClaim, err := userHasActiveClaim(ctx, idVal, userId)
	if err != nil {
		logError(ctx, "claim_check_failed", map[string]any{"error": err.Error()})
		outputError("Failed to verify ownership: "+err.Error(), 500)
		return
	}
	if !hasClaim {
		outputError("forbidden: no active owner claim on this startup", 403)
		return
	}

	// Build SET clauses.
	setClauses := []string{}
	params := []any{}
	idx := 1
	addParam := func(v any) string {
		params = append(params, v)
		s := fmt.Sprintf("$%d", idx)
		idx++
		return s
	}

	// Track which fields the owner touched (for the routine_complete log line).
	touchedFields := []string{}

	for key, val := range raw {
		spec, ok := writableFields[key]
		if !ok {
			outputError(fmt.Sprintf("field %q is not editable", key), 400)
			return
		}

		converted, err := convertField(key, spec, val)
		if err != nil {
			outputError(err.Error(), 400)
			return
		}

		ph := addParam(converted)
		if spec.cast != "" && converted != nil {
			ph = ph + "::" + spec.cast
		}
		setClauses = append(setClauses, fmt.Sprintf("%s = %s", spec.col, ph))
		touchedFields = append(touchedFields, key)
	}

	if len(setClauses) == 0 {
		outputError("no editable fields supplied", 400)
		return
	}

	// Verification ladder bump: imported/scraped → verified.
	if currentVerification == "imported" || currentVerification == "scraped" {
		setClauses = append(setClauses, "verification_status = 'verified'")
	}
	if !verificationEnum[currentVerification] {
		// Defensive: if the column held something unexpected, leave it alone.
	}

	setClauses = append(setClauses, "updated_at = now()")

	// WHERE id = $N
	idPh := addParam(idVal)

	updateSQL := "UPDATE startups SET " + strings.Join(setClauses, ", ") + " WHERE id = " + idPh

	resp, err := runExecute(ctx, updateSQL, params)
	if err != nil {
		logError(ctx, "update_failed", map[string]any{"error": err.Error()})
		outputError("Failed to update startup: "+err.Error(), 500)
		return
	}
	if resp.RowsAffected == 0 {
		outputError("startup not found", 404)
		return
	}

	// Read back.
	row, err := fetchStartupById(ctx, idVal)
	if err != nil {
		logError(ctx, "post_update_fetch_failed", map[string]any{"error": err.Error()})
		outputError("Updated but failed to read back: "+err.Error(), 500)
		return
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"id":         idVal,
		"userId":     userId,
		"fields":     touchedFields,
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	outputJSON(Response{Startup: rowToStartup(row)}, 200)
}

// ============================================================================
// Field conversion
// ============================================================================

func convertField(key string, spec fieldSpec, raw any) (any, error) {
	if raw == nil {
		// JSON null → SQL NULL. Allowed for nullable columns; the schema-level
		// constraints will reject NULL where not allowed.
		return nil, nil
	}

	switch spec.kind {
	case kindString:
		s, ok := raw.(string)
		if !ok {
			return nil, fmt.Errorf("field %q must be a string", key)
		}
		if s == "" {
			return nil, nil
		}
		return s, nil

	case kindStringEnum:
		s, ok := raw.(string)
		if !ok {
			return nil, fmt.Errorf("field %q must be a string", key)
		}
		if s == "" {
			return nil, nil
		}
		if !spec.enum[s] {
			return nil, fmt.Errorf("invalid value %q for %s", s, key)
		}
		return s, nil

	case kindInt:
		switch n := raw.(type) {
		case float64:
			i := int64(n)
			if key == "founded_year" && (i < 1900 || i > 2030) {
				return nil, fmt.Errorf("founded_year must be between 1900 and 2030")
			}
			if key == "funding_last_round_year" && (i < 1900 || i > 2030) {
				return nil, fmt.Errorf("funding_last_round_year must be between 1900 and 2030")
			}
			if key == "employees_count" && i < 1 {
				return nil, fmt.Errorf("employees_count must be >= 1")
			}
			if key == "open_positions_count" && i < 0 {
				return nil, fmt.Errorf("open_positions_count must be >= 0")
			}
			if key == "funding_total_usd" && i < 0 {
				return nil, fmt.Errorf("%s must be >= 0", key)
			}
			return i, nil
		case int:
			return int64(n), nil
		case int64:
			return n, nil
		}
		return nil, fmt.Errorf("field %q must be an integer", key)

	case kindBool:
		b, ok := raw.(bool)
		if !ok {
			return nil, fmt.Errorf("field %q must be a boolean", key)
		}
		return b, nil

	case kindFloat:
		switch n := raw.(type) {
		case float64:
			return n, nil
		case int:
			return float64(n), nil
		}
		return nil, fmt.Errorf("field %q must be a number", key)

	case kindStringArray:
		arr, ok := raw.([]any)
		if !ok {
			return nil, fmt.Errorf("field %q must be a string array", key)
		}
		out := make([]string, 0, len(arr))
		for _, v := range arr {
			s, ok := v.(string)
			if !ok {
				return nil, fmt.Errorf("field %q must contain only strings", key)
			}
			out = append(out, s)
		}
		return out, nil

	case kindJSONB:
		// Marshal to JSON string; let Postgres cast as needed.
		b, err := json.Marshal(raw)
		if err != nil {
			return nil, fmt.Errorf("field %q: %w", key, err)
		}
		return string(b), nil
	}
	return nil, fmt.Errorf("unsupported field kind for %q", key)
}

// ============================================================================
// DB helpers
// ============================================================================

func fetchStartupVerification(ctx RoutineContext, id string) (bool, string, error) {
	resp, err := runQuery(ctx, `SELECT verification_status FROM startups WHERE id = $1 LIMIT 1`, []any{id})
	if err != nil {
		return false, "", err
	}
	if len(resp.Rows) == 0 {
		return false, "", nil
	}
	return true, rowString(resp.Rows[0], "verification_status"), nil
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

func fetchStartupById(ctx RoutineContext, id string) (map[string]any, error) {
	resp, err := runQuery(ctx, startupSelectColumns+" FROM startups WHERE id = $1 LIMIT 1", []any{id})
	if err != nil {
		return nil, err
	}
	if len(resp.Rows) == 0 {
		return nil, nil
	}
	return resp.Rows[0], nil
}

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

func runExecute(ctx RoutineContext, q string, params []any) (*ExecuteQueryResponse, error) {
	respBytes, err := callInternalAPI(ctx, "/webapp-core/database/execute-query",
		ExecuteQueryRequest{Database: database, Query: q, Params: params, Action: "execute"})
	if err != nil {
		return nil, err
	}
	var resp ExecuteQueryResponse
	if err := json.Unmarshal(respBytes, &resp); err != nil {
		return nil, fmt.Errorf("parse execute response: %w", err)
	}
	if resp.Error != "" {
		return nil, fmt.Errorf("query error: %s", resp.Error)
	}
	return &resp, nil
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
	if row == nil {
		return nil
	}
	return map[string]any{
		"id": rowAny(row, "id"), "slug": rowAny(row, "slug"), "name": rowAny(row, "name"),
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
// HTTP / output / logging plumbing
// ============================================================================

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
	client := &http.Client{Timeout: 20 * time.Second}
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
