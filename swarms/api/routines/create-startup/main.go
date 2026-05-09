package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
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

type SubQuery struct {
	Query  string `json:"query"`
	Params []any  `json:"params"`
	Action string `json:"action"`
}

type ExecuteTransactionRequest struct {
	Database string     `json:"database"`
	Action   string     `json:"action"`
	Queries  []SubQuery `json:"queries"`
}

type ExecuteQueryResponse struct {
	Rows     []map[string]any `json:"rows"`
	RowCount int              `json:"rowCount"`
	Error    string           `json:"error,omitempty"`
}

type ExecuteTransactionResponse struct {
	Results []ExecuteQueryResponse `json:"results"`
	Error   string                 `json:"error,omitempty"`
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

const routinePath = "/hackathon/api/create-startup"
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

// ============================================================================
// Request / Response
// ============================================================================

type Request struct {
	Name             string   `json:"name"`
	Website          string   `json:"website"`
	Description      string   `json:"description"`
	LinkedinURL      string   `json:"linkedin_url"`
	Address          string   `json:"address"`
	Street           string   `json:"street"`
	City             string   `json:"city"`
	State            string   `json:"state"`
	PostalCode       string   `json:"postal_code"`
	Lat              *float64 `json:"lat"`
	Lng              *float64 `json:"lng"`
	LatLngPrecision  string   `json:"lat_lng_precision"`
	Sector           string   `json:"sector"`
	Stage            string   `json:"stage"`
	Employees        string   `json:"employees"`
	FoundedYear      *int     `json:"founded_year"`
	IsHiring         *bool    `json:"is_hiring"`
	JobPostingsURL   string   `json:"job_postings_url"`
	Tags             []string `json:"tags"`
	LogoURL          string   `json:"logo_url"`
}

type Response struct {
	Startup     map[string]any `json:"startup"`
	ClaimStatus string         `json:"claim_status"`
	ClaimID     *string        `json:"claim_id"`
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

	// Auth.
	sessionToken := ctx.Cookies["session"]
	if sessionToken == "" {
		outputError("unauthorized", 401)
		return
	}
	userId, userEmail, err := lookupSession(ctx, sessionToken)
	if err != nil {
		logError(ctx, "session_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to validate session: "+err.Error(), 500)
		return
	}
	if userId == "" {
		outputError("unauthorized", 401)
		return
	}

	// Required fields.
	name := strings.TrimSpace(req.Name)
	website := strings.TrimSpace(req.Website)
	if name == "" {
		outputError("name is required", 400)
		return
	}
	if website == "" {
		outputError("website is required", 400)
		return
	}

	// Sector is NOT NULL in schema. Default to b2b-software when omitted to keep
	// the self-service flow working — owner can correct via update-startup.
	sector := req.Sector
	if sector == "" {
		sector = "b2b-software"
	}
	if !sectorEnum[sector] {
		outputError(fmt.Sprintf("invalid value %q for sector", sector), 400)
		return
	}
	if req.Stage != "" && !stageEnum[req.Stage] {
		outputError(fmt.Sprintf("invalid value %q for stage", req.Stage), 400)
		return
	}
	if req.Employees != "" && !employeesEnum[req.Employees] {
		outputError(fmt.Sprintf("invalid value %q for employees", req.Employees), 400)
		return
	}
	if req.LatLngPrecision != "" && !latLngPrecisionEnum[req.LatLngPrecision] {
		outputError(fmt.Sprintf("invalid value %q for lat_lng_precision", req.LatLngPrecision), 400)
		return
	}
	if req.FoundedYear != nil && (*req.FoundedYear < 1900 || *req.FoundedYear > 2030) {
		outputError("founded_year must be between 1900 and 2030", 400)
		return
	}

	// Generate id/slug.
	baseSlug := slugify(name)
	if baseSlug == "" {
		outputError("name produces an empty slug", 400)
		return
	}
	id, err := uniqueSlug(ctx, baseSlug)
	if err != nil {
		logError(ctx, "slug_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to allocate slug: "+err.Error(), 500)
		return
	}
	if id == "" {
		outputError("slug collision: could not allocate a unique slug after many attempts", 409)
		return
	}

	// Domain comparison.
	emailDomain := domainFromEmail(userEmail)
	websiteDomain := domainFromURL(website)
	domainsMatch := emailDomain != "" && websiteDomain != "" && emailDomain == websiteDomain

	// Marshal complex columns up-front.
	tagsParam := req.Tags
	if tagsParam == nil {
		tagsParam = []string{}
	}

	// Build the INSERT for startups. Use plain Postgres parameterised SQL —
	// the execute-query layer treats nil interface values as NULL.
	// company_status is omitted — relies on the schema DEFAULT 'active'.
	// Funding-panel and lifecycle fields are not founder-settable on creation;
	// they are populated by the enrichment pipeline or via update-startup.
	insertSQL := `INSERT INTO startups (
        id, slug, name,
        description,
        website, linkedin_url,
        address, street, city, state, postal_code, lat, lng, lat_lng_precision,
        stage, employees, sector,
        founded_year, is_hiring, job_postings_url, logo_url,
        photo_gallery, tags,
        programs_attended,
        verification_status, source,
        created_at, updated_at
      ) VALUES (
        $1, $2, $3,
        $4,
        $5, $6,
        $7, $8, $9, $10, $11, $12, $13, $14,
        $15, $16, $17,
        $18, $19, $20, $21,
        '{}'::text[], $22,
        '[]'::jsonb,
        'imported', 'self-service',
        now(), now()
      )`

	insertParams := []any{
		id, id, name,                     // 1-3
		nullableStr(req.Description),     // 4
		website,                          // 5
		nullableStr(req.LinkedinURL),     // 6
		nullableStr(req.Address),         // 7
		nullableStr(req.Street),          // 8
		nullableStr(req.City),            // 9
		nullableStr(req.State),           // 10
		nullableStr(req.PostalCode),      // 11
		nullableFloat(req.Lat),           // 12
		nullableFloat(req.Lng),           // 13
		nullableStr(req.LatLngPrecision), // 14
		nullableStr(req.Stage),           // 15
		nullableStr(req.Employees),       // 16
		sector,                           // 17
		nullableInt(req.FoundedYear),     // 18
		nullableBool(req.IsHiring),       // 19
		nullableStr(req.JobPostingsURL),  // 20
		nullableStr(req.LogoURL),         // 21
		tagsParam,                        // 22
	}

	// Atomic insert. If domains match, also insert primary claim in same tx.
	queries := []SubQuery{{Query: insertSQL, Params: insertParams, Action: "execute"}}

	claimStatus := "none"
	var claimID *string
	if domainsMatch {
		// Defensive: ensure no active primary claim exists. Race-protected by
		// uq_startup_owner_claims_primary partial unique — but the row doesn't
		// exist yet at this point, so this is effectively only pessimistic.
		queries = append(queries, SubQuery{
			Query: `INSERT INTO startup_owner_claims
			          (startup_id, user_id, email, email_domain, website_domain, is_primary)
			        VALUES ($1, $2, $3, $4, $5, true)
			        RETURNING id`,
			Params: []any{id, userId, userEmail, emailDomain, websiteDomain},
			Action: "query",
		})
		claimStatus = "primary"
	} else {
		claimStatus = "domain_mismatch"
	}

	txResp, err := runTransaction(ctx, queries)
	if err != nil {
		// Postgres unique violation on slug → 409. execute-query surfaces it as
		// a string error.
		if strings.Contains(err.Error(), "startups_pkey") || strings.Contains(err.Error(), "startups_slug_key") {
			outputError("slug collision", 409)
			return
		}
		logError(ctx, "create_failed", map[string]any{"error": err.Error()})
		outputError("Failed to create startup: "+err.Error(), 500)
		return
	}

	// Pull the claim id from the second sub-result, if present.
	if domainsMatch && len(txResp.Results) >= 2 {
		rows := txResp.Results[1].Rows
		if len(rows) > 0 {
			cid := rowString(rows[0], "id")
			if cid != "" {
				claimID = &cid
			}
		}
	}

	// Read back the inserted row.
	row, err := fetchStartupById(ctx, id)
	if err != nil {
		logError(ctx, "post_insert_fetch_failed", map[string]any{"error": err.Error()})
		outputError("Created but failed to read back: "+err.Error(), 500)
		return
	}
	if row == nil {
		outputError("Created but row not found", 500)
		return
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"id":            id,
		"userId":        userId,
		"claim_status":  claimStatus,
		"durationMs":    time.Since(startTime).Milliseconds(),
		"emailDomain":   emailDomain,
		"websiteDomain": websiteDomain,
	})

	outputJSON(Response{
		Startup:     rowToStartup(row),
		ClaimStatus: claimStatus,
		ClaimID:     claimID,
	}, 201)
}

