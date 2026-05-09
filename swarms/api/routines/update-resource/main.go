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

// ResourceUpdate uses the json.RawMessage carrier per writable field so
// we can distinguish "absent" from "explicit null/empty". A field is
// considered set iff its raw bytes are present and non-empty.
type ResourceUpdate struct {
	Id string `json:"id"`

	Title            json.RawMessage `json:"title,omitempty"`
	Slug             json.RawMessage `json:"slug,omitempty"`
	ShortDescription json.RawMessage `json:"short_description,omitempty"`
	LongDescription  json.RawMessage `json:"long_description,omitempty"`

	PrimaryService json.RawMessage `json:"primary_service,omitempty"`
	ServiceType    json.RawMessage `json:"service_type,omitempty"`

	TargetStage        json.RawMessage `json:"target_stage,omitempty"`
	TargetDemographics json.RawMessage `json:"target_demographics,omitempty"`
	IndustryFocus      json.RawMessage `json:"industry_focus,omitempty"`

	GeographicScope json.RawMessage `json:"geographic_scope,omitempty"`
	RegionsServed   json.RawMessage `json:"regions_served,omitempty"`
	CountiesServed  json.RawMessage `json:"counties_served,omitempty"`
	CitiesServed    json.RawMessage `json:"cities_served,omitempty"`
	Address         json.RawMessage `json:"address,omitempty"`
	Lat             json.RawMessage `json:"lat,omitempty"`
	Lng             json.RawMessage `json:"lng,omitempty"`

	Link            json.RawMessage `json:"link,omitempty"`
	ApplicationUrl  json.RawMessage `json:"application_url,omitempty"`
	ApplicationType json.RawMessage `json:"application_type,omitempty"`
	Email           json.RawMessage `json:"email,omitempty"`
	Phone           json.RawMessage `json:"phone,omitempty"`

	IsFree             json.RawMessage `json:"is_free,omitempty"`
	FeeSummary         json.RawMessage `json:"fee_summary,omitempty"`
	Deadlines          json.RawMessage `json:"deadlines,omitempty"`
	EligibilitySummary json.RawMessage `json:"eligibility_summary,omitempty"`

	KeyOfferings       json.RawMessage `json:"key_offerings,omitempty"`
	FundingAmountRange json.RawMessage `json:"funding_amount_range,omitempty"`
	FundingType        json.RawMessage `json:"funding_type,omitempty"`
	Tags               json.RawMessage `json:"tags,omitempty"`
	GoalsServed        json.RawMessage `json:"goals_served,omitempty"`

	VerificationStatus json.RawMessage `json:"verification_status,omitempty"`
	VerificationNotes  json.RawMessage `json:"verification_notes,omitempty"`
	SourceAddedBy      json.RawMessage `json:"source_added_by,omitempty"`

	NotableAlumni    json.RawMessage `json:"notable_alumni,omitempty"`
	AlumniSourceUrl  json.RawMessage `json:"alumni_source_url,omitempty"`
	AlumniCheckNotes json.RawMessage `json:"alumni_check_notes,omitempty"`
	ProgramsAttended json.RawMessage `json:"programs_attended,omitempty"`

	DescriptionOriginal json.RawMessage `json:"description_original,omitempty"`
	CommunitiesOriginal json.RawMessage `json:"communities_original,omitempty"`
	IndustriesOriginal  json.RawMessage `json:"industries_original,omitempty"`
	LocationsOriginal   json.RawMessage `json:"locations_original,omitempty"`
	TopicsOriginal      json.RawMessage `json:"topics_original,omitempty"`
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
	routinePath  = "/hackathon/api/update-resource"
	databaseName = "hackathon"
)

// =========================================================================
// Closed-enum vocabularies (mirrors data model + migration)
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

