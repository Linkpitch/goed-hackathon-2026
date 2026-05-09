package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"sort"
	"strings"
	"time"
)

// =========================================================================
// RoutineContext — input from the API server via stdin.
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
	Environment      string              `json:"environment,omitempty"`
	ProjectName      string              `json:"projectName,omitempty"`
	ProjectDirectory string              `json:"projectDirectory,omitempty"`
}

// =========================================================================
// Request — body shape and the merged query/body inputs.
// =========================================================================

type Request struct {
	// Free text
	Q string `json:"q,omitempty"`

	// Multi-value enum filters (array overlap, OR within)
	ServiceType        []string `json:"service_type,omitempty"`
	TargetStage        []string `json:"target_stage,omitempty"`
	TargetDemographics []string `json:"target_demographics,omitempty"`
	IndustryFocus      []string `json:"industry_focus,omitempty"`
	GoalsServed        []string `json:"goals_served,omitempty"`
	RegionsServed      []string `json:"regions_served,omitempty"`
	FundingType        []string `json:"funding_type,omitempty"`

	// Single-value filters
	GeographicScope string `json:"geographic_scope,omitempty"`
	ApplicationType string `json:"application_type,omitempty"`

	// Boolean filters — pointer so we can distinguish "absent" vs "false"
	IsFree *bool `json:"is_free,omitempty"`

	// Admin-only soft-delete control
	Include string `json:"include,omitempty"`

	// Pagination
	Limit  int `json:"limit,omitempty"`
	Offset int `json:"offset,omitempty"`
}

// =========================================================================
// execute-query types
// =========================================================================

type ExecuteQueryRequest struct {
	Query    string `json:"query,omitempty"`
	Params   []any  `json:"params,omitempty"`
	Action   string `json:"action"`
	Database string `json:"database,omitempty"`
	Limit    int    `json:"limit,omitempty"`
}

type QueryResponse struct {
	Rows     []map[string]any `json:"rows,omitempty"`
	RowCount int              `json:"rowCount,omitempty"`
	Error    string           `json:"error,omitempty"`
	Code     string           `json:"code,omitempty"`
}

// =========================================================================
// Constants
// =========================================================================

const (
	routinePath  = "/hackathon/api/list-resources"
	databaseName = "hackathon"
	defaultLimit = 50
	maxLimit     = 200
)

// =========================================================================
// Closed-enum vocabularies (mirrors the resource data model + migration)
// =========================================================================

var (
	enumServiceType = map[string]bool{
		"funding-grant": true, "funding-loan": true, "funding-equity": true, "funding-prize": true,
		"tax-incentive": true, "mentorship": true, "accelerator": true, "incubator": true,
		"coworking": true, "makerspace": true, "training": true, "education": true,
		"talent": true, "legal": true, "marketing-sales": true, "export-trade": true,
		"chamber": true, "trade-association": true, "ecosystem-org": true, "gov-agency": true,
		"econ-dev": true, "event": true, "data-research": true, "real-estate": true,
		"networking": true,
	}
	enumTargetStage = map[string]bool{
		"idea": true, "pre-seed": true, "seed": true, "early": true,
		"growth": true, "late": true, "any": true,
	}
	enumTargetDemographics = map[string]bool{
		"women": true, "veteran": true, "minority": true, "latino": true, "black": true,
		"native": true, "aapi": true, "pacific-islander": true, "korean": true, "chinese": true,
		"lgbtq": true, "muslim": true, "new-american": true, "student": true, "youth": true,
		"rural": true, "any": true,
	}
	enumIndustryFocus = map[string]bool{
		"any": true, "aerospace-defense": true, "agriculture": true, "arts-entertainment": true,
		"bio": true, "construction": true, "consumer": true, "cpg": true,
		"cybersecurity": true, "education": true, "energy": true, "film": true,
		"financial-services": true, "fintech": true, "healthcare-life-sciences": true,
		"hospitality-food": true, "manufacturing": true, "medtech": true, "other": true,
		"outdoor-rec": true, "retail-ecommerce": true, "service-trades": true,
		"software-it": true, "tourism": true,
	}
	enumGoalsServed = map[string]bool{
		"validate-idea": true, "learn-business-basics": true, "find-customers": true,
		"find-space": true, "get-grant": true, "get-investment": true, "get-loan": true,
		"get-sbir-research-funding": true, "hire-and-train": true, "legal-and-ip": true,
		"scale-operations": true, "win-government-contracts": true, "export-international": true,
	}
	enumGeographicScope = map[string]bool{
		"national": true, "statewide": true, "multi-county": true,
		"county": true, "city": true, "region": true,
	}
	enumRegionsServed = map[string]bool{
		"wasatch-front": true, "northern-utah": true, "southern-utah": true, "central-utah": true,
		"eastern-utah": true, "uinta-basin": true, "bear-lake": true, "san-juan": true,
		"statewide": true, "national": true,
	}
	enumApplicationType = map[string]bool{
		"application": true, "membership": true, "inquiry": true,
		"walk-in": true, "event-registration": true, "self-serve": true,
	}
	enumFundingType = map[string]bool{
		"grant": true, "loan": true, "microloan": true, "equity": true,
		"convertible": true, "safe": true, "prize": true, "tax-credit": true,
	}
)