// ============================================================================
// Slug helpers
// ============================================================================

var nonSlugRe = regexp.MustCompile(`[^a-z0-9]+`)
var dashCollapseRe = regexp.MustCompile(`-+`)

func slugify(name string) string {
	s := strings.ToLower(strings.TrimSpace(name))
	s = nonSlugRe.ReplaceAllString(s, "-")
	s = dashCollapseRe.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	return s
}

// uniqueSlug returns the first free slug in the sequence base, base-2, base-3, ...
// Returns "" if no free slug found within the search window.
func uniqueSlug(ctx RoutineContext, base string) (string, error) {
	candidate := base
	for i := 2; i <= 50; i++ {
		exists, err := slugExists(ctx, candidate)
		if err != nil {
			return "", err
		}
		if !exists {
			return candidate, nil
		}
		candidate = fmt.Sprintf("%s-%d", base, i)
	}
	// One last check on the highest candidate.
	exists, err := slugExists(ctx, candidate)
	if err != nil {
		return "", err
	}
	if !exists {
		return candidate, nil
	}
	return "", nil
}

func slugExists(ctx RoutineContext, slug string) (bool, error) {
	resp, err := runQuery(ctx,
		`SELECT 1 FROM startups WHERE id = $1 OR slug = $1 LIMIT 1`,
		[]any{slug})
	if err != nil {
		return false, err
	}
	return len(resp.Rows) > 0, nil
}

