// promote-claim-to-primary: admin-only transfer of the primary role
// from one claim to another for the same startup. Used to resolve
// ownership disputes from the admin claims page.
//
// Both writes (demote old primary → promote target) execute inside a
// single execute-query transaction so the partial unique index
// uq_startup_owner_claims_primary never observes two primaries
// simultaneously.
//
// Auth: validate session, then verify active admin_users row.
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
	routinePath = "/hackathon/api/promote-claim-to-primary"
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
	ClaimID string `json:"claim_id"`
	Reason  string `json:"reason,omitempty"`
}

type Response struct {
	StartupID         string  `json:"startup_id"`
	NewPrimaryClaimID string  `json:"new_primary_claim_id"`
	DemotedClaimID    *string `json:"demoted_claim_id"`
}

// --- shared internal-call types ---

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

type executeQuerySubRequest struct {
	Query  string `json:"query"`
	Params []any  `json:"params"`
	Action string `json:"action,omitempty"`
}

type executeQueryRequest struct {
	Query    string                   `json:"query,omitempty"`
	Params   []any                    `json:"params,omitempty"`
	Action   string                   `json:"action"`
	Database string                   `json:"database,omitempty"`
	Queries  []executeQuerySubRequest `json:"queries,omitempty"`
}

type subResult struct {
	Rows         []map[string]any `json:"rows,omitempty"`
	RowCount     int              `json:"rowCount,omitempty"`
	RowsAffected int              `json:"rowsAffected,omitempty"`
}

