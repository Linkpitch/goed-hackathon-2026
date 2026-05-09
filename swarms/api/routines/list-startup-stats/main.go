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
// Context, DB types — shared shape across all hackathon/api routines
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

const routinePath = "/hackathon/api/list-startup-stats"
const database = "hackathon"

// ============================================================================
// Closed enums — only `sector` is validated (city / program_id are open).
// ============================================================================

var sectorEnum = map[string]bool{
	"b2b-software": true, "bio-medtech": true, "consumer": true,
	"energy": true, "fintech": true, "marketplaces": true, "security": true,
}

// ============================================================================
// Curated city clusters for `perCluster` breakdown.
//
// Source-data city values are messy free text (the model warns of values like
// "Utah", "UT 84043", "dr. Park City"). We bucket them into the six clusters
// named in the directory plan via case-insensitive substring matching on
// lower(trim(city)). Cities outside the allowlist are dropped from the
// breakdown — the perCluster map only ever returns these six keys.
//
// Order matters: more-specific matchers run before less-specific ones to
// avoid e.g. "Salt Lake City" leaking into a "Lake" bucket.
// ============================================================================

type clusterMatcher struct {
	slug     string
	contains []string // any of these substrings → match
}

var cityClusters = []clusterMatcher{
	{slug: "salt-lake-city", contains: []string{"salt lake"}},
	{slug: "lehi", contains: []string{"lehi"}},
	{slug: "provo", contains: []string{"provo"}},
	{slug: "park-city", contains: []string{"park city"}},
	{slug: "ogden", contains: []string{"ogden"}},
	{slug: "st-george", contains: []string{"st. george", "st george", "saint george"}},
}

// classifyCity returns the cluster slug for a raw city string, or "" if it
// doesn't match any cluster.
func classifyCity(raw string) string {
	c := strings.ToLower(strings.TrimSpace(raw))
	if c == "" {
		return ""
	}
	for _, m := range cityClusters {
		for _, sub := range m.contains {
			if strings.Contains(c, sub) {
				return m.slug
			}
		}
	}
	return ""
}

// ============================================================================
// Request / Response
// ============================================================================

type Scope struct {
	Sector    string `json:"sector"`
	City      string `json:"city"`
	ProgramId string `json:"program_id"`
}

type Request struct {
	Scope *Scope `json:"scope"`
}

type ClusterStat struct {
	Companies        int   `json:"companies"`
	FundingRaisedUsd int64 `json:"fundingRaisedUsd"`
}