// validateEnumSet returns the first invalid value found, or "" if all valid.
func validateEnumSet(values []string, vocab map[string]bool) string {
	for _, v := range values {
		if !vocab[v] {
			return v
		}
	}
	return ""
}

// =========================================================================
// main
// =========================================================================

func main() {
	var ctx RoutineContext
	if err := json.NewDecoder(os.Stdin).Decode(&ctx); err != nil {
		outputError("Failed to parse request context: "+err.Error(), 400)
		return
	}

	// Merge body and query params into a single Request.
	req, err := buildRequest(ctx)
	if err != nil {
		outputError(err.Error(), 400)
		return
	}

	logInfo(ctx, "routine_start", map[string]any{
		"limit":  req.Limit,
		"offset": req.Offset,
	})
	startTime := time.Now()

	// Validate enums.
	if bad := validateEnumSet(req.ServiceType, enumServiceType); bad != "" {
		outputError(fmt.Sprintf("invalid service_type value: %q", bad), 400)
		return
	}
	if bad := validateEnumSet(req.TargetStage, enumTargetStage); bad != "" {
		outputError(fmt.Sprintf("invalid target_stage value: %q", bad), 400)
		return
	}
	if bad := validateEnumSet(req.TargetDemographics, enumTargetDemographics); bad != "" {
		outputError(fmt.Sprintf("invalid target_demographics value: %q", bad), 400)
		return
	}
	if bad := validateEnumSet(req.IndustryFocus, enumIndustryFocus); bad != "" {
		outputError(fmt.Sprintf("invalid industry_focus value: %q", bad), 400)
		return
	}
	if bad := validateEnumSet(req.GoalsServed, enumGoalsServed); bad != "" {
		outputError(fmt.Sprintf("invalid goals_served value: %q", bad), 400)
		return
	}
	if bad := validateEnumSet(req.RegionsServed, enumRegionsServed); bad != "" {
		outputError(fmt.Sprintf("invalid regions_served value: %q", bad), 400)
		return
	}
	if bad := validateEnumSet(req.FundingType, enumFundingType); bad != "" {
		outputError(fmt.Sprintf("invalid funding_type value: %q", bad), 400)
		return
	}
	if req.GeographicScope != "" && !enumGeographicScope[req.GeographicScope] {
		outputError(fmt.Sprintf("invalid geographic_scope value: %q", req.GeographicScope), 400)
		return
	}
	if req.ApplicationType != "" && !enumApplicationType[req.ApplicationType] {
		outputError(fmt.Sprintf("invalid application_type value: %q", req.ApplicationType), 400)
		return
	}

	// Pagination bounds.
	if req.Limit == 0 {
		req.Limit = defaultLimit
	}
	if req.Limit < 0 {
		outputError("limit must be >= 0", 400)
		return
	}
	if req.Limit > maxLimit {
		outputError(fmt.Sprintf("limit must be <= %d", maxLimit), 400)
		return
	}
	if req.Offset < 0 {
		outputError("offset must be >= 0", 400)
		return
	}

	// `include=deleted` is admin-only.
	includeDeleted := false
	if req.Include == "deleted" {
		isAdmin, _ := ctx.Metadata["isAdmin"].(bool)
		if !isAdmin {
			outputError("include=deleted requires admin authentication", 403)
			return
		}
		includeDeleted = true
	} else if req.Include != "" {
		outputError(fmt.Sprintf("invalid include value: %q (only 'deleted' is supported)", req.Include), 400)
		return
	}

	// Build filtered SQL.
	whereSQL, params := buildWhereClause(req, includeDeleted)

	// Total count.
	countSQL := "SELECT count(*) AS total FROM resources" + whereSQL
	totalRespBody, err := callExecuteQuery(ctx, ExecuteQueryRequest{
		Action:   "query",
		Database: databaseName,
		Query:    countSQL,
		Params:   params,
	})
	if err != nil {
		logError(ctx, "count_query_failed", map[string]any{"error": err.Error()})
		outputError("count query failed: "+err.Error(), 500)
		return
	}
	var countResp QueryResponse
	if err := json.Unmarshal(totalRespBody, &countResp); err != nil {
		outputError("failed to parse count response: "+err.Error(), 500)
		return
	}
	if countResp.Error != "" {
		logError(ctx, "count_query_error", map[string]any{"error": countResp.Error, "code": countResp.Code})
		outputError("count query error: "+countResp.Error, 500)
		return
	}
	total := 0
	if len(countResp.Rows) > 0 {
		total = toInt(countResp.Rows[0]["total"])
	}

	// Rows query.
	rowsParams := append([]any{}, params...)
	rowsParams = append(rowsParams, req.Limit, req.Offset)
	limitIdx := len(params) + 1
	offsetIdx := len(params) + 2

	rowsSQL := "SELECT " + resourceColumnList() +
		" FROM resources" + whereSQL +
		" ORDER BY title ASC, id ASC" +
		fmt.Sprintf(" LIMIT $%d OFFSET $%d", limitIdx, offsetIdx)

	rowsRespBody, err := callExecuteQuery(ctx, ExecuteQueryRequest{
		Action:   "query",
		Database: databaseName,
		Query:    rowsSQL,
		Params:   rowsParams,
		Limit:    maxLimit,
	})
	if err != nil {
		logError(ctx, "rows_query_failed", map[string]any{"error": err.Error()})
		outputError("rows query failed: "+err.Error(), 500)
		return
	}
	var rowsResp QueryResponse
	if err := json.Unmarshal(rowsRespBody, &rowsResp); err != nil {
		outputError("failed to parse rows response: "+err.Error(), 500)
		return
	}
	if rowsResp.Error != "" {
		logError(ctx, "rows_query_error", map[string]any{"error": rowsResp.Error, "code": rowsResp.Code})
		outputError("rows query error: "+rowsResp.Error, 500)
		return
	}

	resources := make([]map[string]any, 0, len(rowsResp.Rows))
	for _, row := range rowsResp.Rows {
		resources = append(resources, rowToResource(row))
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"total":      total,
		"returned":   len(resources),
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	if isToolCall(ctx) {
		writeText(formatMarkdown(req, total, resources), 200)
	} else {
		writeJSON(map[string]any{
			"resources": resources,
			"total":     total,
			"limit":     req.Limit,
			"offset":    req.Offset,
		}, 200)
	}
}

// =========================================================================
// Request building (merge body + queryParams)
// =========================================================================

func buildRequest(ctx RoutineContext) (Request, error) {
	var req Request

	// Body first (POST/JSON), then queryParams override / supplement.
	if len(ctx.Body) > 0 && string(ctx.Body) != "null" {
		if err := json.Unmarshal(ctx.Body, &req); err != nil {
			return req, fmt.Errorf("failed to parse request body: %v", err)
		}
	}

	q := ctx.QueryParams

	// Free text.
	if req.Q == "" {
		req.Q = firstQuery(q, "q")
	}

	// Multi-value fields — accept either repeated params or a single
	// comma-separated value. Body wins if non-empty.
	if len(req.ServiceType) == 0 {
		req.ServiceType = parseMultiQuery(q, "service_type")
	}
	if len(req.TargetStage) == 0 {
		req.TargetStage = parseMultiQuery(q, "target_stage")
	}
	if len(req.TargetDemographics) == 0 {
		req.TargetDemographics = parseMultiQuery(q, "target_demographics")
	}
	if len(req.IndustryFocus) == 0 {
		req.IndustryFocus = parseMultiQuery(q, "industry_focus")
	}
	if len(req.GoalsServed) == 0 {
		req.GoalsServed = parseMultiQuery(q, "goals_served")
	}
	if len(req.RegionsServed) == 0 {
		req.RegionsServed = parseMultiQuery(q, "regions_served")
	}
	if len(req.FundingType) == 0 {
		req.FundingType = parseMultiQuery(q, "funding_type")
	}

	// Single-value fields.
	if req.GeographicScope == "" {
		req.GeographicScope = firstQuery(q, "geographic_scope")
	}
	if req.ApplicationType == "" {
		req.ApplicationType = firstQuery(q, "application_type")
	}
	if req.Include == "" {
		req.Include = firstQuery(q, "include")
	}

	// is_free — only set if explicitly provided.
	if req.IsFree == nil {
		if v := firstQuery(q, "is_free"); v != "" {
			switch strings.ToLower(v) {
			case "true", "1", "yes":
				t := true
				req.IsFree = &t
			case "false", "0", "no":
				f := false
				req.IsFree = &f
			default:
				return req, fmt.Errorf("invalid is_free value: %q (must be true/false)", v)
			}
		}
	}

	// Pagination.
	if req.Limit == 0 {
		if v := firstQuery(q, "limit"); v != "" {
			n, err := parseInt(v)
			if err != nil {
				return req, fmt.Errorf("invalid limit: %v", err)
			}
			req.Limit = n
		}
	}
	if req.Offset == 0 {
		if v := firstQuery(q, "offset"); v != "" {
			n, err := parseInt(v)
			if err != nil {
				return req, fmt.Errorf("invalid offset: %v", err)
			}
			req.Offset = n
		}
	}

	return req, nil
}

func firstQuery(q map[string][]string, key string) string {
	if vs, ok := q[key]; ok && len(vs) > 0 {
		return vs[0]
	}
	return ""
}

func parseMultiQuery(q map[string][]string, key string) []string {
	out := []string{}
	for _, v := range q[key] {
		// Allow either repeated params or comma-separated values.
		for _, p := range strings.Split(v, ",") {
			p = strings.TrimSpace(p)
			if p != "" {
				out = append(out, p)
			}
		}
	}
	return out
}

func parseInt(s string) (int, error) {
	n := 0
	if s == "" {
		return 0, fmt.Errorf("empty value")
	}
	for i, c := range s {
		if i == 0 && c == '-' {
			return 0, fmt.Errorf("negative numbers not allowed")
		}
		if c < '0' || c > '9' {
			return 0, fmt.Errorf("not a number: %q", s)
		}
		n = n*10 + int(c-'0')
	}
	return n, nil
}

// =========================================================================
// SQL building
// =========================================================================

func buildWhereClause(req Request, includeDeleted bool) (string, []any) {
	var clauses []string
	var params []any
	idx := 1

	if !includeDeleted {
		clauses = append(clauses, "deleted_at IS NULL")
	}

	// Free-text: ILIKE OR across the named text columns + array fields.
	// The schema doesn't yet ship a tsvector column, so use the documented
	// fallback: plain ILIKE OR across title, short_description,
	// long_description, plus array_to_string for key_offerings and tags.
	if strings.TrimSpace(req.Q) != "" {
		pat := "%" + strings.ReplaceAll(req.Q, "%", `\%`) + "%"
		// key_offerings is jsonb (items are {text, when?}); cast to text for
		// substring search. This incidentally also matches values inside `when`
		// predicates, which matches the user's free-text mental model.
		clauses = append(clauses, fmt.Sprintf(
			"(title ILIKE $%d OR short_description ILIKE $%d OR long_description ILIKE $%d "+
				"OR key_offerings::text ILIKE $%d "+
				"OR array_to_string(tags, ' ') ILIKE $%d)",
			idx, idx, idx, idx, idx,
		))
		params = append(params, pat)
		idx++
	}

	// Multi-value array fields use && (overlap).
	if len(req.ServiceType) > 0 {
		clauses = append(clauses, fmt.Sprintf("service_type && $%d::text[]", idx))
		params = append(params, req.ServiceType)
		idx++
	}
	if len(req.TargetStage) > 0 {
		clauses = append(clauses, fmt.Sprintf("target_stage && $%d::text[]", idx))
		params = append(params, req.TargetStage)
		idx++
	}
	if len(req.TargetDemographics) > 0 {
		clauses = append(clauses, fmt.Sprintf("target_demographics && $%d::text[]", idx))
		params = append(params, req.TargetDemographics)
		idx++
	}
	if len(req.IndustryFocus) > 0 {
		clauses = append(clauses, fmt.Sprintf("industry_focus && $%d::text[]", idx))
		params = append(params, req.IndustryFocus)
		idx++
	}
	if len(req.GoalsServed) > 0 {
		clauses = append(clauses, fmt.Sprintf("goals_served && $%d::text[]", idx))
		params = append(params, req.GoalsServed)
		idx++
	}
	if len(req.RegionsServed) > 0 {
		clauses = append(clauses, fmt.Sprintf("regions_served && $%d::text[]", idx))
		params = append(params, req.RegionsServed)
		idx++
	}
	if len(req.FundingType) > 0 {
		clauses = append(clauses, fmt.Sprintf("funding_type && $%d::text[]", idx))
		params = append(params, req.FundingType)
		idx++
	}

	if req.GeographicScope != "" {
		clauses = append(clauses, fmt.Sprintf("geographic_scope = $%d", idx))
		params = append(params, req.GeographicScope)
		idx++
	}
	if req.ApplicationType != "" {
		clauses = append(clauses, fmt.Sprintf("application_type = $%d", idx))
		params = append(params, req.ApplicationType)
		idx++
	}
	if req.IsFree != nil {
		clauses = append(clauses, fmt.Sprintf("is_free = $%d", idx))
		params = append(params, *req.IsFree)
		idx++
	}

	if len(clauses) == 0 {
		return "", params
	}
	return " WHERE " + strings.Join(clauses, " AND "), params
}

// =========================================================================
// Resource projection — shared shape across list/get/create/update.
// Snake-case JSON keys mirror the data model exactly.
// =========================================================================

// resourceColumnList returns the canonical SELECT column list. Order MUST
// match what rowToResource expects.
func resourceColumnList() string {
	return strings.Join([]string{
		"id", "slug", "title",
		"short_description", "long_description",
		"primary_service", "service_type",
		"target_stage", "target_demographics", "industry_focus", "goals_served",
		"geographic_scope", "regions_served", "counties_served", "cities_served",
		"address", "lat", "lng",
		"link", "application_url", "application_type", "email", "phone",
		"is_free", "fee_summary", "deadlines", "eligibility_summary",
		"key_offerings", "funding_amount_range", "funding_type", "tags",
		"verification_status", "verification_notes", "source_added_by",
		"notable_alumni", "alumni_source_url", "alumni_check_notes",
		"programs_attended",
		"description_original", "communities_original", "industries_original",
		"locations_original", "topics_original",
		"deleted_at", "created_at", "updated_at",
	}, ", ")
}

// rowToResource converts a DB row into the canonical resource JSON shape.
// Empty arrays are returned (not omitted). Arrays use snake_case keys
// matching the data model.
func rowToResource(row map[string]any) map[string]any {
	out := map[string]any{}

	// Identity.
	out["id"] = stringOrEmpty(row["id"])
	out["slug"] = stringOrEmpty(row["slug"])
	out["title"] = stringOrEmpty(row["title"])

	// Descriptions (string, possibly NULL → empty string).
	out["short_description"] = stringOrEmpty(row["short_description"])
	out["long_description"] = stringOrEmpty(row["long_description"])

	// Service classification.
	out["primary_service"] = stringOrEmpty(row["primary_service"])
	out["service_type"] = stringArray(row["service_type"])

	// Audience.
	out["target_stage"] = stringArray(row["target_stage"])
	out["target_demographics"] = stringArray(row["target_demographics"])
	out["industry_focus"] = stringArray(row["industry_focus"])
	out["goals_served"] = stringArray(row["goals_served"])

	// Geography.
	out["geographic_scope"] = stringOrEmpty(row["geographic_scope"])
	out["regions_served"] = stringArray(row["regions_served"])
	out["counties_served"] = stringArray(row["counties_served"])
	out["cities_served"] = stringArray(row["cities_served"])
	out["address"] = stringOrEmpty(row["address"])
	out["lat"] = nullableFloat(row["lat"])
	out["lng"] = nullableFloat(row["lng"])

	// Contact & application.
	out["link"] = stringOrEmpty(row["link"])
	out["application_url"] = stringOrEmpty(row["application_url"])
	out["application_type"] = stringOrEmpty(row["application_type"])
	out["email"] = stringOrEmpty(row["email"])
	out["phone"] = stringOrEmpty(row["phone"])

	// Cost & eligibility.
	out["is_free"] = row["is_free"] // boolean or nil — pass through
	out["fee_summary"] = stringOrEmpty(row["fee_summary"])
	out["deadlines"] = stringOrEmpty(row["deadlines"])
	out["eligibility_summary"] = stringOrEmpty(row["eligibility_summary"])

	// Offerings.
	// key_offerings is jsonb — items are {text, when?} objects. Pass the
	// parsed value through so consumers see the structured shape.
	out["key_offerings"] = passthroughJSON(row["key_offerings"])
	out["funding_amount_range"] = stringOrEmpty(row["funding_amount_range"])
	out["funding_type"] = stringArray(row["funding_type"])
	out["tags"] = stringArray(row["tags"])

	// Provenance & verification.
	out["verification_status"] = stringOrEmpty(row["verification_status"])
	out["verification_notes"] = stringOrEmpty(row["verification_notes"])
	out["source_added_by"] = nullableString(row["source_added_by"])

	// Alumni / programs (jsonb — already parsed by execute-query).
	out["notable_alumni"] = passthroughJSON(row["notable_alumni"])
	out["alumni_source_url"] = stringOrEmpty(row["alumni_source_url"])
	out["alumni_check_notes"] = stringOrEmpty(row["alumni_check_notes"])
	out["programs_attended"] = passthroughJSON(row["programs_attended"])

	// Raw audit fields.
	out["description_original"] = stringOrEmpty(row["description_original"])
	out["communities_original"] = stringOrEmpty(row["communities_original"])
	out["industries_original"] = stringOrEmpty(row["industries_original"])
	out["locations_original"] = stringOrEmpty(row["locations_original"])
	out["topics_original"] = stringOrEmpty(row["topics_original"])

	// Timestamps.
	out["deleted_at"] = nullableString(row["deleted_at"])
	out["created_at"] = stringOrEmpty(row["created_at"])
	out["updated_at"] = stringOrEmpty(row["updated_at"])

	return out
}

// =========================================================================
// Cell coercion helpers
// =========================================================================

func stringOrEmpty(v any) string {
	if v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	return fmt.Sprintf("%v", v)
}

func nullableString(v any) any {
	if v == nil {
		return nil
	}
	if s, ok := v.(string); ok && s == "" {
		return nil
	}
	return v
}

func nullableFloat(v any) any {
	if v == nil {
		return nil
	}
	switch n := v.(type) {
	case float64:
		return n
	case float32:
		return float64(n)
	case int:
		return float64(n)
	case int64:
		return float64(n)
	case json.Number:
		f, err := n.Float64()
		if err != nil {
			return nil
		}
		return f
	}
	return v
}

func stringArray(v any) []string {
	if v == nil {
		return []string{}
	}
	switch arr := v.(type) {
	case []string:
		if arr == nil {
			return []string{}
		}
		return arr
	case []any:
		out := make([]string, 0, len(arr))
		for _, x := range arr {
			if s, ok := x.(string); ok {
				out = append(out, s)
			} else if x != nil {
				out = append(out, fmt.Sprintf("%v", x))
			}
		}
		return out
	}
	return []string{}
}

// passthroughJSON returns the value if non-nil, otherwise nil. Used for
// jsonb columns where we want to preserve "NULL means NULL" semantics
// rather than coerce to empty arrays.
func passthroughJSON(v any) any {
	return v
}

func toInt(v any) int {
	switch n := v.(type) {
	case int:
		return n
	case int64:
		return int(n)
	case float64:
		return int(n)
	case json.Number:
		i, err := n.Int64()
		if err == nil {
			return int(i)
		}
		f, _ := n.Float64()
		return int(f)
	case string:
		i, _ := parseInt(n)
		return i
	}
	return 0
}

// =========================================================================
// Markdown formatting (for agent tool calls)
// =========================================================================

func formatMarkdown(req Request, total int, resources []map[string]any) string {
	var b strings.Builder
	if total == 0 {
		b.WriteString("No resources matched the filters.\n\n")
		fmt.Fprintf(&b, "Filters applied: %s\n", describeFilters(req))
		return b.String()
	}

	fmt.Fprintf(&b, "Found %d resource(s); returning %d (offset %d).\n\n",
		total, len(resources), req.Offset)
	fmt.Fprintf(&b, "Filters: %s\n\n", describeFilters(req))

	b.WriteString("| Title | Primary service | Scope | Stage | id (slug) |\n")
	b.WriteString("|-------|-----------------|-------|-------|-----------|\n")
	for _, r := range resources {
		stage := strings.Join(asStrings(r["target_stage"]), ", ")
		if stage == "" {
			stage = "—"
		}
		fmt.Fprintf(&b, "| %s | `%s` | `%s` | %s | `%s` (`%s`) |\n",
			escapePipes(asString(r["title"])),
			asString(r["primary_service"]),
			asString(r["geographic_scope"]),
			escapePipes(stage),
			asString(r["id"]),
			asString(r["slug"]),
		)
	}

	if total > req.Offset+len(resources) {
		fmt.Fprintf(&b, "\nMore results available — call again with `offset=%d`.\n",
			req.Offset+len(resources))
	}
	b.WriteString("\nUse `get_resource` with an `id` or `slug` for the full record.\n")
	return b.String()
}

func describeFilters(req Request) string {
	parts := []string{}
	if req.Q != "" {
		parts = append(parts, fmt.Sprintf("q=%q", req.Q))
	}
	if len(req.ServiceType) > 0 {
		parts = append(parts, "service_type="+strings.Join(req.ServiceType, "|"))
	}
	if len(req.TargetStage) > 0 {
		parts = append(parts, "target_stage="+strings.Join(req.TargetStage, "|"))
	}
	if len(req.TargetDemographics) > 0 {
		parts = append(parts, "target_demographics="+strings.Join(req.TargetDemographics, "|"))
	}
	if len(req.IndustryFocus) > 0 {
		parts = append(parts, "industry_focus="+strings.Join(req.IndustryFocus, "|"))
	}
	if len(req.GoalsServed) > 0 {
		parts = append(parts, "goals_served="+strings.Join(req.GoalsServed, "|"))
	}
	if len(req.RegionsServed) > 0 {
		parts = append(parts, "regions_served="+strings.Join(req.RegionsServed, "|"))
	}
	if len(req.FundingType) > 0 {
		parts = append(parts, "funding_type="+strings.Join(req.FundingType, "|"))
	}
	if req.GeographicScope != "" {
		parts = append(parts, "geographic_scope="+req.GeographicScope)
	}
	if req.ApplicationType != "" {
		parts = append(parts, "application_type="+req.ApplicationType)
	}
	if req.IsFree != nil {
		parts = append(parts, fmt.Sprintf("is_free=%v", *req.IsFree))
	}
	if len(parts) == 0 {
		return "(none)"
	}
	sort.Strings(parts)
	return strings.Join(parts, " ")
}

func asString(v any) string {
	if v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	return fmt.Sprintf("%v", v)
}

func asStrings(v any) []string {
	if arr, ok := v.([]string); ok {
		return arr
	}
	if arr, ok := v.([]any); ok {
		out := make([]string, 0, len(arr))
		for _, x := range arr {
			out = append(out, asString(x))
		}
		return out
	}
	return nil
}

func escapePipes(s string) string {
	return strings.ReplaceAll(s, "|", `\|`)
}

// =========================================================================
// HTTP / output helpers
// =========================================================================

func isToolCall(ctx RoutineContext) bool {
	if ctx.AgentId != "" {
		return true
	}
	for key := range ctx.Headers {
		if strings.EqualFold(key, "X-Agent-Id") {
			return true
		}
	}
	return false
}

func writeText(text string, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_text":       text,
		"_statusCode": status,
	})
}

func writeJSON(data any, status int) {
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

// =========================================================================
// Internal request to execute-query
// =========================================================================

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

// =========================================================================
// Logging helpers
// =========================================================================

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