type executeQueryResponse struct {
	Rows         []map[string]any `json:"rows,omitempty"`
	RowCount     int              `json:"rowCount,omitempty"`
	RowsAffected int              `json:"rowsAffected,omitempty"`
	Results      []subResult      `json:"results,omitempty"`
	Error        string           `json:"error,omitempty"`
	Code         string           `json:"code,omitempty"`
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

	logInfo(ctx, "routine_start", map[string]any{
		"claim_id":   req.ClaimID,
		"has_reason": req.Reason != "",
	})
	startTime := time.Now()

	if req.ClaimID == "" {
		outputError("claim_id is required", 400)
		return
	}

	// --- Auth + admin check ---
	_, authDB, _, err := authenticateAdmin(ctx)
	if err != nil {
		outputError(err.Error(), errStatus(err))
		return
	}

	// --- Look up the target claim ---
	target, err := callExecuteQuery(ctx, authDB, &executeQueryRequest{
		Action: "query",
		Query:  "SELECT id, startup_id, is_primary, revoked_at FROM startup_owner_claims WHERE id = $1",
		Params: []any{req.ClaimID},
	})
	if err != nil {
		logError(ctx, "claim_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to look up claim: "+err.Error(), 500)
		return
	}
	if target.RowCount == 0 {
		outputError("Claim not found", 404)
		return
	}
	row := target.Rows[0]
	startupID := anyToString(row["startup_id"])
	isPrimary := anyToBool(row["is_primary"])
	if row["revoked_at"] != nil {
		outputError("Claim is revoked", 409)
		return
	}
	if isPrimary {
		outputError("Claim is already primary", 409)
		return
	}

	// --- Find the existing primary claim for this startup, if any ---
	existing, err := callExecuteQuery(ctx, authDB, &executeQueryRequest{
		Action: "query",
		Query: `SELECT id FROM startup_owner_claims
		         WHERE startup_id = $1
		           AND is_primary = true
		           AND revoked_at IS NULL
		           AND id != $2
		         LIMIT 1`,
		Params: []any{startupID, req.ClaimID},
	})
	if err != nil {
		logError(ctx, "existing_primary_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to look up existing primary: "+err.Error(), 500)
		return
	}
	var demotedID string
	if existing.RowCount > 0 {
		demotedID = anyToString(existing.Rows[0]["id"])
	}

	// --- Transactional swap ---
	// Order matters: demote first, then promote, so the partial unique
	// index never sees two primaries. Both run in one transaction; if
	// either fails, the whole thing rolls back. We also re-assert the
	// pre-conditions in the WHERE clauses to defend against races
	// between our preflight reads and the transaction.
	queries := []executeQuerySubRequest{}
	if demotedID != "" {
		queries = append(queries, executeQuerySubRequest{
			Action: "execute",
			Query: `UPDATE startup_owner_claims
			           SET is_primary = false
			         WHERE id = $1
			           AND is_primary = true
			           AND revoked_at IS NULL`,
			Params: []any{demotedID},
		})
	}
	queries = append(queries, executeQuerySubRequest{
		Action: "execute",
		Query: `UPDATE startup_owner_claims
		           SET is_primary = true
		         WHERE id = $1
		           AND is_primary = false
		           AND revoked_at IS NULL`,
		Params: []any{req.ClaimID},
	})

	txResult, err := callExecuteQuery(ctx, authDB, &executeQueryRequest{
		Action:  "transaction",
		Queries: queries,
	})
	if err != nil {
		logError(ctx, "promote_tx_failed", map[string]any{"error": err.Error()})
		outputError("Failed to promote claim: "+err.Error(), 500)
		return
	}

	// Validate the writes actually happened (race detection).
	if demotedID != "" {
		if len(txResult.Results) < 2 || txResult.Results[0].RowsAffected == 0 {
			outputError("Existing primary claim changed concurrently; please retry", 409)
			return
		}
		if txResult.Results[1].RowsAffected == 0 {
			outputError("Target claim changed concurrently; please retry", 409)
			return
		}
	} else {
		if len(txResult.Results) < 1 || txResult.Results[0].RowsAffected == 0 {
			outputError("Target claim changed concurrently; please retry", 409)
			return
		}
	}

	// --- Audit log entry ---
	logInfo(ctx, "claim_promoted_to_primary", map[string]any{
		"claim_id":         req.ClaimID,
		"startup_id":       startupID,
		"demoted_claim_id": demotedID,
		"reason":           req.Reason,
	})

	logInfo(ctx, "routine_complete", map[string]any{
		"claim_id":   req.ClaimID,
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	resp := Response{
		StartupID:         startupID,
		NewPrimaryClaimID: req.ClaimID,
	}
	if demotedID != "" {
		resp.DemotedClaimID = &demotedID
	}

	if isAgentCaller(ctx) {
		md := fmt.Sprintf("Promoted claim `%s` to primary for startup `%s`.\n", req.ClaimID, startupID)
		if demotedID != "" {
			md += fmt.Sprintf("\nDemoted previous primary claim `%s` to non-primary (still active).\n", demotedID)
		} else {
			md += "\nNo prior primary existed for this startup.\n"
		}
		writeText(md, 200)
		return
	}
	writeJSON(resp, 200)
}

// =========================================================================
// Auth / shared helpers
// =========================================================================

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
	adminResult, err := callExecuteQuery(ctx, authDB, &executeQueryRequest{
		Action: "query",
		Query:  "SELECT 1 FROM admin_users WHERE user_id = $1 AND is_active = true LIMIT 1",
		Params: []any{session.UserID},
	})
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

func callExecuteQuery(ctx RoutineContext, database string, req *executeQueryRequest) (*executeQueryResponse, error) {
	if req.Database == "" {
		req.Database = database
	}
	body, _ := json.Marshal(req)
	respBody, status, err := internalPost(ctx, "/webapp-core/database/execute-query", body)
	if err != nil {
		return nil, fmt.Errorf("execute-query call failed: %v", err)
	}
	var out executeQueryResponse
	if err := json.Unmarshal(respBody, &out); err != nil {
		return nil, fmt.Errorf("execute-query decode (status %d): %v", status, err)
	}
	if out.Error != "" {
		if out.Code != "" {
			return nil, fmt.Errorf("%s [%s]", out.Error, out.Code)
		}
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
