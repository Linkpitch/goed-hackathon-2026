// list-startup-claims: admin-only listing of every claim (active and
// revoked) for a given startup, joined twice against users — once for
// the claim owner, once for the granted-by user.
//
// Auth: validate session, then verify the user is an active row in
// admin_users (case-insensitive email match — middleware-level
// admin-required is the canonical gate, but we re-check inside the
// routine for defense-in-depth).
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

const (
	routinePath = "/hackathon/api/list-startup-claims"
	apiBase     = "http://localhost:4808"
)

// =========================================================================
// Wire types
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
	ProjectName      string              `json:"projectName,omitempty"`
}

type Request struct {
	StartupID string `json:"startup_id"`
}

type ClaimRow struct {
	ClaimID             string  `json:"claim_id"`
	UserID              string  `json:"user_id"`
	UserEmail           string  `json:"user_email"`
	IsPrimary           bool    `json:"is_primary"`
	ClaimedAt           string  `json:"claimed_at"`
	RevokedAt           *string `json:"revoked_at"`
	GrantedByUserEmail  *string `json:"granted_by_user_email"`
}

// --- shared internal-call types (config-watcher / validate-session / execute-query) ---

type configWatcherRequest struct {
	Action  string `json:"action"`
	AppName string `json:"appName,omitempty"`
	Domain  string `json:"domain,omitempty"`
}

type appConfig struct {
	AppName         string      `json:"appName"`
	Auth            *authConfig `json:"auth,omitempty"`
	DefaultDatabase string      `json:"defaultDatabase,omitempty"`
	Error           string      `json:"error,omitempty"`
}

type authConfig struct {
	EnableAuth        bool   `json:"enableAuth"`
	Database          string `json:"database"`
	SessionCookieName string `json:"sessionCookieName"`
}

type validateSessionRequest struct {
	Action       string `json:"action"`
	SessionToken string `json:"sessionToken"`
	AppName      string `json:"appName"`
	Database     string `json:"database,omitempty"`
}

type validateSessionResponse struct {
	Valid     bool   `json:"valid"`
	UserID    string `json:"userId"`
	UserEmail string `json:"userEmail"`
	Error     string `json:"error,omitempty"`
}

type executeQueryRequest struct {
	Query    string `json:"query"`
	Params   []any  `json:"params"`
	Action   string `json:"action"`
	Database string `json:"database,omitempty"`
}

type executeQueryResponse struct {
	Rows         []map[string]any `json:"rows"`
	RowCount     int              `json:"rowCount"`
	RowsAffected int              `json:"rowsAffected"`
	Error        string           `json:"error,omitempty"`
}

type logEvent struct {
	Timestamp string         `json:"ts,omitempty"`
	Level     string         `json:"level"`
	Type      string         `json:"type"`
	RequestId string         `json:"requestId,omitempty"`
	AgentId   string         `json:"agentId,omitempty"`
	Routine   string         `json:"routine,omitempty"`
	Data      map[string]any `json:"data,omitempty"`
}

// =========================================================================
// Main
// =========================================================================

func main() {
	var ctx RoutineContext
	if err := json.NewDecoder(os.Stdin).Decode(&ctx); err != nil {
		outputError("Failed to parse request context: "+err.Error(), 400)
		return
	}

	var req Request
	if len(ctx.Body) > 0 {
		if err := json.Unmarshal(ctx.Body, &req); err != nil {
			outputError("Failed to parse request body: "+err.Error(), 400)
			return
		}
	}

	logInfo(ctx, "routine_start", map[string]any{"startup_id": req.StartupID})
	startTime := time.Now()

	if req.StartupID == "" {
		outputError("startup_id is required", 400)
		return
	}

	// --- Auth + admin check ---
	app, authDB, _, err := authenticateAdmin(ctx)
	if err != nil {
		// authenticateAdmin already chose the right status code.
		outputError(err.Error(), errStatus(err))
		return
	}
	_ = app

	// --- Verify startup exists ---
	startupResult, err := callExecuteQuery(ctx, "query",
		"SELECT id FROM startups WHERE id = $1",
		[]any{req.StartupID}, authDB)
	if err != nil {
		logError(ctx, "startup_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to look up startup: "+err.Error(), 500)
		return
	}
	if startupResult.RowCount == 0 {
		outputError("Startup not found", 404)
		return
	}

	// --- List claims with double user join ---
	rowsResult, err := callExecuteQuery(ctx, "query",
		`SELECT c.id            AS claim_id,
		        c.user_id        AS user_id,
		        u.email          AS user_email,
		        c.is_primary     AS is_primary,
		        c.claimed_at     AS claimed_at,
		        c.revoked_at     AS revoked_at,
		        gu.email         AS granted_by_user_email
		   FROM startup_owner_claims c
		   JOIN users u  ON u.id  = c.user_id
		   LEFT JOIN users gu ON gu.id = c.granted_by_user_id
		  WHERE c.startup_id = $1
		  ORDER BY c.claimed_at ASC`,
		[]any{req.StartupID}, authDB)
	if err != nil {
		logError(ctx, "claims_query_failed", map[string]any{"error": err.Error()})
		outputError("Failed to list claims: "+err.Error(), 500)
		return
	}

	out := make([]ClaimRow, 0, len(rowsResult.Rows))
	for _, row := range rowsResult.Rows {
		out = append(out, ClaimRow{
			ClaimID:            anyToString(row["claim_id"]),
			UserID:             anyToString(row["user_id"]),
			UserEmail:          anyToString(row["user_email"]),
			IsPrimary:          anyToBool(row["is_primary"]),
			ClaimedAt:          anyToString(row["claimed_at"]),
			RevokedAt:          anyToStringPtr(row["revoked_at"]),
			GrantedByUserEmail: anyToStringPtr(row["granted_by_user_email"]),
		})
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"startup_id":  req.StartupID,
		"claim_count": len(out),
		"durationMs":  time.Since(startTime).Milliseconds(),
	})

	if isAgentCaller(ctx) {
		writeText(formatClaimsMarkdown(req.StartupID, out), 200)
		return
	}
	writeJSON(out, 200)
}

