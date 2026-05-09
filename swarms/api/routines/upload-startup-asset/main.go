// upload-startup-asset: founder-owner upload of a logo or photo-gallery
// image to the hackathon-assets S3 bucket. Validates content type and
// size, generates a ULID-keyed object key, writes via webapp-core's
// object-storage routine, and updates the relevant startup field.
//
// Auth: requires an authenticated session (validate-session) AND an
// active, non-revoked claim row in startup_owner_claims for this
// (startup_id, user_id). Same active-claim semantics as update-startup.
//
// Image data is accepted as base64 in the JSON body under "data" — the
// same convention used by /webapp-core/storage/object-storage and by
// every other routine in this codebase that handles binary uploads
// (e.g. save-context-prompt). No multipart.
package main

import (
	"bytes"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

const (
	routinePath   = "/hackathon/api/upload-startup-asset"
	apiBase       = "http://localhost:4808"
	storageName   = "hackathon-assets"
	maxBytes      = 5 * 1024 * 1024 // 5 MB
)

// allowedContentTypes maps content-type → file extension.
var allowedContentTypes = map[string]string{
	"image/png":  "png",
	"image/jpeg": "jpg",
	"image/webp": "webp",
}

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
	ProjectDirectory string              `json:"projectDirectory,omitempty"`
}

type Request struct {
	StartupID   string `json:"startup_id"`
	AssetType   string `json:"asset_type"`
	Filename    string `json:"filename"`
	ContentType string `json:"content_type"`
	Data        string `json:"data"` // base64
}

type Response struct {
	AssetURL  string `json:"asset_url"`
	AssetType string `json:"asset_type"`
}

// --- config-watcher ---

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

// --- validate-session ---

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

// --- execute-query ---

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

// --- logging ---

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
		"startup_id":   req.StartupID,
		"asset_type":   req.AssetType,
		"content_type": req.ContentType,
	})
	startTime := time.Now()

	// Validate inputs.
	if req.StartupID == "" {
		outputError("startup_id is required", 400)
		return
	}
	if req.AssetType != "logo" && req.AssetType != "photo" {
		outputError(`asset_type must be "logo" or "photo"`, 400)
		return
	}
	ext, ok := allowedContentTypes[req.ContentType]
	if !ok {
		outputError("content_type must be one of: image/png, image/jpeg, image/webp", 400)
		return
	}
	if req.Data == "" {
		outputError("data is required (base64-encoded image bytes)", 400)
		return
	}

	// Decode + size check.
	raw, err := base64.StdEncoding.DecodeString(req.Data)
	if err != nil {
		outputError("data must be valid base64: "+err.Error(), 400)
		return
	}
	if len(raw) == 0 {
		outputError("data is empty", 400)
		return
	}
	if len(raw) > maxBytes {
		outputError(fmt.Sprintf("file too large: %d bytes (max %d bytes / 5 MB)", len(raw), maxBytes), 413)
		return
	}

	// --- Auth ---
	app, err := resolveApp(ctx)
	if err != nil {
		logError(ctx, "app_resolve_failed", map[string]any{"error": err.Error()})
		outputError("Failed to resolve application: "+err.Error(), 500)
		return
	}
	if app.Auth == nil || !app.Auth.EnableAuth {
		outputError("Authentication is not enabled for this application", 500)
		return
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
		outputError("Authentication required", 401)
		return
	}
	session, err := callValidateSession(ctx, token, app.AppName, authDB)
	if err != nil || !session.Valid {
		outputError("Authentication required", 401)
		return
	}
	userID := session.UserID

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

	// --- Active-claim check ---
	claimResult, err := callExecuteQuery(ctx, "query",
		"SELECT 1 FROM startup_owner_claims WHERE startup_id = $1 AND user_id = $2 AND revoked_at IS NULL LIMIT 1",
		[]any{req.StartupID, userID}, authDB)
	if err != nil {
		logError(ctx, "claim_lookup_failed", map[string]any{"error": err.Error()})
		outputError("Failed to verify ownership: "+err.Error(), 500)
		return
	}
	if claimResult.RowCount == 0 {
		outputError("You do not have an active claim on this startup", 403)
		return
	}

	// --- Generate object key ---
	id, err := generateULID()
	if err != nil {
		logError(ctx, "ulid_generation_failed", map[string]any{"error": err.Error()})
		outputError("Failed to generate object key: "+err.Error(), 500)
		return
	}
	folder := "logos"
	if req.AssetType == "photo" {
		folder = "photos"
	}
	objectKey := fmt.Sprintf("startups/%s/%s/%s.%s", req.StartupID, folder, id, ext)

	// --- Upload ---
	if err := s3Put(ctx, objectKey, raw, req.ContentType); err != nil {
		logError(ctx, "s3_put_failed", map[string]any{
			"key":   objectKey,
			"error": err.Error(),
		})
		outputError("Failed to upload asset: "+err.Error(), 502)
		return
	}

	assetURL := "/_storage/" + storageName + "/" + objectKey

	// --- Update startup record ---
	if req.AssetType == "logo" {
		// Set logo_url.
		_, err = callExecuteQuery(ctx, "execute",
			`UPDATE startups
			   SET logo_url = $1,
			       updated_at = now()
			 WHERE id = $2`,
			[]any{assetURL, req.StartupID}, authDB)
	} else {
		// Append to photo_gallery (text[]).
		_, err = callExecuteQuery(ctx, "execute",
			`UPDATE startups
			   SET photo_gallery = COALESCE(photo_gallery, ARRAY[]::text[]) || ARRAY[$1::text],
			       updated_at = now()
			 WHERE id = $2`,
			[]any{assetURL, req.StartupID}, authDB)
	}
	if err != nil {
		logError(ctx, "startup_update_failed", map[string]any{
			"asset_type": req.AssetType,
			"error":      err.Error(),
		})
		outputError("Failed to update startup record: "+err.Error(), 500)
		return
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"startup_id": req.StartupID,
		"asset_type": req.AssetType,
		"key":        objectKey,
		"size":       len(raw),
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	out := Response{AssetURL: assetURL, AssetType: req.AssetType}

	if isAgentCaller(ctx) {
		md := fmt.Sprintf(
			"Uploaded %s for startup `%s`.\n\n- URL: `%s`\n- Bytes: %d\n",
			req.AssetType, req.StartupID, assetURL, len(raw),
		)
		writeText(md, 200)
		return
	}
	writeJSON(out, 200)
}

