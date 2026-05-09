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
// Context, DB, auth types — shared shape across all hackathon/api routines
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

const routinePath = "/hackathon/api/list-startups"
const database = "hackathon"
const appName = "hackathon"

// ============================================================================
// Closed enums — every filter value checked against these.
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
var verificationEnum = map[string]bool{
	"imported": true, "scraped": true, "verified": true,
}
var companyStatusEnum = map[string]bool{
	"active": true, "acquired": true, "shutdown": true,
}
var sortEnum = map[string]bool{
	"name_asc": true,
	"funding_year_desc": true,
	"funding_total_desc": true,
	"acquired_recency": true,
}

// ============================================================================
// Request / Response
// ============================================================================

type Request struct {
	Q                  string   `json:"q"`
	Sector             []string `json:"sector"`
	Stage              []string `json:"stage"`
	Employees          []string `json:"employees"`
	IsHiring           *bool    `json:"is_hiring"`
	FundingMinUsd      *int64   `json:"funding_min_usd"`
	FundingMaxUsd      *int64   `json:"funding_max_usd"`
	HasFunding         *bool    `json:"has_funding"`
	VerificationStatus []string `json:"verification_status"`
	CompanyStatus      []string `json:"company_status"`
	ProgramId          string   `json:"program_id"`
	City               string   `json:"city"`
	MinFundingYear     *int     `json:"min_funding_year"`
	MaxFundingYear     *int     `json:"max_funding_year"`
	Sort               string   `json:"sort"`
	HasPhoto           *bool    `json:"has_photo"`
	ClaimedOnly        *bool    `json:"claimed_only"`
	Limit              int      `json:"limit"`
	Offset             int      `json:"offset"`
}