// ============================================================================
// Domain helpers
// ============================================================================

// domainFromEmail returns the lowercased part after '@', or "".
func domainFromEmail(email string) string {
	i := strings.LastIndex(email, "@")
	if i < 0 || i == len(email)-1 {
		return ""
	}
	return strings.ToLower(strings.TrimSpace(email[i+1:]))
}

// domainFromURL returns the lowercased host of the URL with leading "www." stripped.
// Falls back to a best-effort parse if the URL has no scheme.
func domainFromURL(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	if !strings.Contains(s, "://") {
		s = "http://" + s
	}
	u, err := url.Parse(s)
	if err != nil {
		return ""
	}
	host := strings.ToLower(u.Host)
	if i := strings.Index(host, ":"); i >= 0 {
		host = host[:i]
	}
	host = strings.TrimPrefix(host, "www.")
	return host
}

// ============================================================================
// DB helpers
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

func runTransaction(ctx RoutineContext, queries []SubQuery) (*ExecuteTransactionResponse, error) {
	respBytes, err := callInternalAPI(ctx, "/webapp-core/database/execute-query",
		ExecuteTransactionRequest{Database: database, Action: "transaction", Queries: queries})
	if err != nil {
		return nil, err
	}
	var resp ExecuteTransactionResponse
	if err := json.Unmarshal(respBytes, &resp); err != nil {
		return nil, fmt.Errorf("parse transaction response: %w", err)
	}
	if resp.Error != "" {
		return nil, fmt.Errorf("%s", resp.Error)
	}
	return &resp, nil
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
// Nullable helpers (use untyped nil so execute-query emits SQL NULL)
// ============================================================================

func nullableStr(s string) any {
	if s == "" {
		return nil
	}
	return s
}
func nullableInt(p *int) any {
	if p == nil {
		return nil
	}
	return *p
}
func nullableBool(p *bool) any {
	if p == nil {
		return nil
	}
	return *p
}
func nullableFloat(p *float64) any {
	if p == nil {
		return nil
	}
	return *p
}

// ============================================================================
// Startup column list & row → JSON mapping (shared shape)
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
		"id": rowAny(row, "id"), "slug": rowAny(row, "slug"), "name": rowAny(row, "name"),
		"description":              rowAny(row, "description"),
		"website":                  rowAny(row, "website"),
		"linkedin_url":             rowAny(row, "linkedin_url"),
		"address":                  rowAny(row, "address"),
		"street":                   rowAny(row, "street"),
		"city":                     rowAny(row, "city"),
		"state":                    rowAny(row, "state"),
		"postal_code":              rowAny(row, "postal_code"),
		"lat":                      rowAny(row, "lat"),
		"lng":                      rowAny(row, "lng"),
		"lat_lng_precision":        rowAny(row, "lat_lng_precision"),
		"stage":                    rowAny(row, "stage"),
		"employees":                rowAny(row, "employees"),
		"sector":                   rowAny(row, "sector"),
		"founded_year":             rowAny(row, "founded_year"),
		"is_hiring":                rowAny(row, "is_hiring"),
		"job_postings_url":         rowAny(row, "job_postings_url"),
		"logo_url":                 rowAny(row, "logo_url"),
		"photo_gallery":            rowArrayOrEmpty(row, "photo_gallery"),
		"tags":                     rowArrayOrEmpty(row, "tags"),
		"programs_attended":        rowJSONOrEmpty(row, "programs_attended"),
		"employees_count":          rowAny(row, "employees_count"),
		"open_positions_count":     rowAny(row, "open_positions_count"),
		"funding_total_usd":        rowAny(row, "funding_total_usd"),
		"funding_last_round_series": rowAny(row, "funding_last_round_series"),
		"funding_last_round_year":   rowAny(row, "funding_last_round_year"),
		"company_status":           rowAny(row, "company_status"),
		"status_note":              rowAny(row, "status_note"),
		"verification_status":      rowAny(row, "verification_status"),
		"source":                   rowAny(row, "source"),
		"created_at":               rowAny(row, "created_at"),
		"updated_at":               rowAny(row, "updated_at"),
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
