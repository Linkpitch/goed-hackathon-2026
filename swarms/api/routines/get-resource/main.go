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
	Id      string `json:"id,omitempty"`
	Slug    string `json:"slug,omitempty"`
	Include string `json:"include,omitempty"`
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
	routinePath  = "/hackathon/api/get-resource"
	databaseName = "hackathon"
)

func main() {
	var ctx RoutineContext
	if err := json.NewDecoder(os.Stdin).Decode(&ctx); err != nil {
		outputError("Failed to parse request context: "+err.Error(), 400)
		return
	}

	req, err := buildRequest(ctx)
	if err != nil {
		outputError(err.Error(), 400)
		return
	}

	logInfo(ctx, "routine_start", map[string]any{"id": req.Id, "slug": req.Slug})
	startTime := time.Now()

	if req.Id == "" && req.Slug == "" {
		outputError("either id or slug is required", 400)
		return
	}
	if req.Id != "" && req.Slug != "" {
		outputError("provide either id or slug, not both", 400)
		return
	}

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

	var query string
	var params []any
	if req.Id != "" {
		query = "SELECT " + resourceColumnList() + " FROM resources WHERE id = $1"
		params = []any{req.Id}
	} else {
		query = "SELECT " + resourceColumnList() + " FROM resources WHERE slug = $1"
		params = []any{req.Slug}
	}
	if !includeDeleted {
		query += " AND deleted_at IS NULL"
	}
	query += " LIMIT 1"

	respBody, err := callExecuteQuery(ctx, ExecuteQueryRequest{
		Action:   "query",
		Database: databaseName,
		Query:    query,
		Params:   params,
	})
	if err != nil {
		logError(ctx, "query_failed", map[string]any{"error": err.Error()})
		outputError("query failed: "+err.Error(), 500)
		return
	}
	var qr QueryResponse
	if err := json.Unmarshal(respBody, &qr); err != nil {
		outputError("failed to parse query response: "+err.Error(), 500)
		return
	}
	if qr.Error != "" {
		logError(ctx, "query_error", map[string]any{"error": qr.Error, "code": qr.Code})
		outputError("query error: "+qr.Error, 500)
		return
	}

	if len(qr.Rows) == 0 {
		logInfo(ctx, "resource_not_found", map[string]any{"id": req.Id, "slug": req.Slug})
		outputError("resource not found", 404)
		return
	}

	resource := rowToResource(qr.Rows[0])

	logInfo(ctx, "routine_complete", map[string]any{
		"id":         resource["id"],
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	if isToolCall(ctx) {
		writeText(formatMarkdown(resource), 200)
	} else {
		writeJSON(map[string]any{"resource": resource}, 200)
	}
}

// =========================================================================
// Request building (merge body + queryParams + pathParams)
// =========================================================================

func buildRequest(ctx RoutineContext) (Request, error) {
	var req Request
	if len(ctx.Body) > 0 && string(ctx.Body) != "null" {
		if err := json.Unmarshal(ctx.Body, &req); err != nil {
			return req, fmt.Errorf("failed to parse request body: %v", err)
		}
	}
	q := ctx.QueryParams
	if req.Id == "" {
		req.Id = firstQuery(q, "id")
	}
	if req.Slug == "" {
		req.Slug = firstQuery(q, "slug")
	}
	if req.Include == "" {
		req.Include = firstQuery(q, "include")
	}
	// PathParams as a fallback (e.g. /get-resource/{id} mapping if added later).
	if req.Id == "" {
		if v, ok := ctx.PathParams["id"]; ok {
			req.Id = v
		}
	}
	if req.Slug == "" {
		if v, ok := ctx.PathParams["slug"]; ok {
			req.Slug = v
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

// =========================================================================
// Resource projection — must stay identical to list/create/update.
// =========================================================================

func resourceColumnList() string {
	return strings.Join([]string{
		"id", "slug", "title",
		"short_description", "long_description",
		"primary_service", "service_type",
		"target_stage", "target_demographics", "industry_focus",
		"goals_served",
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

func rowToResource(row map[string]any) map[string]any {
	out := map[string]any{}
	out["id"] = stringOrEmpty(row["id"])
	out["slug"] = stringOrEmpty(row["slug"])
	out["title"] = stringOrEmpty(row["title"])
	out["short_description"] = stringOrEmpty(row["short_description"])
	out["long_description"] = stringOrEmpty(row["long_description"])
	out["primary_service"] = stringOrEmpty(row["primary_service"])
	out["service_type"] = stringArray(row["service_type"])
	out["target_stage"] = stringArray(row["target_stage"])
	out["target_demographics"] = stringArray(row["target_demographics"])
	out["industry_focus"] = stringArray(row["industry_focus"])
	out["goals_served"] = stringArray(row["goals_served"])
	out["geographic_scope"] = stringOrEmpty(row["geographic_scope"])
	out["regions_served"] = stringArray(row["regions_served"])
	out["counties_served"] = stringArray(row["counties_served"])
	out["cities_served"] = stringArray(row["cities_served"])
	out["address"] = stringOrEmpty(row["address"])
	out["lat"] = nullableFloat(row["lat"])
	out["lng"] = nullableFloat(row["lng"])
	out["link"] = stringOrEmpty(row["link"])
	out["application_url"] = stringOrEmpty(row["application_url"])
	out["application_type"] = stringOrEmpty(row["application_type"])
	out["email"] = stringOrEmpty(row["email"])
	out["phone"] = stringOrEmpty(row["phone"])
	out["is_free"] = row["is_free"]
	out["fee_summary"] = stringOrEmpty(row["fee_summary"])
	out["deadlines"] = stringOrEmpty(row["deadlines"])
	out["eligibility_summary"] = stringOrEmpty(row["eligibility_summary"])
	// jsonb — list of {text, when?} objects. Pass through verbatim;
	// see /hackathon/resource model for the predicate semantics.
	out["key_offerings"] = passthroughJSON(row["key_offerings"])
	out["funding_amount_range"] = stringOrEmpty(row["funding_amount_range"])
	out["funding_type"] = stringArray(row["funding_type"])
	out["tags"] = stringArray(row["tags"])
	out["verification_status"] = stringOrEmpty(row["verification_status"])
	out["verification_notes"] = stringOrEmpty(row["verification_notes"])
	out["source_added_by"] = nullableString(row["source_added_by"])
	out["notable_alumni"] = row["notable_alumni"]
	out["alumni_source_url"] = stringOrEmpty(row["alumni_source_url"])
	out["alumni_check_notes"] = stringOrEmpty(row["alumni_check_notes"])
	out["programs_attended"] = row["programs_attended"]
	out["description_original"] = stringOrEmpty(row["description_original"])
	out["communities_original"] = stringOrEmpty(row["communities_original"])
	out["industries_original"] = stringOrEmpty(row["industries_original"])
	out["locations_original"] = stringOrEmpty(row["locations_original"])
	out["topics_original"] = stringOrEmpty(row["topics_original"])
	out["deleted_at"] = nullableString(row["deleted_at"])
	out["created_at"] = stringOrEmpty(row["created_at"])
	out["updated_at"] = stringOrEmpty(row["updated_at"])
	return out
}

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

// passthroughJSON returns the value as-is. Used for jsonb columns where
// we want to preserve the structured shape (and NULL semantics) rather
// than coerce to a flat string array. Mirrors list-resources.
func passthroughJSON(v any) any { return v }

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

// =========================================================================
// Markdown
// =========================================================================

func formatMarkdown(r map[string]any) string {
	var b strings.Builder
	fmt.Fprintf(&b, "# %s\n\n", asString(r["title"]))
	fmt.Fprintf(&b, "**ID:** `%s` &nbsp;·&nbsp; **slug:** `%s`\n\n",
		asString(r["id"]), asString(r["slug"]))

	if s := asString(r["short_description"]); s != "" {
		fmt.Fprintf(&b, "%s\n\n", s)
	}
	if s := asString(r["long_description"]); s != "" {
		fmt.Fprintf(&b, "%s\n\n", s)
	}

	b.WriteString("## Classification\n\n")
	fmt.Fprintf(&b, "- **Primary service:** `%s`\n", asString(r["primary_service"]))
	if arr := asStrings(r["service_type"]); len(arr) > 0 {
		fmt.Fprintf(&b, "- **All services:** %s\n", joinBackticked(arr))
	}
	if arr := asStrings(r["target_stage"]); len(arr) > 0 {
		fmt.Fprintf(&b, "- **Target stage:** %s\n", joinBackticked(arr))
	}
	if arr := asStrings(r["target_demographics"]); len(arr) > 0 {
		fmt.Fprintf(&b, "- **Demographics:** %s\n", joinBackticked(arr))
	}
	if arr := asStrings(r["industry_focus"]); len(arr) > 0 {
		fmt.Fprintf(&b, "- **Industry focus:** %s\n", joinBackticked(arr))
	}
	if arr := asStrings(r["goals_served"]); len(arr) > 0 {
		fmt.Fprintf(&b, "- **Goals served:** %s\n", joinBackticked(arr))
	}

	b.WriteString("\n## Geography\n\n")
	fmt.Fprintf(&b, "- **Scope:** `%s`\n", asString(r["geographic_scope"]))
	if arr := asStrings(r["regions_served"]); len(arr) > 0 {
		fmt.Fprintf(&b, "- **Regions:** %s\n", joinBackticked(arr))
	}
	if arr := asStrings(r["counties_served"]); len(arr) > 0 {
		fmt.Fprintf(&b, "- **Counties:** %s\n", strings.Join(arr, ", "))
	}
	if arr := asStrings(r["cities_served"]); len(arr) > 0 {
		fmt.Fprintf(&b, "- **Cities:** %s\n", strings.Join(arr, ", "))
	}
	if s := asString(r["address"]); s != "" {
		fmt.Fprintf(&b, "- **Address:** %s\n", s)
	}

	b.WriteString("\n## Engagement\n\n")
	if s := asString(r["link"]); s != "" {
		fmt.Fprintf(&b, "- **Website:** %s\n", s)
	}
	if s := asString(r["application_url"]); s != "" {
		fmt.Fprintf(&b, "- **Apply:** %s\n", s)
	}
	if s := asString(r["application_type"]); s != "" {
		fmt.Fprintf(&b, "- **Application type:** `%s`\n", s)
	}
	if s := asString(r["email"]); s != "" {
		fmt.Fprintf(&b, "- **Email:** %s\n", s)
	}
	if s := asString(r["phone"]); s != "" {
		fmt.Fprintf(&b, "- **Phone:** %s\n", s)
	}

	b.WriteString("\n## Cost & eligibility\n\n")
	switch v := r["is_free"].(type) {
	case bool:
		if v {
			b.WriteString("- **Free:** yes\n")
		} else {
			b.WriteString("- **Free:** no\n")
		}
	default:
		b.WriteString("- **Free:** unknown\n")
	}
	if s := asString(r["fee_summary"]); s != "" {
		fmt.Fprintf(&b, "- **Fee summary:** %s\n", s)
	}
	if s := asString(r["deadlines"]); s != "" {
		fmt.Fprintf(&b, "- **Deadlines:** %s\n", s)
	}
	if s := asString(r["eligibility_summary"]); s != "" {
		fmt.Fprintf(&b, "- **Eligibility:** %s\n", s)
	}

	if items := asObjectArray(r["key_offerings"]); len(items) > 0 {
		b.WriteString("\n## Key offerings\n\n")
		for _, it := range items {
			text := asString(it["text"])
			if text == "" {
				continue
			}
			if when, ok := it["when"].(map[string]any); ok && len(when) > 0 {
				fmt.Fprintf(&b, "- %s — _when:_ `%s`\n", text, formatWhen(when))
			} else {
				fmt.Fprintf(&b, "- %s\n", text)
			}
		}
	}

	if arr := asStrings(r["funding_type"]); len(arr) > 0 {
		fmt.Fprintf(&b, "\n**Funding type:** %s", joinBackticked(arr))
		if s := asString(r["funding_amount_range"]); s != "" {
			fmt.Fprintf(&b, " &nbsp;·&nbsp; **Range:** `%s`", s)
		}
		b.WriteString("\n")
	}

	if arr := asStrings(r["tags"]); len(arr) > 0 {
		fmt.Fprintf(&b, "\n**Tags:** %s\n", joinBackticked(arr))
	}

	fmt.Fprintf(&b, "\n## Provenance\n\n- **Verification status:** `%s`\n",
		asString(r["verification_status"]))
	if s := asString(r["verification_notes"]); s != "" {
		fmt.Fprintf(&b, "- **Notes:** %s\n", s)
	}
	if v := r["source_added_by"]; v != nil {
		fmt.Fprintf(&b, "- **Source added by:** `%v`\n", v)
	}
	if v := r["deleted_at"]; v != nil {
		fmt.Fprintf(&b, "- **Soft-deleted at:** `%v`\n", v)
	}

	return b.String()
}

func joinBackticked(arr []string) string {
	out := make([]string, len(arr))
	for i, v := range arr {
		out[i] = "`" + v + "`"
	}
	return strings.Join(out, " ")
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

// asObjectArray coerces a jsonb array of objects (as decoded by
// execute-query) into a []map[string]any. Returns nil if v is not such
// an array. Non-object elements are skipped.
func asObjectArray(v any) []map[string]any {
	arr, ok := v.([]any)
	if !ok {
		return nil
	}
	out := make([]map[string]any, 0, len(arr))
	for _, x := range arr {
		if m, ok := x.(map[string]any); ok {
			out = append(out, m)
		}
	}
	return out
}

// formatWhen renders a key_offerings predicate object (open-vocabulary
// shorthands `stage`, `industry`, `demographics`, `goals` → string
// arrays) as a compact one-liner: `stage=growth,late · industry=cpg`.
// Keys are sorted for deterministic output. Non-array values are
// stringified individually.
func formatWhen(when map[string]any) string {
	keys := make([]string, 0, len(when))
	for k := range when {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		vals := asStrings(when[k])
		if vals == nil {
			// Single scalar or unknown shape — stringify it.
			parts = append(parts, fmt.Sprintf("%s=%s", k, asString(when[k])))
			continue
		}
		parts = append(parts, fmt.Sprintf("%s=%s", k, strings.Join(vals, ",")))
	}
	return strings.Join(parts, " · ")
}

// =========================================================================
// HTTP / output / logging — same shape as list-resources.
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