type validationFailure struct {
	Field string
	Value string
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

	if len(ctx.Body) == 0 || string(ctx.Body) == "null" {
		outputError("request body is required", 400)
		return
	}

	var upd ResourceUpdate
	if err := json.Unmarshal(ctx.Body, &upd); err != nil {
		outputError("failed to parse request body: "+err.Error(), 400)
		return
	}

	logInfo(ctx, "routine_start", map[string]any{"id": upd.Id})
	startTime := time.Now()

	if upd.Id == "" {
		outputError("id is required", 400)
		return
	}

	// Validate every enum-typed field that's set.
	if v, ok := decodeStringField(upd.PrimaryService, "primary_service"); ok {
		if fail := validateEnumValue("primary_service", v, enumServiceType); fail != nil {
			emitEnumError(fail)
			return
		}
	} else if upd.PrimaryService != nil && !ok {
		outputError("primary_service must be a string", 400)
		return
	}
	if v, ok := decodeStringField(upd.GeographicScope, "geographic_scope"); ok {
		if fail := validateEnumValue("geographic_scope", v, enumGeographicScope); fail != nil {
			emitEnumError(fail)
			return
		}
	} else if upd.GeographicScope != nil && !ok {
		outputError("geographic_scope must be a string", 400)
		return
	}
	if v, ok := decodeStringField(upd.ApplicationType, "application_type"); ok {
		if v != "" {
			if fail := validateEnumValue("application_type", v, enumApplicationType); fail != nil {
				emitEnumError(fail)
				return
			}
		}
	}
	if v, ok := decodeStringField(upd.VerificationStatus, "verification_status"); ok {
		if fail := validateEnumValue("verification_status", v, enumVerificationStatus); fail != nil {
			emitEnumError(fail)
			return
		}
	}
	if v, ok := decodeStringField(upd.SourceAddedBy, "source_added_by"); ok {
		if v != "" {
			if fail := validateEnumValue("source_added_by", v, enumSourceAddedBy); fail != nil {
				emitEnumError(fail)
				return
			}
		}
	}
	if arr, ok := decodeStringArray(upd.ServiceType, "service_type"); ok {
		if fail := validateEnumSet("service_type", arr, enumServiceType); fail != nil {
			emitEnumError(fail)
			return
		}
	}
	if arr, ok := decodeStringArray(upd.TargetStage, "target_stage"); ok {
		if fail := validateEnumSet("target_stage", arr, enumTargetStage); fail != nil {
			emitEnumError(fail)
			return
		}
	}
	if arr, ok := decodeStringArray(upd.TargetDemographics, "target_demographics"); ok {
		if fail := validateEnumSet("target_demographics", arr, enumTargetDemographics); fail != nil {
			emitEnumError(fail)
			return
		}
	}
	if arr, ok := decodeStringArray(upd.IndustryFocus, "industry_focus"); ok {
		if fail := validateEnumSet("industry_focus", arr, enumIndustryFocus); fail != nil {
			emitEnumError(fail)
			return
		}
	}
	if arr, ok := decodeStringArray(upd.RegionsServed, "regions_served"); ok {
		if fail := validateEnumSet("regions_served", arr, enumRegionsServed); fail != nil {
			emitEnumError(fail)
			return
		}
	}
	if arr, ok := decodeStringArray(upd.FundingType, "funding_type"); ok {
		if fail := validateEnumSet("funding_type", arr, enumFundingType); fail != nil {
			emitEnumError(fail)
			return
		}
	}
	if arr, ok := decodeStringArray(upd.GoalsServed, "goals_served"); ok {
		if fail := validateEnumSet("goals_served", arr, enumGoalsServed); fail != nil {
			emitEnumError(fail)
			return
		}
	}
	if upd.KeyOfferings != nil {
		if err := validateKeyOfferings(upd.KeyOfferings); err != nil {
			outputError(err.Error(), 400)
			return
		}
	}

	// Build the SET clause from whichever fields were provided.
	setClauses, params, err := buildSetClause(&upd)
	if err != nil {
		outputError(err.Error(), 400)
		return
	}
	if len(setClauses) == 0 {
		outputError("no updatable fields provided", 400)
		return
	}

	// updated_at is always bumped.
	setClauses = append(setClauses, "updated_at = now()")

	// id binding goes last.
	params = append(params, upd.Id)
	idIdx := len(params)

	query := fmt.Sprintf(
		"UPDATE resources SET %s WHERE id = $%d RETURNING %s",
		strings.Join(setClauses, ", "),
		idIdx,
		resourceColumnList(),
	)

	respBody, err := callExecuteQuery(ctx, ExecuteQueryRequest{
		Action:   "query",
		Database: databaseName,
		Query:    query,
		Params:   params,
	})
	if err != nil {
		logError(ctx, "update_failed", map[string]any{"error": err.Error()})
		outputError("update failed: "+err.Error(), 500)
		return
	}
	var qr QueryResponse
	if err := json.Unmarshal(respBody, &qr); err != nil {
		outputError("failed to parse update response: "+err.Error(), 500)
		return
	}
	if qr.Error != "" {
		if qr.Code == "23505" {
			logError(ctx, "update_unique_violation", map[string]any{"error": qr.Error})
			outputError("slug collision: "+qr.Error, 409)
			return
		}
		logError(ctx, "update_error", map[string]any{"error": qr.Error, "code": qr.Code})
		outputError("update error: "+qr.Error, 500)
		return
	}
	if len(qr.Rows) == 0 {
		outputError("resource not found", 404)
		return
	}

	resource := rowToResource(qr.Rows[0])

	logInfo(ctx, "routine_complete", map[string]any{
		"id":         resource["id"],
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	writeJSON(map[string]any{"resource": resource}, 200)
}

// =========================================================================
// SET-clause builder
// =========================================================================

func buildSetClause(u *ResourceUpdate) ([]string, []any, error) {
	clauses := []string{}
	params := []any{}

	addPlain := func(col string, raw json.RawMessage) error {
		if raw == nil {
			return nil
		}
		var v any
		if err := json.Unmarshal(raw, &v); err != nil {
			return fmt.Errorf("invalid %s: %v", col, err)
		}
		params = append(params, v)
		clauses = append(clauses, fmt.Sprintf("%s = $%d", col, len(params)))
		return nil
	}
	addCast := func(col, cast string, raw json.RawMessage) error {
		if raw == nil {
			return nil
		}
		var v any
		if err := json.Unmarshal(raw, &v); err != nil {
			return fmt.Errorf("invalid %s: %v", col, err)
		}
		params = append(params, v)
		clauses = append(clauses, fmt.Sprintf("%s = $%d::%s", col, len(params), cast))
		return nil
	}
	addArrayCast := func(col, cast string, raw json.RawMessage) error {
		if raw == nil {
			return nil
		}
		var arr []string
		if err := json.Unmarshal(raw, &arr); err != nil {
			return fmt.Errorf("invalid %s: must be a string array (%v)", col, err)
		}
		if arr == nil {
			arr = []string{}
		}
		params = append(params, arr)
		clauses = append(clauses, fmt.Sprintf("%s = $%d::%s", col, len(params), cast))
		return nil
	}
	addJSONB := func(col string, raw json.RawMessage) error {
		if raw == nil {
			return nil
		}
		// Pass the raw JSON straight through as a string and cast.
		params = append(params, string(raw))
		clauses = append(clauses, fmt.Sprintf("%s = $%d::jsonb", col, len(params)))
		return nil
	}

	if err := addPlain("title", u.Title); err != nil {
		return nil, nil, err
	}
	if err := addPlain("slug", u.Slug); err != nil {
		return nil, nil, err
	}
	if err := addPlain("short_description", u.ShortDescription); err != nil {
		return nil, nil, err
	}
	if err := addPlain("long_description", u.LongDescription); err != nil {
		return nil, nil, err
	}

	if err := addPlain("primary_service", u.PrimaryService); err != nil {
		return nil, nil, err
	}
	if err := addArrayCast("service_type", "text[]", u.ServiceType); err != nil {
		return nil, nil, err
	}

	if err := addArrayCast("target_stage", "text[]", u.TargetStage); err != nil {
		return nil, nil, err
	}
	if err := addArrayCast("target_demographics", "text[]", u.TargetDemographics); err != nil {
		return nil, nil, err
	}
	if err := addArrayCast("industry_focus", "text[]", u.IndustryFocus); err != nil {
		return nil, nil, err
	}

	if err := addPlain("geographic_scope", u.GeographicScope); err != nil {
		return nil, nil, err
	}
	if err := addArrayCast("regions_served", "text[]", u.RegionsServed); err != nil {
		return nil, nil, err
	}
	if err := addArrayCast("counties_served", "text[]", u.CountiesServed); err != nil {
		return nil, nil, err
	}
	if err := addArrayCast("cities_served", "text[]", u.CitiesServed); err != nil {
		return nil, nil, err
	}
	if err := addPlain("address", u.Address); err != nil {
		return nil, nil, err
	}
	if err := addPlain("lat", u.Lat); err != nil {
		return nil, nil, err
	}
	if err := addPlain("lng", u.Lng); err != nil {
		return nil, nil, err
	}

	if err := addPlain("link", u.Link); err != nil {
		return nil, nil, err
	}
	if err := addPlain("application_url", u.ApplicationUrl); err != nil {
		return nil, nil, err
	}
	// application_type is an enum column — pass NULL through if explicit
	// JSON null was sent, otherwise plain string.
	if err := addCast("application_type", "resource_application_type", u.ApplicationType); err != nil {
		return nil, nil, err
	}
	if err := addPlain("email", u.Email); err != nil {
		return nil, nil, err
	}
	if err := addPlain("phone", u.Phone); err != nil {
		return nil, nil, err
	}

	if err := addPlain("is_free", u.IsFree); err != nil {
		return nil, nil, err
	}
	if err := addPlain("fee_summary", u.FeeSummary); err != nil {
		return nil, nil, err
	}
	if err := addPlain("deadlines", u.Deadlines); err != nil {
		return nil, nil, err
	}
	if err := addPlain("eligibility_summary", u.EligibilitySummary); err != nil {
		return nil, nil, err
	}

	if err := addJSONB("key_offerings", u.KeyOfferings); err != nil {
		return nil, nil, err
	}
	if err := addPlain("funding_amount_range", u.FundingAmountRange); err != nil {
		return nil, nil, err
	}
	if err := addArrayCast("funding_type", "text[]", u.FundingType); err != nil {
		return nil, nil, err
	}
	if err := addArrayCast("tags", "text[]", u.Tags); err != nil {
		return nil, nil, err
	}
	if err := addArrayCast("goals_served", "text[]", u.GoalsServed); err != nil {
		return nil, nil, err
	}

	if err := addPlain("verification_status", u.VerificationStatus); err != nil {
		return nil, nil, err
	}
	if err := addPlain("verification_notes", u.VerificationNotes); err != nil {
		return nil, nil, err
	}
	// source_added_by is enum + nullable; pass JSON null through.
	if err := addCast("source_added_by", "resource_source_added_by", u.SourceAddedBy); err != nil {
		return nil, nil, err
	}

	// Bumps verified_at-style fields are not modelled in the schema; the
	// spec mentions verification_notes is updatable above.

	if err := addJSONB("notable_alumni", u.NotableAlumni); err != nil {
		return nil, nil, err
	}
	if err := addPlain("alumni_source_url", u.AlumniSourceUrl); err != nil {
		return nil, nil, err
	}
	if err := addPlain("alumni_check_notes", u.AlumniCheckNotes); err != nil {
		return nil, nil, err
	}
	if err := addJSONB("programs_attended", u.ProgramsAttended); err != nil {
		return nil, nil, err
	}

	if err := addPlain("description_original", u.DescriptionOriginal); err != nil {
		return nil, nil, err
	}
	if err := addPlain("communities_original", u.CommunitiesOriginal); err != nil {
		return nil, nil, err
	}
	if err := addPlain("industries_original", u.IndustriesOriginal); err != nil {
		return nil, nil, err
	}
	if err := addPlain("locations_original", u.LocationsOriginal); err != nil {
		return nil, nil, err
	}
	if err := addPlain("topics_original", u.TopicsOriginal); err != nil {
		return nil, nil, err
	}

	return clauses, params, nil
}

// =========================================================================
// Decoding helpers
// =========================================================================

// decodeStringField extracts a string value from a raw JSON message.
// Returns ("", true) for null, ("value", true) for a string, and
// ("", false) for any other type.
func decodeStringField(raw json.RawMessage, _ string) (string, bool) {
	if raw == nil {
		return "", false
	}
	if string(raw) == "null" {
		return "", true
	}
	var s string
	if err := json.Unmarshal(raw, &s); err != nil {
		return "", false
	}
	return s, true
}

func decodeStringArray(raw json.RawMessage, _ string) ([]string, bool) {
	if raw == nil {
		return nil, false
	}
	if string(raw) == "null" {
		return []string{}, true
	}
	var arr []string
	if err := json.Unmarshal(raw, &arr); err != nil {
		return nil, false
	}
	return arr, true
}

func validateEnumValue(field, v string, vocab map[string]bool) *validationFailure {
	if v == "" {
		return nil
	}
	if !vocab[v] {
		return &validationFailure{Field: field, Value: v}
	}
	return nil
}

func validateEnumSet(field string, values []string, vocab map[string]bool) *validationFailure {
	for _, v := range values {
		if !vocab[v] {
			return &validationFailure{Field: field, Value: v}
		}
	}
	return nil
}

// validateKeyOfferings checks that key_offerings is an array of objects
// with a non-empty string `text` field and an optional `when` field that,
// when present and not null, is a JSON object. The `when` shape is
// intentionally open per the /hackathon/resource model — keys and values
// inside `when` are not validated against any vocabulary.
func validateKeyOfferings(raw json.RawMessage) error {
	if len(raw) == 0 || string(raw) == "null" {
		return nil
	}
	var items []map[string]json.RawMessage
	if err := json.Unmarshal(raw, &items); err != nil {
		return fmt.Errorf("invalid key_offerings: must be an array of objects (%v)", err)
	}
	for i, item := range items {
		textRaw, hasText := item["text"]
		if !hasText {
			return fmt.Errorf("invalid key_offerings[%d]: missing required field \"text\"", i)
		}
		var text string
		if err := json.Unmarshal(textRaw, &text); err != nil {
			return fmt.Errorf("invalid key_offerings[%d].text: must be a string (%v)", i, err)
		}
		if strings.TrimSpace(text) == "" {
			return fmt.Errorf("invalid key_offerings[%d].text: must be non-empty", i)
		}
		if whenRaw, ok := item["when"]; ok && len(whenRaw) > 0 && string(whenRaw) != "null" {
			var whenObj map[string]json.RawMessage
			if err := json.Unmarshal(whenRaw, &whenObj); err != nil {
				return fmt.Errorf("invalid key_offerings[%d].when: must be a JSON object or null (%v)", i, err)
			}
			_ = whenObj
		}
	}
	return nil
}

// =========================================================================
// Resource projection — same as list/get/create.
// =========================================================================

func resourceColumnList() string {
	return strings.Join([]string{
		"id", "slug", "title",
		"short_description", "long_description",
		"primary_service", "service_type",
		"target_stage", "target_demographics", "industry_focus",
		"geographic_scope", "regions_served", "counties_served", "cities_served",
		"address", "lat", "lng",
		"link", "application_url", "application_type", "email", "phone",
		"is_free", "fee_summary", "deadlines", "eligibility_summary",
		"key_offerings", "funding_amount_range", "funding_type", "tags",
		"goals_served",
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
	out["key_offerings"] = row["key_offerings"]
	out["funding_amount_range"] = stringOrEmpty(row["funding_amount_range"])
	out["funding_type"] = stringArray(row["funding_type"])
	out["tags"] = stringArray(row["tags"])
	out["goals_served"] = stringArray(row["goals_served"])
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
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json": map[string]any{
			"error": fmt.Sprintf("invalid %s value: %q", v.Field, v.Value),
			"field": v.Field,
			"value": v.Value,
		},
		"_statusCode": 400,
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
