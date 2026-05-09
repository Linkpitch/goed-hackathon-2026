package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"gopkg.in/yaml.v3"
)

// RoutineContext — input from the API server via stdin.
type RoutineContext struct {
	Body             json.RawMessage     `json:"body"`
	Method           string              `json:"method"`
	Path             string              `json:"path"`
	QueryParams      map[string][]string `json:"queryParams"`
	Headers          map[string][]string `json:"headers"`
	PathParams       map[string]string   `json:"pathParams"`
	WorkingDirectory string              `json:"workingDirectory"`
	ApiRootDirectory string              `json:"apiRootDirectory"`
	RequestId        string              `json:"requestId"`
	AgentId          string              `json:"agentId"`
	SwarmUri         string              `json:"swarmUri"`
	Metadata         map[string]any      `json:"metadata"`
	IsInternal       bool                `json:"isInternal"`
}

type Request struct {
	Kind string `json:"kind"`
}

type Variant struct {
	Slug         string `json:"slug"`
	Kind         string `json:"kind"`
	Name         string `json:"name"`
	Description  string `json:"description"`
	PreviewURL   string `json:"preview_url"`
	ThumbnailURL string `json:"thumbnail_url"`
}

type Response struct {
	Variants []Variant `json:"variants"`
}

type variantYAML struct {
	Kind        string `yaml:"kind"`
	Name        string `yaml:"name"`
	Description string `yaml:"description"`
	OwnerEmail  string `yaml:"owner_email"`
}

const (
	routinePath    = "/hackathon/variants/list-variants"
	variantsRoot   = "/x/alera/projects/hackathon/swarms/variants/swarms"
	previewBase    = "/hackathon/variants"
	cacheTTL       = 60 * time.Second
)

// Cache state — process-local. Each ephemeral invocation is a fresh process,
// so this cache only meaningfully helps within a single resident-style caller.
// However the cache is documented in the spec, so we keep it: even ephemeral
// repeat-calls within the same process boundary (tests, sub-routines) benefit.
var (
	cacheMu     sync.Mutex
	cacheData   []Variant
	cacheExpiry time.Time
)

func main() {
	var ctx RoutineContext
	if err := json.NewDecoder(os.Stdin).Decode(&ctx); err != nil {
		outputError("Failed to parse request context: " + err.Error())
		return
	}

	var req Request
	if len(ctx.Body) > 0 {
		_ = json.Unmarshal(ctx.Body, &req)
	}

	logInfo(ctx, "routine_start", map[string]any{
		"kind": req.Kind,
	})
	startTime := time.Now()

	kindFilter := strings.ToLower(strings.TrimSpace(req.Kind))
	if kindFilter != "" && kindFilter != "directory" && kindFilter != "resources" {
		outputError("kind must be 'directory' or 'resources'")
		return
	}

	all, fromCache, err := loadVariants(ctx)
	if err != nil {
		logError(ctx, "load_failed", map[string]any{"error": err.Error()})
		outputError(err.Error())
		return
	}

	out := all
	if kindFilter != "" {
		out = make([]Variant, 0, len(all))
		for _, v := range all {
			if strings.EqualFold(v.Kind, kindFilter) {
				out = append(out, v)
			}
		}
	}
	if out == nil {
		out = []Variant{}
	}

	logInfo(ctx, "routine_complete", map[string]any{
		"count":      len(out),
		"totalCount": len(all),
		"fromCache":  fromCache,
		"durationMs": time.Since(startTime).Milliseconds(),
	})

	writeJSON(Response{Variants: out}, 200)
}

// loadVariants returns the cached variant list when fresh, otherwise rescans
// the filesystem under variantsRoot.
func loadVariants(ctx RoutineContext) ([]Variant, bool, error) {
	cacheMu.Lock()
	if time.Now().Before(cacheExpiry) && cacheData != nil {
		out := append([]Variant(nil), cacheData...)
		cacheMu.Unlock()
		return out, true, nil
	}
	cacheMu.Unlock()

	variants, err := scanVariants(ctx)
	if err != nil {
		return nil, false, err
	}

	cacheMu.Lock()
	cacheData = append([]Variant(nil), variants...)
	cacheExpiry = time.Now().Add(cacheTTL)
	cacheMu.Unlock()

	return variants, false, nil
}

// scanVariants walks variantsRoot, looking for {slug}/variant.yaml files.
// Missing root directory or missing variant.yaml files are not errors —
// they just contribute zero variants. Malformed variant.yaml files are
// logged and skipped.
func scanVariants(ctx RoutineContext) ([]Variant, error) {
	entries, err := os.ReadDir(variantsRoot)
	if err != nil {
		if os.IsNotExist(err) {
			return []Variant{}, nil
		}
		return nil, err
	}

	var out []Variant
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		slug := entry.Name()
		variantPath := filepath.Join(variantsRoot, slug, "variant.yaml")

		data, err := os.ReadFile(variantPath)
		if err != nil {
			if !os.IsNotExist(err) {
				logError(ctx, "variant_read_error", map[string]any{
					"slug":  slug,
					"path":  variantPath,
					"error": err.Error(),
				})
			}
			continue
		}

		var v variantYAML
		if err := yaml.Unmarshal(data, &v); err != nil {
			logError(ctx, "variant_parse_error", map[string]any{
				"slug":  slug,
				"path":  variantPath,
				"error": err.Error(),
			})
			continue
		}

		out = append(out, Variant{
			Slug:         slug,
			Kind:         v.Kind,
			Name:         v.Name,
			Description:  v.Description,
			PreviewURL:   previewBase + "/" + slug,
			ThumbnailURL: previewBase + "/" + slug + "/thumbnail.png",
		})
	}

	sort.Slice(out, func(i, j int) bool { return out[i].Slug < out[j].Slug })
	return out, nil
}

func writeJSON(data any, status int) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json":       data,
		"_statusCode": status,
	})
}

func outputError(msg string) {
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"_json":       map[string]any{"error": msg},
		"_statusCode": 400,
	})
}

// -------- Logging helpers --------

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