// =========================================================================
// ULID generation (Crockford base32, 10-char timestamp + 16-char random)
// =========================================================================

const crockford = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

func generateULID() (string, error) {
	now := uint64(time.Now().UnixMilli())
	out := make([]byte, 26)

	// 48-bit timestamp → 10 base32 chars (most-significant first).
	for i := 9; i >= 0; i-- {
		out[i] = crockford[now&0x1F]
		now >>= 5
	}

	// 80 bits of randomness → 16 base32 chars.
	rnd := make([]byte, 10)
	if _, err := rand.Read(rnd); err != nil {
		return "", err
	}
	// Pack 10 bytes (80 bits) into 16 base32 chars.
	bitBuf := uint64(0)
	bitsInBuf := 0
	idx := 10
	for _, b := range rnd {
		bitBuf = (bitBuf << 8) | uint64(b)
		bitsInBuf += 8
		for bitsInBuf >= 5 {
			bitsInBuf -= 5
			out[idx] = crockford[(bitBuf>>bitsInBuf)&0x1F]
			idx++
		}
	}
	if bitsInBuf > 0 {
		out[idx] = crockford[(bitBuf<<(5-bitsInBuf))&0x1F]
		idx++
	}
	return string(out[:26]), nil
}

// =========================================================================
// Internal API helpers
// =========================================================================

func resolveApp(ctx RoutineContext) (*appConfig, error) {
	payload := configWatcherRequest{Action: "get-app"}
	appName := getHeader(ctx, "X-App-Name")
	if appName != "" {
		payload.AppName = appName
	} else {
		host := getHeader(ctx, "Host")
		if host == "" {
			// Fall back to project name if running under a project context.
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

func s3Put(ctx RoutineContext, key string, data []byte, contentType string) error {
	body, _ := json.Marshal(map[string]any{
		"action":      "put",
		"storage":     storageName,
		"key":         key,
		"data":        base64.StdEncoding.EncodeToString(data),
		"contentType": contentType,
	})
	respBody, status, err := internalPost(ctx, "/webapp-core/storage/object-storage", body)
	if err != nil {
		return err
	}
	if status >= 400 {
		var errResp struct {
			Error string `json:"error"`
		}
		_ = json.Unmarshal(respBody, &errResp)
		if errResp.Error != "" {
			return fmt.Errorf("%s", errResp.Error)
		}
		return fmt.Errorf("status %d", status)
	}
	return nil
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
// Output / logging
// =========================================================================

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