func formatClaimsMarkdown(startupID string, claims []ClaimRow) string {
	if len(claims) == 0 {
		return fmt.Sprintf("No claims found for startup `%s`.\n", startupID)
	}
	var b strings.Builder
	fmt.Fprintf(&b, "Found %d claim(s) for startup `%s`:\n\n", len(claims), startupID)
	b.WriteString("| Claim ID | User | Primary | Claimed | Revoked | Granted by |\n")
	b.WriteString("|---|---|---|---|---|---|\n")
	for _, c := range claims {
		revoked := "—"
		if c.RevokedAt != nil {
			revoked = *c.RevokedAt
		}
		granter := "—"
		if c.GrantedByUserEmail != nil {
			granter = *c.GrantedByUserEmail
		}
		fmt.Fprintf(&b, "| `%s` | `%s` | %v | %s | %s | %s |\n",
			c.ClaimID, c.UserEmail, c.IsPrimary, c.ClaimedAt, revoked, granter)
	}
	return b.String()
}

// =========================================================================
// Shared auth helpers (admin)
// =========================================================================

// httpStatusError carries an HTTP status code alongside a message.
type httpStatusError struct {
	status int
	msg    string
}

func (e *httpStatusError) Error() string { return e.msg }

func errStatus(err error) int {
	if e, ok := err.(*httpStatusError); ok {
		return e.status
	}
	return 500
}

// authenticateAdmin validates the session and verifies the user is an
// active admin. Returns (app, authDB, userId, error). Errors carry a
// status code via *httpStatusError.
func authenticateAdmin(ctx RoutineContext) (*appConfig, string, string, error) {
	app, err := resolveApp(ctx)
	if err != nil {
		return nil, "", "", &httpStatusError{500, "Failed to resolve application: " + err.Error()}
	}
	if app.Auth == nil || !app.Auth.EnableAuth {
		return nil, "", "", &httpStatusError{500, "Authentication is not enabled for this application"}
	}
	authDB := app.Auth.Database
	if authDB == "" {
		authDB = app.DefaultDatabase
	}
	cookieName := app.Auth.SessionCookieName
	if cookieName == "" {
		cookieName = "session"
	}
	token := ""
	if ctx.Cookies != nil {
		token = ctx.Cookies[cookieName]
	}
	if token == "" {
		return nil, "", "", &httpStatusError{401, "Authentication required"}
	}
	session, err := callValidateSession(ctx, token, app.AppName, authDB)
	if err != nil || !session.Valid {
		return nil, "", "", &httpStatusError{401, "Authentication required"}
	}

	// Admin check: active row in admin_users.
	adminResult, err := callExecuteQuery(ctx, "query",
		"SELECT 1 FROM admin_users WHERE user_id = $1 AND is_active = true LIMIT 1",
		[]any{session.UserID}, authDB)
	if err != nil {
		return nil, "", "", &httpStatusError{500, "Failed to verify admin status: " + err.Error()}
	}
	if adminResult.RowCount == 0 {
		return nil, "", "", &httpStatusError{403, "Admin privileges required"}
	}
	return app, authDB, session.UserID, nil
}