type Response struct {
	TotalCompanies    int                    `json:"totalCompanies"`
	FundingRaisedUsd  int64                  `json:"fundingRaisedUsd"`
	AcquisitionsCount int                    `json:"acquisitionsCount"`
	CitiesRepresented int                    `json:"citiesRepresented"`
	PerCluster        map[string]ClusterStat `json:"perCluster,omitempty"`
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

	scope := Scope{}
	if req.Scope != nil {
		scope = *req.Scope
	}
	scope.Sector = strings.TrimSpace(scope.Sector)
	scope.City = strings.TrimSpace(scope.City)
	scope.ProgramId = strings.TrimSpace(scope.ProgramId)

	if scope.Sector != "" && !sectorEnum[scope.Sector] {
		outputError(fmt.Sprintf("invalid value %q for scope.sector", scope.Sector), 400)
		return
	}

	logInfo(ctx, "routine_start", map[string]any{
		"scope_sector":     scope.Sector,
		"scope_city":       scope.City,
		"scope_program_id": scope.ProgramId,
	})
	startTime := time.Now()

	// ---- Build base scope clauses (applied to every query) ----
	//
	// These are the user-supplied scope filters only. The company_status
	// gate is applied per-aggregate via FILTER (...) so a single pass over
	// the table can compute all four headline metrics in one round-trip.
	var (
		scopeClauses []string
		params       []any
	)
	idx := 1
	addParam := func(v any) string {
		params = append(params, v)
		s := fmt.Sprintf("$%d", idx)
		idx++
		return s
	}

	if scope.Sector != "" {
		scopeClauses = append(scopeClauses, "sector = "+addParam(scope.Sector)+"::startup_sector")
	}
	if scope.City != "" {
		// Case-insensitive exact-match on the raw city column. The column
		// is messy free text in source data, so callers should pass the
		// exact value they want (we don't try to canonicalize here).
		scopeClauses = append(scopeClauses, "lower(trim(city)) = "+addParam(strings.ToLower(scope.City)))
	}
	if scope.ProgramId != "" {
		containment := fmt.Sprintf(`[{"resource_id":%q}]`, scope.ProgramId)
		scopeClauses = append(scopeClauses, "programs_attended @> "+addParam(containment)+"::jsonb")
	}

	scopeWhere := ""
	if len(scopeClauses) > 0 {
		scopeWhere = "WHERE " + strings.Join(scopeClauses, " AND ")
	}

	// ---- Headline metrics: one query, conditional aggregation ----
	//
	// Implicit base: company_status IN ('active', 'acquired') for the
	// "currently real" headline counts. acquisitionsCount specifically
	// targets company_status='acquired'. shutdown rows are excluded
	// from every metric.
	//
	// citiesRepresented uses simple distinct-lower-trim — overcounts by
	// a handful due to source-data garbage (see model README), accepted
	// for v1. The right fix is upstream city-column cleanup.
	headlineSQL := `SELECT
  COUNT(*) FILTER (WHERE company_status IN ('active','acquired')) AS total_companies,
  COALESCE(SUM(funding_total_usd) FILTER (WHERE company_status IN ('active','acquired')), 0) AS funding_raised_usd,
  COUNT(*) FILTER (WHERE company_status = 'acquired') AS acquisitions_count,
  COUNT(DISTINCT lower(trim(city))) FILTER (
    WHERE company_status IN ('active','acquired')
      AND city IS NOT NULL
      AND trim(city) <> ''
  ) AS cities_represented
FROM startups ` + scopeWhere

	headlineResp, err := runQuery(ctx, headlineSQL, params)
	if err != nil {
		logError(ctx, "headline_query_failed", map[string]any{"error": err.Error()})
		outputError("Failed to compute headline stats: "+err.Error(), 500)
		return
	}

	resp := Response{}
	if len(headlineResp.Rows) > 0 {
		row := headlineResp.Rows[0]
		resp.TotalCompanies = rowInt(row, "total_companies")
		resp.FundingRaisedUsd = rowInt64(row, "funding_raised_usd")
		resp.AcquisitionsCount = rowInt(row, "acquisitions_count")
		resp.CitiesRepresented = rowInt(row, "cities_represented")
	}

	// ---- perCluster breakdown (omitted when scope.City or scope.ProgramId set) ----
	//
	// Spec: perCluster always returned at global scope; for sector-only scope,
	// perCluster reflects the sector-filtered breakdown across the curated
	// city allowlist. For city or program scope, omit (it doesn't make sense
	// to break down by city when you've already filtered to one).
	if scope.City == "" && scope.ProgramId == "" {
		clusterSQL := `SELECT
  lower(trim(city)) AS city,
  COUNT(*) AS companies,
  COALESCE(SUM(funding_total_usd), 0) AS funding_raised_usd
FROM startups
WHERE company_status IN ('active','acquired')
  AND city IS NOT NULL
  AND trim(city) <> ''`
		if scope.Sector != "" {
			// Reuse $1 from the header query — params slice is already in
			// the right order because sector is the first/only scope param
			// we'd be carrying. To keep it independent, we rebuild:
			clusterSQL += " AND sector = $1::startup_sector"
		}
		clusterSQL += " GROUP BY lower(trim(city))"

		var clusterParams []any
		if scope.Sector != "" {
			clusterParams = []any{scope.Sector}
		}

		clusterResp, err := runQuery(ctx, clusterSQL, clusterParams)
		if err != nil {
			logError(ctx, "cluster_query_failed", map[string]any{"error": err.Error()})
			outputError("Failed to compute per-cluster stats: "+err.Error(), 500)
			return
		}

		// Initialize all six clusters at zero so the response shape is stable
		// even when a cluster has no companies in the current scope.
		perCluster := map[string]ClusterStat{}
		for _, m := range cityClusters {
			perCluster[m.slug] = ClusterStat{Companies: 0, FundingRaisedUsd: 0}
		}

		for _, row := range clusterResp.Rows {
			cityRaw := rowString(row, "city")
			slug := classifyCity(cityRaw)
			if slug == "" {
				continue // outside allowlist — drop from the breakdown
			}
			cur := perCluster[slug]
			cur.Companies += rowInt(row, "companies")
			cur.FundingRaisedUsd += rowInt64(row, "funding_raised_usd")
			perCluster[slug] = cur
		}
		resp.PerCluster = perCluster
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"total_companies":    resp.TotalCompanies,
		"funding_raised_usd": resp.FundingRaisedUsd,
		"acquisitions_count": resp.AcquisitionsCount,
		"cities_represented": resp.CitiesRepresented,
		"has_per_cluster":    resp.PerCluster != nil,
		"durationMs":         time.Since(startTime).Milliseconds(),
	})

	outputJSON(resp, 200)
}

// ============================================================================
// Row helpers
// ============================================================================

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

func rowInt64(row map[string]any, key string) int64 {
	v, ok := row[key]
	if !ok || v == nil {
		return 0
	}
	switch n := v.(type) {
	case int:
		return int64(n)
	case int64:
		return n
	case float64:
		return int64(n)
	case string:
		var i int64
		fmt.Sscanf(n, "%d", &i)
		return i
	}
	return 0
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

var _ = logDebug
