package main

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"regexp"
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

// =========================================================================
// Resource input — every writable field on the data model.
// Pointer types let us distinguish "absent" from "zero value" so that the
// caller can pass partial input without us defaulting silently.
// =========================================================================

// KeyOffering matches the jsonb shape declared on /hackathon/resource:
// `text` is required, `when` is an open predicate object (or null/absent).
// `When` is RawMessage so unknown keys/values inside it pass through
// verbatim — the model deliberately does not lock down the predicate.
type KeyOffering struct {
	Text string          `json:"text"`
	When json.RawMessage `json:"when,omitempty"`
}

type ResourceInput struct {
	// Identity (id and slug are derived if not provided)
	Id    string `json:"id,omitempty"`
	Slug  string `json:"slug,omitempty"`
	Title string `json:"title"`

	// Descriptions
	ShortDescription string `json:"short_description,omitempty"`
	LongDescription  string `json:"long_description,omitempty"`

	// Service classification
	PrimaryService string   `json:"primary_service"`
	ServiceType    []string `json:"service_type,omitempty"`

	// Audience
	TargetStage        []string `json:"target_stage,omitempty"`
	TargetDemographics []string `json:"target_demographics,omitempty"`
	IndustryFocus      []string `json:"industry_focus,omitempty"`

	// Geography
	GeographicScope string   `json:"geographic_scope"`
	RegionsServed   []string `json:"regions_served,omitempty"`
	CountiesServed  []string `json:"counties_served,omitempty"`
	CitiesServed    []string `json:"cities_served,omitempty"`
	Address         string   `json:"address,omitempty"`
	Lat             *float64 `json:"lat,omitempty"`
	Lng             *float64 `json:"lng,omitempty"`

	// Contact & application
	Link            string `json:"link,omitempty"`
	ApplicationUrl  string `json:"application_url,omitempty"`
	ApplicationType string `json:"application_type,omitempty"`
	Email           string `json:"email,omitempty"`
	Phone           string `json:"phone,omitempty"`

	// Cost & eligibility
	IsFree             *bool  `json:"is_free,omitempty"`
	FeeSummary         string `json:"fee_summary,omitempty"`
	Deadlines          string `json:"deadlines,omitempty"`
	EligibilitySummary string `json:"eligibility_summary,omitempty"`

	// Offerings
	// key_offerings is jsonb; each item is { text, when? } where `when` is
	// an open predicate object (or null/absent). Use json.RawMessage on `when`
	// so unknown keys/values pass through to the DB verbatim.
	KeyOfferings       []KeyOffering `json:"key_offerings,omitempty"`
	FundingAmountRange string        `json:"funding_amount_range,omitempty"`
	FundingType        []string      `json:"funding_type,omitempty"`
	Tags               []string      `json:"tags,omitempty"`

	// Goals (founder-facing primary filter facet; required, non-empty)
	GoalsServed []string `json:"goals_served"`

	// Provenance & verification
	VerificationStatus string `json:"verification_status,omitempty"`
	VerificationNotes  string `json:"verification_notes,omitempty"`
	SourceAddedBy      string `json:"source_added_by,omitempty"`

	// Alumni / programs
	NotableAlumni    json.RawMessage `json:"notable_alumni,omitempty"`
	AlumniSourceUrl  string          `json:"alumni_source_url,omitempty"`
	AlumniCheckNotes string          `json:"alumni_check_notes,omitempty"`
	ProgramsAttended json.RawMessage `json:"programs_attended,omitempty"`

	// Raw audit fields
	DescriptionOriginal string `json:"description_original,omitempty"`
	CommunitiesOriginal string `json:"communities_original,omitempty"`
	IndustriesOriginal  string `json:"industries_original,omitempty"`
	LocationsOriginal   string `json:"locations_original,omitempty"`
	TopicsOriginal      string `json:"topics_original,omitempty"`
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
	routinePath  = "/hackathon/api/create-resource"
	databaseName = "hackathon"
)