type Response struct {
	Startups []map[string]any `json:"startups"`
	Total    int              `json:"total"`
	Limit    int              `json:"limit"`
	Offset   int              `json:"offset"`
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

	// Defaults / bounds.
	if req.Limit == 0 {
		req.Limit = 50
	}
	if req.Limit < 0 {
		outputError("limit must be >= 0", 400)
		return
	}
	if req.Limit > 500 {
		outputError("limit exceeds maximum of 500", 400)
		return
	}
	if req.Offset < 0 {
		outputError("offset must be >= 0", 400)
		return
	}

	// Validate enum filters.
	if err := validateEnumList("sector", req.Sector, sectorEnum); err != nil {
		outputError(err.Error(), 400)
		return
	}
	if err := validateEnumList("stage", req.Stage, stageEnum); err != nil {
		outputError(err.Error(), 400)
		return
	}
	if err := validateEnumList("employees", req.Employees, employeesEnum); err != nil {
		outputError(err.Error(), 400)
		return
	}
	if err := validateEnumList("verification_status", req.VerificationStatus, verificationEnum); err != nil {
		outputError(err.Error(), 400)
		return
	}
	if err := validateEnumList("company_status", req.CompanyStatus, companyStatusEnum); err != nil {
		outputError(err.Error(), 400)
		return
	}
	if req.Sort != "" && !sortEnum[req.Sort] {
		outputError(fmt.Sprintf("invalid value %q for sort", req.Sort), 400)
		return
	}

	// Build the WHERE clause incrementally.
	var (
		clauses []string
		params  []any
	)
	idx := 1
	addParam := func(v any) string {
		params = append(params, v)
		s := fmt.Sprintf("$%d", idx)
		idx++
		return s
	}

	if req.Q != "" {
		// Free text: ILIKE on name, description.
		p := addParam("%" + req.Q + "%")
		clauses = append(clauses, fmt.Sprintf(
			"(name ILIKE %s OR description ILIKE %s)",
			p, p,
		))
	}
	// Postgres-enum array filters. We can’t use a parameterised
	// $N::startup_sector[] cast — pgx looks at the Go value type,
	// sees []interface{}/[]string, and tries to negotiate an encoding
	// for the custom enum OID, which fails ("cannot find encode plan
	// for unknown type (OID 17723)"). Instead we inline a Postgres
	// array literal: ARRAY['fintech','b2b-software']::startup_sector[].
	// Safe because each value is already validated against the closed
	// enum above — there’s no path here that lets a caller-supplied
	// string through; everything is a known-good slug literal.
	if len(req.Sector) > 0 {
		clauses = append(clauses, "sector = ANY("+enumArrayLiteral(req.Sector)+"::startup_sector[])")
	}
	if len(req.Stage) > 0 {
		clauses = append(clauses, "stage = ANY("+enumArrayLiteral(req.Stage)+"::startup_stage[])")
	}
	if len(req.Employees) > 0 {
		clauses = append(clauses, "employees = ANY("+enumArrayLiteral(req.Employees)+"::startup_employees[])")
	}
	if req.IsHiring != nil {
		clauses = append(clauses, "is_hiring = "+addParam(*req.IsHiring))
	}
	if req.FundingMinUsd != nil {
		clauses = append(clauses, "funding_total_usd >= "+addParam(*req.FundingMinUsd))
	}
	if req.FundingMaxUsd != nil {
		clauses = append(clauses, "funding_total_usd <= "+addParam(*req.FundingMaxUsd))
	}
	if req.HasFunding != nil {
		if *req.HasFunding {
			clauses = append(clauses, "funding_total_usd IS NOT NULL")
		} else {
			clauses = append(clauses, "funding_total_usd IS NULL")
		}
	}
	if len(req.VerificationStatus) > 0 {
		clauses = append(clauses, "verification_status = ANY("+enumArrayLiteral(req.VerificationStatus)+"::startup_verification_status[])")
	}
	// company_status: empty/missing => implicit active-only; non-empty => verbatim.
	if len(req.CompanyStatus) > 0 {
		clauses = append(clauses, "company_status = ANY("+addParam(req.CompanyStatus)+"::text[])")
	} else {
		clauses = append(clauses, "company_status = "+addParam("active"))
	}
	if req.ProgramId != "" {
		// jsonb containment: rows where programs_attended contains [{"resource_id": "<id>"}].
		containment := fmt.Sprintf(`[{"resource_id":%q}]`, req.ProgramId)
		clauses = append(clauses, "programs_attended @> "+addParam(containment)+"::jsonb")
	}
	if req.City != "" {
		// Case-insensitive equality. Caller is expected to pass a normalized
		// city value (e.g. a slug-form name from the curated allowlist). Garbage
		// values in the column ("Utah", "UT 84043", "dr. Park City") simply
		// won't match any legit query — accepted data-quality tradeoff.
		clauses = append(clauses, "LOWER(city) = LOWER("+addParam(req.City)+")")
	}
	if req.MinFundingYear != nil {
		clauses = append(clauses, "funding_last_round_year >= "+addParam(*req.MinFundingYear))
	}
	if req.MaxFundingYear != nil {
		clauses = append(clauses, "funding_last_round_year <= "+addParam(*req.MaxFundingYear))
	}
	if req.HasPhoto != nil {
		// photo_gallery is text[] (Postgres array), not jsonb — use
		// COALESCE(array_length(...), 0) so a NULL array is treated as 0.
		if *req.HasPhoto {
			clauses = append(clauses, "COALESCE(array_length(photo_gallery, 1), 0) > 0")
		} else {
			clauses = append(clauses, "COALESCE(array_length(photo_gallery, 1), 0) = 0")
		}
	}
	if req.ClaimedOnly != nil && *req.ClaimedOnly {
		// EXISTS rather than LEFT JOIN: keeps the count query correct without
		// DISTINCT and prevents row multiplication on the page query.
		clauses = append(clauses, "EXISTS (SELECT 1 FROM startup_owner_claims c WHERE c.startup_id = startups.id AND c.revoked_at IS NULL)")
	}

	where := ""
	if len(clauses) > 0 {
		where = "WHERE " + strings.Join(clauses, " AND ")
	}

	// Total count (without LIMIT/OFFSET).
	countSQL := "SELECT COUNT(*) AS total FROM startups " + where
	countResp, err := runQuery(ctx, countSQL, params)
	if err != nil {
		logError(ctx, "count_query_failed", map[string]any{"error": err.Error()})
		outputError("Failed to count startups: "+err.Error(), 500)
		return
	}
	total := 0
	if len(countResp.Rows) > 0 {
		total = rowInt(countResp.Rows[0], "total")
	}

	// Page query.
	orderBy := orderByClause(req.Sort)
	limitParam := addParam(req.Limit)
	offsetParam := addParam(req.Offset)
	pageSQL := startupSelectColumns + "\n FROM startups " + where +
		" " + orderBy + " LIMIT " + limitParam + " OFFSET " + offsetParam

	pageResp, err := runQuery(ctx, pageSQL, params)
	if err != nil {
		logError(ctx, "list_query_failed", map[string]any{"error": err.Error()})
		outputError("Failed to list startups: "+err.Error(), 500)
		return
	}

	startups := make([]map[string]any, 0, len(pageResp.Rows))
	for _, row := range pageResp.Rows {
		startups = append(startups, rowToStartup(row))
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"total":      total,
		"returned":   len(startups),
		"limit":      req.Limit,
		"offset":     req.Offset,
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	outputJSON(Response{
		Startups: startups,
		Total:    total,
		Limit:    req.Limit,
		Offset:   req.Offset,
	}, 200)
}

// ============================================================================
// Sort
// ============================================================================

// orderByClause returns the SQL ORDER BY (without the leading keyword consumed
// — we include "ORDER BY") for a validated sort key. All sorts include
// `name ASC` as a final tie-breaker so LIMIT/OFFSET pagination is stable
// across requests.
//
// `acquired_recency` is best-effort: it pulls the first 4-digit run out of
// `status_note` (matches notes like "Acquired by Motorola Solutions in Nov
// 2025.") and falls back to `funding_last_round_year` when no year is
// embedded in the note. Rows that have neither sort to the bottom.
func orderByClause(sort string) string {
	switch sort {
	case "funding_year_desc":
		return "ORDER BY funding_last_round_year DESC NULLS LAST, funding_total_usd DESC NULLS LAST, name ASC"
	case "funding_total_desc":
		return "ORDER BY funding_total_usd DESC NULLS LAST, name ASC"
	case "acquired_recency":
		return "ORDER BY COALESCE(NULLIF(SUBSTRING(status_note FROM '\\d{4}'), '')::int, funding_last_round_year) DESC NULLS LAST, name ASC"
	case "name_asc", "":
		fallthrough
	default:
		return "ORDER BY name ASC"
	}
}

// ============================================================================
// Validation helpers
// ============================================================================

func validateEnumList(field string, values []string, allowed map[string]bool) error {
	for _, v := range values {
		if !allowed[v] {
			return fmt.Errorf("invalid value %q for %s", v, field)
		}
	}
	return nil
}

// enumArrayLiteral builds a Postgres ARRAY['a','b']::text-form expression
// from a slice of validated enum slugs. Used for the closed-enum filters
// (sector, stage, employees, verification_status) where pgx can’t encode
// a Go []string for a custom enum-array OID. Caller must have already
// validated each value against its closed enum — this function does no
// escaping beyond doubling single quotes, and is therefore unsafe for
// arbitrary strings.
func enumArrayLiteral(values []string) string {
	parts := make([]string, len(values))
	for i, v := range values {
		parts[i] = "'" + strings.ReplaceAll(v, "'", "''") + "'"
	}
	return "ARRAY[" + strings.Join(parts, ",") + "]"
}

// ============================================================================
// Startup column list and row → JSON mapping. Shared shape across all 6 routines.
// ============================================================================

const startupSelectColumns = `SELECT
  id, slug, name,
  description,
  website, linkedin_url,
  address, street, city, state, lat, lng, lat_lng_precision,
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
	out := map[string]any{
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
	return out
}

func rowAny(row map[string]any, key string) any {
	v, ok := row[key]
	if !ok {
		return nil
	}
	return v
}

func rowString(row map[string]any, key string) string {
	v, ok := row[key]
	if !ok || v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	return fmt.Sprintf("%v", v)
}

func rowInt(row map[string]any, key string) int {
	v, ok := row[key]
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

// rowArrayOrEmpty returns the field as []any, or [] if null.
func rowArrayOrEmpty(row map[string]any, key string) []any {
	v, ok := row[key]
	if !ok || v == nil {
		return []any{}
	}
	if arr, ok := v.([]any); ok {
		return arr
	}
	return []any{}
}

// rowJSONOrEmpty returns the field as-is if it's a parsed jsonb, otherwise [].
func rowJSONOrEmpty(row map[string]any, key string) any {
	v, ok := row[key]
	if !ok || v == nil {
		return []any{}
	}
	return v
}

// ============================================================================
// DB call helper
// ============================================================================

func runQuery(ctx RoutineContext, query string, params []any) (*ExecuteQueryResponse, error) {
	reqBody := ExecuteQueryRequest{
		Database: database,
		Query:    query,
		Params:   params,
		Action:   "query",
	}
	respBytes, err := callInternalAPI(ctx, "/webapp-core/database/execute-query", reqBody)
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

// ============================================================================
// Internal API call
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

// ============================================================================
// Output / logging helpers
// ============================================================================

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
	logBody, err := json.Marshal(event)
	if err != nil {
		return
	}
	requestId := ctx.RequestId
	go func() {
		req, err := http.NewRequest("POST", "http://localhost:4808/_logs", bytes.NewReader(logBody))
		if err != nil {
			return
		}
		req.Header.Set("Content-Type", "application/json")
		if requestId != "" {
			req.Header.Set("X-Internal-Request-Id", requestId)
		}
		client := &http.Client{Timeout: 2 * time.Second}
		resp, err := client.Do(req)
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

// silence unused; rowString may be useful in a maintenance subset
var _ = rowString
var _ = appName
var _ = logDebug
