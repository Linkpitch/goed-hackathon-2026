package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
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

const routinePath = "/hackathon/api/claim-startup"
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
	ClaimStatus              string  `json:"claim_status"`
	ClaimID                  *string `json:"claim_id,omitempty"`
	UserDomain               string  `json:"user_domain,omitempty"`
	WebsiteDomain            string  `json:"website_domain,omitempty"`
	Error                    string  `json:"error,omitempty"`
	PrimaryUserEmailRedacted string  `json:"primary_user_email_redacted,omitempty"`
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

	hasId := strings.TrimSpace(req.Id) != ""
	hasSlug := strings.TrimSpace(req.Slug) != ""
	if !hasId && !hasSlug {
		outputError("id or slug is required", 400)
		return
	}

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

	// Load startup.
	var startup map[string]any
	if hasId {
		startup, err = fetchStartupSummary(ctx, "id", strings.TrimSpace(req.Id))
	} else {
		startup, err = fetchStartupSummary(ctx, "slug", strings.TrimSpace(req.Slug))
	}
	if err != nil {
		logError(ctx, "startup_fetch_failed", map[string]any{"error": err.Error()})
		outputError("Failed to load startup: "+err.Error(), 500)
		return
	}
	if startup == nil {
		outputError("startup not found", 404)
		return
	}

	startupId := rowString(startup, "id")
	website := rowString(startup, "website")

	emailDomain := domainFromEmail(userEmail)
	websiteDomain := domainFromURL(website)

	// Idempotent path: if calling user already holds an active claim, return it.
	myClaim, err := fetchUserClaim(ctx, startupId, userId)
	if err != nil {
		logError(ctx, "my_claim_check_failed", map[string]any{"error": err.Error()})
		outputError("Failed to check existing claim: "+err.Error(), 500)
		return
	}
	if myClaim != nil {
		// Caller is already a claim-holder. Return existing state.
		isPrimary := boolFromAny(myClaim["is_primary"])
		claimId := rowString(myClaim, "id")
		status := "granted"
		if isPrimary {
			status = "primary"
		}
		logInfo(ctx, "routine_complete", map[string]any{
			"id":           startupId,
			"claim_status": status,
			"idempotent":   true,
			"durationMs":   time.Since(startTime).Milliseconds(),
		})
		outputJSON(Response{
			ClaimStatus: status,
			ClaimID:     &claimId,
		}, 200)
		return
	}

	// Domain check — required for new self-claims.
	if emailDomain == "" || websiteDomain == "" || emailDomain != websiteDomain {
		logInfo(ctx, "claim_denied_domain_mismatch", map[string]any{
			"id":             startupId,
			"user_domain":    emailDomain,
			"website_domain": websiteDomain,
		})
		outputJSON(Response{
			ClaimStatus:   "domain_mismatch",
			Error:         "domain mismatch",
			UserDomain:    emailDomain,
			WebsiteDomain: websiteDomain,
		}, 403)
		return
	}

	// Domains match. Look up the existing primary, if any.
	primary, err := fetchPrimaryClaim(ctx, startupId)
	if err != nil {
		logError(ctx, "primary_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to inspect existing claims: "+err.Error(), 500)
		return
	}

	if primary != nil {
		// Some other user is the primary — surface a redacted email and 409.
		primaryEmail := rowString(primary, "email")
		redacted := redactEmail(primaryEmail)
		logInfo(ctx, "claim_pending_existing_primary", map[string]any{
			"id":              startupId,
			"primary_user_id": rowString(primary, "user_id"),
		})
		outputJSON(Response{
			ClaimStatus:              "pending",
			Error:                    "another user is the primary owner",
			PrimaryUserEmailRedacted: redacted,
		}, 409)
		return
	}

	// No primary, domains match → insert primary claim.
	resp, err := runQuery(ctx,
		`INSERT INTO startup_owner_claims
		   (startup_id, user_id, email, email_domain, website_domain, is_primary)
		 VALUES ($1, $2, $3, $4, $5, true)
		 RETURNING id`,
		[]any{startupId, userId, userEmail, emailDomain, websiteDomain})
	if err != nil {
		// Race: another transaction grabbed primary just now.
		if strings.Contains(err.Error(), "uq_startup_owner_claims_primary") ||
			strings.Contains(err.Error(), "uq_startup_owner_claims_active") {
			outputJSON(Response{
				ClaimStatus: "pending",
				Error:       "another user just claimed primary",
			}, 409)
			return
		}
		logError(ctx, "claim_insert_failed", map[string]any{"error": err.Error()})
		outputError("Failed to insert claim: "+err.Error(), 500)
		return
	}
	if len(resp.Rows) == 0 {
		outputError("claim insert returned no row", 500)
		return
	}
	claimId := rowString(resp.Rows[0], "id")

	logInfo(ctx, "routine_complete", map[string]any{
		"id":           startupId,
		"claim_status": "primary",
		"claim_id":     claimId,
		"durationMs":   time.Since(startTime).Milliseconds(),
	})

	outputJSON(Response{
		ClaimStatus: "primary",
		ClaimID:     &claimId,
	}, 201)
}

// ============================================================================
// Domain & redaction helpers
// ============================================================================

func domainFromEmail(email string) string {
	i := strings.LastIndex(email, "@")
	if i < 0 || i == len(email)-1 {
		return ""
	}
	return strings.ToLower(strings.TrimSpace(email[i+1:]))
}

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

// redactEmail turns "jane@limitbreak.com" into "j***@limitbreak.com".
func redactEmail(email string) string {
	at := strings.LastIndex(email, "@")
	if at <= 0 {
		return ""
	}
	local := email[:at]
	domain := email[at:]
	if len(local) == 0 {
		return ""
	}
	return string(local[0]) + "***" + domain
}

// ============================================================================
// DB helpers
// ============================================================================

func fetchStartupSummary(ctx RoutineContext, column, value string) (map[string]any, error) {
	resp, err := runQuery(ctx,
		`SELECT id, slug, name, website FROM startups WHERE `+column+` = $1 LIMIT 1`,
		[]any{value})
	if err != nil {
		return nil, err
	}
	if len(resp.Rows) == 0 {
		return nil, nil
	}
	return resp.Rows[0], nil
}

func fetchUserClaim(ctx RoutineContext, startupId, userId string) (map[string]any, error) {
	resp, err := runQuery(ctx,
		`SELECT id, is_primary, claimed_at, email
		   FROM startup_owner_claims
		  WHERE startup_id = $1 AND user_id = $2 AND revoked_at IS NULL
		  LIMIT 1`,
		[]any{startupId, userId})
	if err != nil {
		return nil, err
	}
	if len(resp.Rows) == 0 {
		return nil, nil
	}
	return resp.Rows[0], nil
}

func fetchPrimaryClaim(ctx RoutineContext, startupId string) (map[string]any, error) {
	resp, err := runQuery(ctx,
		`SELECT id, user_id, email
		   FROM startup_owner_claims
		  WHERE startup_id = $1 AND is_primary = true AND revoked_at IS NULL
		  LIMIT 1`,
		[]any{startupId})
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
		return nil, fmt.Errorf("parse response: %w", err)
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
// Row helpers
// ============================================================================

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