func resolveApp(ctx RoutineContext) (*appConfig, error) {
	payload := configWatcherRequest{Action: "get-app"}
	appName := getHeader(ctx, "X-App-Name")
	if appName != "" {
		payload.AppName = appName
	} else {
		host := getHeader(ctx, "Host")
		if host == "" {
			if ctx.ProjectName != "" {
				payload.AppName = ctx.ProjectName
			} else {
				return nil, fmt.Errorf("could not resolve app from X-App-Name, Host header, or project context")
			}
		} else {
			if idx := strings.LastIndex(host, ":"); idx != -1 {
				host = host[:idx]
			}
			payload.Domain = host
		}
	}
	body, _ := json.Marshal(payload)
	respBody, status, err := internalPost(ctx, "/webapp-core/config/watcher", body)
	if err != nil {
		return nil, fmt.Errorf("config-watcher call failed: %v", err)
	}
	if status >= 400 {
		return nil, fmt.Errorf("config-watcher returned status %d: %s", status, string(respBody))
	}
	var app appConfig
	if err := json.Unmarshal(respBody, &app); err != nil {
		return nil, fmt.Errorf("config-watcher decode: %v", err)
	}
	if app.Error != "" {
		return nil, fmt.Errorf("%s", app.Error)
	}
	return &app, nil
}

func callValidateSession(ctx RoutineContext, token, appName, database string) (*validateSessionResponse, error) {
	payload := validateSessionRequest{
		Action:       "validate",
		SessionToken: token,
		AppName:      appName,
		Database:     database,
	}
	body, _ := json.Marshal(payload)
	respBody, status, err := internalPost(ctx, "/webapp-core/auth/validate-session", body)
	if err != nil {
		return nil, fmt.Errorf("validate-session call failed: %v", err)
	}
	if status >= 400 {
		return nil, fmt.Errorf("validate-session returned status %d", status)
	}
	var out validateSessionResponse
	if err := json.Unmarshal(respBody, &out); err != nil {
		return nil, fmt.Errorf("validate-session decode: %v", err)
	}
	if out.Error != "" {
		return nil, fmt.Errorf("%s", out.Error)
	}
	return &out, nil
}

func callExecuteQuery(ctx RoutineContext, action, query string, params []any, database string) (*executeQueryResponse, error) {
	payload := executeQueryRequest{
		Query:    query,
		Params:   params,
		Action:   action,
		Database: database,
	}
	body, _ := json.Marshal(payload)
	respBody, status, err := internalPost(ctx, "/webapp-core/database/execute-query", body)
	if err != nil {
		return nil, fmt.Errorf("execute-query call failed: %v", err)
	}
	var out executeQueryResponse
	if err := json.Unmarshal(respBody, &out); err != nil {
		return nil, fmt.Errorf("execute-query decode (status %d): %v", status, err)
	}
	if out.Error != "" {
		return nil, fmt.Errorf("%s", out.Error)
	}
	if status >= 400 {
		return nil, fmt.Errorf("execute-query returned status %d", status)
	}
	return &out, nil
}

func internalPost(ctx RoutineContext, path string, body []byte) ([]byte, int, error) {
	req, err := http.NewRequest("POST", apiBase+path, bytes.NewReader(body))
	if err != nil {
		return nil, 0, fmt.Errorf("new request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if ctx.RequestId != "" {
		req.Header.Set("X-Internal-Request-Id", ctx.RequestId)
	}
	if appName := getHeader(ctx, "X-App-Name"); appName != "" {
		req.Header.Set("X-App-Name", appName)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()
	respBody, _ := io.ReadAll(resp.Body)
	return respBody, resp.StatusCode, nil
}

func getHeader(ctx RoutineContext, name string) string {
	for k, v := range ctx.Headers {
		if strings.EqualFold(k, name) && len(v) > 0 {
			return v[0]
		}
	}
	return ""
}

// =========================================================================
// Type coercion / output / logging
// =========================================================================

func anyToString(v any) string {
	if v == nil {
		return ""
	}
	switch s := v.(type) {
	case string:
		return s
	case bool:
		if s {
			return "true"
		}
		return "false"
	default:
		return fmt.Sprintf("%v", s)
	}
}

func anyToStringPtr(v any) *string {
	if v == nil {
		return nil
	}
	s := anyToString(v)
	return &s
}

func anyToBool(v any) bool {
	if v == nil {
		return false
	}
	switch b := v.(type) {
	case bool:
		return b
	case string:
		return strings.EqualFold(b, "true") || b == "t" || b == "1"
	default:
		return false
	}
}

func isAgentCaller(ctx RoutineContext) bool {
	if ctx.AgentId != "" {
		return true
	}
	for k := range ctx.Headers {
		if strings.EqualFold(k, "X-Agent-Id") {
			return true
		}
	}
	return false
}

func writeJSON(data any, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json":       data,
		"_statusCode": status,
	})
}

func writeText(s string, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_text":       s,
		"_statusCode": status,
	})
}

func outputError(msg string, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json":       map[string]any{"error": msg},
		"_statusCode": status,
	})
}

func writeLog(ctx RoutineContext, level, eventType string, data map[string]any) {
	event := logEvent{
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
	rid := ctx.RequestId
	go func() {
		req, err := http.NewRequest("POST", apiBase+"/_logs", bytes.NewReader(body))
		if err != nil {
			return
		}
		req.Header.Set("Content-Type", "application/json")
		if rid != "" {
			req.Header.Set("X-Internal-Request-Id", rid)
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