// =========================================================================
// Closed-enum vocabularies (mirrors the data model + migration)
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
	enumVerificationStatus = map[string]bool{
		"verified": true, "inferred": true,
	}
	enumSourceAddedBy = map[string]bool{
		"original": true, "net-new": true,
	}
	enumGoalsServed = map[string]bool{
		"validate-idea": true, "learn-business-basics": true, "find-customers": true,
		"find-space": true, "get-grant": true, "get-investment": true,
		"get-loan": true, "get-sbir-research-funding": true, "hire-and-train": true,
		"legal-and-ip": true, "scale-operations": true, "win-government-contracts": true,
		"export-international": true,
	}
)

// validationFailure pairs a field name with a bad value for clean 400s.
type validationFailure struct {
	Field string
	Value string
}

func validateEnumSet(field string, values []string, vocab map[string]bool) *validationFailure {
	for _, v := range values {
		if !vocab[v] {
			return &validationFailure{Field: field, Value: v}
		}
	}
	return nil
}

func validateEnum(field, v string, vocab map[string]bool) *validationFailure {
	if v == "" {
		return nil
	}
	if !vocab[v] {
		return &validationFailure{Field: field, Value: v}
	}
	return nil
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

	var input ResourceInput
	if len(ctx.Body) == 0 || string(ctx.Body) == "null" {
		outputError("request body is required", 400)
		return
	}
	if err := json.Unmarshal(ctx.Body, &input); err != nil {
		outputError("failed to parse request body: "+err.Error(), 400)
		return
	}

	logInfo(ctx, "routine_start", map[string]any{"title": input.Title})
	startTime := time.Now()

	// Required fields per the data model.
	if strings.TrimSpace(input.Title) == "" {
		outputError("title is required", 400)
		return
	}
	if input.PrimaryService == "" {
		outputError("primary_service is required", 400)
		return
	}
	if input.GeographicScope == "" {
		outputError("geographic_scope is required", 400)
		return
	}
	if len(input.GoalsServed) == 0 {
		outputError("goals_served is required and must contain at least one value", 400)
		return
	}

	// Enum validation. A failure echoes the offending field name.
	if v := validateEnum("primary_service", input.PrimaryService, enumServiceType); v != nil {
		emitEnumError(v)
		return
	}
	if v := validateEnum("geographic_scope", input.GeographicScope, enumGeographicScope); v != nil {
		emitEnumError(v)
		return
	}
	if v := validateEnum("application_type", input.ApplicationType, enumApplicationType); v != nil {
		emitEnumError(v)
		return
	}
	if input.VerificationStatus != "" {
		if v := validateEnum("verification_status", input.VerificationStatus, enumVerificationStatus); v != nil {
			emitEnumError(v)
			return
		}
	}
	if input.SourceAddedBy != "" {
		if v := validateEnum("source_added_by", input.SourceAddedBy, enumSourceAddedBy); v != nil {
			emitEnumError(v)
			return
		}
	}
	if v := validateEnumSet("service_type", input.ServiceType, enumServiceType); v != nil {
		emitEnumError(v)
		return
	}
	if v := validateEnumSet("target_stage", input.TargetStage, enumTargetStage); v != nil {
		emitEnumError(v)
		return
	}
	if v := validateEnumSet("target_demographics", input.TargetDemographics, enumTargetDemographics); v != nil {
		emitEnumError(v)
		return
	}
	if v := validateEnumSet("industry_focus", input.IndustryFocus, enumIndustryFocus); v != nil {
		emitEnumError(v)
		return
	}
	if v := validateEnumSet("regions_served", input.RegionsServed, enumRegionsServed); v != nil {
		emitEnumError(v)
		return
	}
	if v := validateEnumSet("funding_type", input.FundingType, enumFundingType); v != nil {
		emitEnumError(v)
		return
	}
	if v := validateEnumSet("goals_served", input.GoalsServed, enumGoalsServed); v != nil {
		emitEnumError(v)
		return
	}

	// key_offerings: each item must have non-empty `text`; `when` (if
	// present and non-null) must be a JSON object. Keys and values inside
	// `when` are intentionally NOT validated — the model declares it as an
	// open predicate.
	for i, ko := range input.KeyOfferings {
		if strings.TrimSpace(ko.Text) == "" {
			outputJSONStatus(map[string]any{
				"error": fmt.Sprintf("key_offerings[%d].text is required", i),
				"field": fmt.Sprintf("key_offerings[%d].text", i),
			}, 400)
			return
		}
		if len(ko.When) > 0 && string(ko.When) != "null" {
			trimmed := bytes.TrimSpace(ko.When)
			if len(trimmed) == 0 || trimmed[0] != '{' {
				outputJSONStatus(map[string]any{
					"error": fmt.Sprintf("key_offerings[%d].when must be an object or null", i),
					"field": fmt.Sprintf("key_offerings[%d].when", i),
				}, 400)
				return
			}
			var probe map[string]json.RawMessage
			if err := json.Unmarshal(ko.When, &probe); err != nil {
				outputJSONStatus(map[string]any{
					"error": fmt.Sprintf("key_offerings[%d].when must be a valid JSON object: %s", i, err.Error()),
					"field": fmt.Sprintf("key_offerings[%d].when", i),
				}, 400)
				return
			}
		}
	}

	// service_type[] must include primary_service per the data model.
	if !containsString(input.ServiceType, input.PrimaryService) {
		input.ServiceType = append([]string{input.PrimaryService}, input.ServiceType...)
	}

	// Default verification_status. DB default is 'inferred'; we set it
	// explicitly so the response is deterministic.
	if input.VerificationStatus == "" {
		input.VerificationStatus = "inferred"
	}

	// Generate id if not provided. Net-new entries follow the source
	// convention of "NN_<8 hex>".
	if input.Id == "" {
		input.Id = generateID()
	}

	// Generate slug from title; ensure uniqueness with -2, -3 suffixes.
	baseSlug := input.Slug
	if baseSlug == "" {
		baseSlug = generateSlug(input.Title)
	} else {
		baseSlug = generateSlug(baseSlug)
	}
	uniqueSlug, err := ensureUniqueSlug(ctx, baseSlug)
	if err != nil {
		logError(ctx, "slug_generation_failed", map[string]any{"error": err.Error()})
		outputError("failed to generate unique slug: "+err.Error(), 500)
		return
	}
	input.Slug = uniqueSlug

	// Build INSERT.
	cols, vals, params := buildInsert(&input)

	// Add RETURNING with the canonical column list.
	query := fmt.Sprintf(
		"INSERT INTO resources (%s) VALUES (%s) RETURNING %s",
		strings.Join(cols, ", "),
		strings.Join(vals, ", "),
		resourceColumnList(),
	)

	respBody, err := callExecuteQuery(ctx, ExecuteQueryRequest{
		Action:   "query",
		Database: databaseName,
		Query:    query,
		Params:   params,
	})
	if err != nil {
		logError(ctx, "insert_failed", map[string]any{"error": err.Error()})
		outputError("insert failed: "+err.Error(), 500)
		return
	}
	var qr QueryResponse
	if err := json.Unmarshal(respBody, &qr); err != nil {
		outputError("failed to parse insert response: "+err.Error(), 500)
		return
	}
	if qr.Error != "" {
		// 23505 unique_violation — slug or id collision after our retry loop.
		if qr.Code == "23505" {
			logError(ctx, "insert_unique_violation", map[string]any{
				"error": qr.Error, "code": qr.Code,
			})
			outputError("slug or id collision: "+qr.Error, 409)
			return
		}
		logError(ctx, "insert_error", map[string]any{"error": qr.Error, "code": qr.Code})
		outputError("insert error: "+qr.Error, 500)
		return
	}
	if len(qr.Rows) == 0 {
		outputError("insert returned no rows", 500)
		return
	}

	resource := rowToResource(qr.Rows[0])

	logInfo(ctx, "routine_complete", map[string]any{
		"id":         resource["id"],
		"slug":       resource["slug"],
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	writeJSON(map[string]any{"resource": resource}, 201)
}

// =========================================================================
// INSERT builder
// =========================================================================

// buildInsert produces parallel column-name, placeholder, and param slices.
// All columns the data model marks as required are always present; optional
// columns are included only when set (or, for arrays, even when empty so
// that the DB column gets `'{}'` rather than NULL — matching the schema's
// NOT NULL DEFAULT '{}' constraints).
func buildInsert(in *ResourceInput) (cols, vals []string, params []any) {
	add := func(col string, v any) {
		params = append(params, v)
		cols = append(cols, col)
		vals = append(vals, fmt.Sprintf("$%d", len(params)))
	}
	addCast := func(col string, v any, cast string) {
		params = append(params, v)
		cols = append(cols, col)
		vals = append(vals, fmt.Sprintf("$%d::%s", len(params), cast))
	}

	add("id", in.Id)
	add("slug", in.Slug)
	add("title", in.Title)

	if in.ShortDescription != "" {
		add("short_description", in.ShortDescription)
	}
	if in.LongDescription != "" {
		add("long_description", in.LongDescription)
	}

	add("primary_service", in.PrimaryService)
	addCast("service_type", emptyIfNil(in.ServiceType), "text[]")

	addCast("target_stage", emptyIfNil(in.TargetStage), "text[]")
	addCast("target_demographics", emptyIfNil(in.TargetDemographics), "text[]")
	addCast("industry_focus", emptyIfNil(in.IndustryFocus), "text[]")

	addCast("goals_served", emptyIfNil(in.GoalsServed), "text[]")

	add("geographic_scope", in.GeographicScope)
	addCast("regions_served", emptyIfNil(in.RegionsServed), "text[]")
	addCast("counties_served", emptyIfNil(in.CountiesServed), "text[]")
	addCast("cities_served", emptyIfNil(in.CitiesServed), "text[]")

	if in.Address != "" {
		add("address", in.Address)
	}
	if in.Lat != nil {
		add("lat", *in.Lat)
	}
	if in.Lng != nil {
		add("lng", *in.Lng)
	}

	if in.Link != "" {
		add("link", in.Link)
	}
	if in.ApplicationUrl != "" {
		add("application_url", in.ApplicationUrl)
	}
	if in.ApplicationType != "" {
		add("application_type", in.ApplicationType)
	}
	if in.Email != "" {
		add("email", in.Email)
	}
	if in.Phone != "" {
		add("phone", in.Phone)
	}

	if in.IsFree != nil {
		add("is_free", *in.IsFree)
	}
	if in.FeeSummary != "" {
		add("fee_summary", in.FeeSummary)
	}
	if in.Deadlines != "" {
		add("deadlines", in.Deadlines)
	}
	if in.EligibilitySummary != "" {
		add("eligibility_summary", in.EligibilitySummary)
	}

	// key_offerings is jsonb; marshal the slice and cast. Empty/nil
	// becomes '[]'::jsonb (the column is NOT NULL DEFAULT '[]'::jsonb).
	koJSON, _ := json.Marshal(emptyKeyOfferings(in.KeyOfferings))
	addCast("key_offerings", string(koJSON), "jsonb")
	if in.FundingAmountRange != "" {
		add("funding_amount_range", in.FundingAmountRange)
	}
	addCast("funding_type", emptyIfNil(in.FundingType), "text[]")
	addCast("tags", emptyIfNil(in.Tags), "text[]")

	add("verification_status", in.VerificationStatus)
	if in.VerificationNotes != "" {
		add("verification_notes", in.VerificationNotes)
	}
	if in.SourceAddedBy != "" {
		add("source_added_by", in.SourceAddedBy)
	}

	if len(in.NotableAlumni) > 0 {
		addCast("notable_alumni", string(in.NotableAlumni), "jsonb")
	}
	if in.AlumniSourceUrl != "" {
		add("alumni_source_url", in.AlumniSourceUrl)
	}
	if in.AlumniCheckNotes != "" {
		add("alumni_check_notes", in.AlumniCheckNotes)
	}
	if len(in.ProgramsAttended) > 0 {
		addCast("programs_attended", string(in.ProgramsAttended), "jsonb")
	}

	if in.DescriptionOriginal != "" {
		add("description_original", in.DescriptionOriginal)
	}
	if in.CommunitiesOriginal != "" {
		add("communities_original", in.CommunitiesOriginal)
	}
	if in.IndustriesOriginal != "" {
		add("industries_original", in.IndustriesOriginal)
	}
	if in.LocationsOriginal != "" {
		add("locations_original", in.LocationsOriginal)
	}
	if in.TopicsOriginal != "" {
		add("topics_original", in.TopicsOriginal)
	}

	return cols, vals, params
}

func emptyIfNil(arr []string) []string {
	if arr == nil {
		return []string{}
	}
	return arr
}

func emptyKeyOfferings(arr []KeyOffering) []KeyOffering {
	if arr == nil {
		return []KeyOffering{}
	}
	return arr
}

func containsString(arr []string, s string) bool {
	for _, v := range arr {
		if v == s {
			return true
		}
	}
	return false
}

// =========================================================================
// Slug + id generation
// =========================================================================

var nonSlugChars = regexp.MustCompile(`[^a-z0-9]+`)

func generateSlug(s string) string {
	s = strings.ToLower(s)
	s = nonSlugChars.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-")
	if s == "" {
		s = "resource"
	}
	if len(s) > 200 {
		s = s[:200]
		s = strings.TrimRight(s, "-")
	}
	return s
}

// ensureUniqueSlug appends -2, -3, … until the slug is free.
func ensureUniqueSlug(ctx RoutineContext, base string) (string, error) {
	candidate := base
	suffix := 2
	for i := 0; i < 100; i++ {
		body, err := callExecuteQuery(ctx, ExecuteQueryRequest{
			Action:   "query",
			Database: databaseName,
			Query:    "SELECT 1 AS hit FROM resources WHERE slug = $1 LIMIT 1",
			Params:   []any{candidate},
		})
		if err != nil {
			return "", err
		}
		var qr QueryResponse
		if err := json.Unmarshal(body, &qr); err != nil {
			return "", fmt.Errorf("parse slug-check response: %v", err)
		}
		if qr.Error != "" {
			return "", fmt.Errorf("slug check: %s", qr.Error)
		}
		if len(qr.Rows) == 0 {
			return candidate, nil
		}
		candidate = fmt.Sprintf("%s-%d", base, suffix)
		suffix++
	}
	return "", fmt.Errorf("could not find unique slug after 100 attempts")
}

func generateID() string {
	b := make([]byte, 4)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("NN_%d", time.Now().UnixNano())
	}
	return "NN_" + hex.EncodeToString(b)
}

// =========================================================================
// Resource projection — same as list/get/update.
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
	// key_offerings is jsonb — pass the parsed value through verbatim.
	out["key_offerings"] = row["key_offerings"]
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
// HTTP / output / logging
// =========================================================================

func emitEnumError(v *validationFailure) {
	outputJSONStatus(map[string]any{
		"error": fmt.Sprintf("invalid %s value: %q", v.Field, v.Value),
		"field": v.Field,
		"value": v.Value,
	}, 400)
}

func writeJSON(data any, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json":       data,
		"_statusCode": status,
	})
}

func outputJSONStatus(data any, status int) {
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
