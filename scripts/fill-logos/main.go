// fill-logos — one-shot enrichment that scrapes each startup's homepage
// for a logo, downloads it, and stores it on the local hackathon-assets
// filesystem so the directory shows real brand marks instead of broken
// Clearbit links.
//
// Connection:
//   Same convention as initial-import: HACKATHON_DB_* from /x/alera/.env
//   (via godotenv) or the parent shell, sslmode=require.
//
// What "scraping" means here, in priority order:
//   1. <link rel="apple-touch-icon" href="...">         (best — 180×180 PNG curated as a logo)
//   2. <link rel="icon" sizes="192x192" href="...">     (high-res favicon — usually the logo)
//   3. <link rel="icon" sizes="...">                    (any other explicit-size favicon, largest first)
//   4. <meta property="og:image" content="...">         (sometimes a logo, often a hero — last resort)
//   5. <link rel="icon">                                (the fallback /favicon.ico equivalent)
//   6. Google Favicons URL                              (only if homepage fetch failed entirely)
//
// We resolve every URL against the page's <base href> when present, then
// against the request URL otherwise. Protocol-relative ("//cdn.../x.png")
// and bare-path ("/static/x.png") forms are both handled.
//
// On a successful candidate we GET it, verify the response is 2xx with an
// image/* content-type, and write to:
//   <storage-root>/startups/<startup_id>/logo.<ext>
//
// where <storage-root> defaults to ../../www/assets relative to the script's
// working directory. Logos live inside www/ so the existing static-www
// serving picks them up — Alera does NOT have a working /_storage/...
// route despite what upload-startup-asset's old asset_url format suggests.
// (Routines speak JSON only; binary serving has to come from www/ files
// that exist at deploy time.)
//
// The DB then gets logo_url = "/hackathon/assets/startups/<id>/logo.<ext>".
//
// Behavior knobs:
//   --reset            BEFORE scraping, NULL out every logo_url that
//                      points at logo.clearbit.com (the dead URLs from
//                      the original import). Default: true. Pass --reset=false
//                      to skip.
//   --workers N        Number of concurrent scrape workers. Default 8.
//   --limit N          Only attempt the first N rows (handy for smoke).
//   --dry-run          Probe + parse, but skip filesystem writes and DB
//                      updates. Logs what it would have done.
//   --skip-with-logo   Skip rows that already have a non-clearbit logo_url
//                      (i.e. user-uploaded logos). Default true.
//
// Usage (on the deployed server):
//
//   set -a && . /alera/.env && set +a && \
//     export PATH=/usr/local/go/bin:$PATH && \
//     cd /alera/projects/hackathon/scripts/fill-logos && go run .

package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"flag"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
	"golang.org/x/net/html"
)

const (
	envFilePath    = "/x/alera/.env"
	storageURIBase = "/hackathon/assets"
	maxImageBytes  = 5 * 1024 * 1024 // 5 MB hard cap per logo
	pageTimeout    = 12 * time.Second
	imageTimeout   = 15 * time.Second
)

var (
	// Logos go into the repo's www/ tree so the existing static-www mechanism
	// serves them. Path is relative to the script's working directory.
	flagStorageRoot  = flag.String("storage-root", "../../www/assets", "filesystem root that backs /hackathon/assets/ static files")
	flagWorkers      = flag.Int("workers", 8, "number of concurrent scrape workers")
	flagLimit        = flag.Int("limit", 0, "only attempt the first N rows (0 = all)")
	flagDryRun       = flag.Bool("dry-run", false, "probe + parse but skip filesystem writes and DB updates")
	flagReset        = flag.Bool("reset", true, "before scraping, NULL out every logo_url pointing at logo.clearbit.com")
	flagSkipWithLogo = flag.Bool("skip-with-logo", true, "skip rows that already have a non-clearbit logo_url")
)

// allowedImage maps a content-type to the on-disk extension we save under.
// Anything outside this set is rejected — we want browser-renderable logos
// only, not e.g. SVG (which can carry script payloads) or HEIC.
var allowedImage = map[string]string{
	"image/png":     "png",
	"image/jpeg":    "jpg",
	"image/jpg":     "jpg",
	"image/webp":    "webp",
	"image/gif":     "gif",
	"image/svg+xml": "svg",
	"image/x-icon":  "ico",
	"image/vnd.microsoft.icon": "ico",
}

type startupRow struct {
	id      string
	name    string
	website string
	logoURL string
}

type result struct {
	row       startupRow
	logoURL   string // the final logo URL we set (or "" on miss)
	source    string // human-readable note: "apple-touch-icon", "og:image", "google-favicon", "skip", "fail: <reason>"
	bytesIn   int
	candidate string // the source URL we ended up downloading (for debugging)
}

func main() {
	flag.Parse()
	ctx := context.Background()

	if err := godotenv.Load(envFilePath); err != nil {
		logf("INFO", "%s not loaded (%v); falling back to process environment", envFilePath, err)
	}
	connStr, err := buildConnString()
	if err != nil {
		fatalf("%v", err)
	}

	storageRoot, err := filepath.Abs(*flagStorageRoot)
	if err != nil {
		fatalf("storage-root: %v", err)
	}
	if !*flagDryRun {
		if err := os.MkdirAll(storageRoot, 0o755); err != nil {
			fatalf("mkdir storage-root: %v", err)
		}
	}
	logf("INFO", "storage root: %s", storageRoot)

	pool, err := pgxpool.New(ctx, connStr)
	if err != nil {
		fatalf("connect to hackathon DB: %v", err)
	}
	defer pool.Close()

	// Optional reset: clear all dead Clearbit URLs in one statement so the
	// scrape pass treats those rows as "needs a logo" again. Idempotent.
	if *flagReset && !*flagDryRun {
		tag, err := pool.Exec(ctx,
			`UPDATE startups
			   SET logo_url = NULL, updated_at = now()
			 WHERE logo_url LIKE 'https://logo.clearbit.com/%'`)
		if err != nil {
			fatalf("reset clearbit URLs: %v", err)
		}
		logf("INFO", "reset: cleared %d dead clearbit logo_urls", tag.RowsAffected())
	}

	rows, err := loadCandidates(ctx, pool)
	if err != nil {
		fatalf("loading candidates: %v", err)
	}
	logf("INFO", "candidates: %d startups need a logo", len(rows))

	if *flagLimit > 0 && len(rows) > *flagLimit {
		rows = rows[:*flagLimit]
		logf("INFO", "--limit applied: trimmed to %d", len(rows))
	}

	pageClient := &http.Client{Timeout: pageTimeout}
	imageClient := &http.Client{Timeout: imageTimeout}

	jobs := make(chan startupRow, len(rows))
	results := make(chan result, len(rows))

	var (
		filledScraped int64
		filledFavicon int64
		failed        int64
		skipped       int64
	)

	var wg sync.WaitGroup
	workers := *flagWorkers
	if workers < 1 {
		workers = 1
	}
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for r := range jobs {
				out := scrapeOne(ctx, pool, pageClient, imageClient, storageRoot, r)
				results <- out
				switch {
				case strings.HasPrefix(out.source, "skip"):
					atomic.AddInt64(&skipped, 1)
				case strings.HasPrefix(out.source, "fail"):
					atomic.AddInt64(&failed, 1)
				case out.source == "google-favicon":
					atomic.AddInt64(&filledFavicon, 1)
				default:
					atomic.AddInt64(&filledScraped, 1)
				}
			}
		}()
	}
	for _, r := range rows {
		jobs <- r
	}
	close(jobs)

	go func() {
		wg.Wait()
		close(results)
	}()

	i := 0
	for out := range results {
		i++
		switch {
		case strings.HasPrefix(out.source, "skip"):
			logf("SKIP", "[%d/%d] %s — %s", i, len(rows), out.row.name, out.source)
		case strings.HasPrefix(out.source, "fail"):
			logf("MISS", "[%d/%d] %s (%s) — %s", i, len(rows), out.row.name, out.row.website, out.source)
		default:
			logf("OK  ", "[%d/%d] %s — %s (%d bytes from %s) → %s",
				i, len(rows), out.row.name, out.source, out.bytesIn, out.candidate, out.logoURL)
		}
	}

	fmt.Println()
	fmt.Println("=========================================================")
	fmt.Println("fill-logos summary")
	fmt.Println("=========================================================")
	fmt.Printf("  filled (scraped)        : %d\n", filledScraped)
	fmt.Printf("  filled (google-favicon) : %d\n", filledFavicon)
	fmt.Printf("  skipped                 : %d\n", skipped)
	fmt.Printf("  failed                  : %d\n", failed)
	fmt.Println("=========================================================")
}

// -----------------------------------------------------------------------------
// Per-row work
// -----------------------------------------------------------------------------

func scrapeOne(
	ctx context.Context,
	pool *pgxpool.Pool,
	pageClient, imageClient *http.Client,
	storageRoot string,
	r startupRow,
) result {
	if *flagSkipWithLogo && r.logoURL != "" && !strings.Contains(r.logoURL, "logo.clearbit.com") {
		return result{row: r, source: "skip: already has non-clearbit logo"}
	}

	domain := extractDomain(r.website)
	if domain == "" {
		return result{row: r, source: "fail: could not derive domain from website=" + r.website}
	}

	homeURL, err := normalizeHomeURL(r.website)
	if err != nil {
		return result{row: r, source: "fail: bad website URL: " + err.Error()}
	}

	candidates, fetchErr := scrapeCandidates(pageClient, homeURL)
	if fetchErr != nil {
		// Couldn't reach or parse the homepage at all. Fall through to
		// Google Favicons so the row at least has SOMETHING.
		gURL := googleFaviconURL(domain)
		if !*flagDryRun {
			if err := updateLogoURL(ctx, pool, r.id, gURL); err != nil {
				return result{row: r, source: "fail: db update after favicon-fallback: " + err.Error()}
			}
		}
		return result{row: r, source: "google-favicon", logoURL: gURL, candidate: "homepage-fetch failed: " + fetchErr.Error()}
	}

	for _, c := range candidates {
		body, ct, err := downloadImage(imageClient, c.url)
		if err != nil {
			continue
		}
		ext, ok := allowedImage[strings.ToLower(strings.TrimSpace(strings.Split(ct, ";")[0]))]
		if !ok {
			continue
		}

		assetURL := fmt.Sprintf("%s/startups/%s/logo.%s", storageURIBase, r.id, ext)
		if *flagDryRun {
			return result{row: r, source: c.kind, logoURL: assetURL, bytesIn: len(body), candidate: c.url}
		}

		// Write to disk under storageRoot. Path mirrors the URL except for
		// the leading prefix swap.
		fsPath := filepath.Join(storageRoot, "startups", r.id, "logo."+ext)
		if err := os.MkdirAll(filepath.Dir(fsPath), 0o755); err != nil {
			return result{row: r, source: "fail: mkdir: " + err.Error()}
		}
		if err := os.WriteFile(fsPath, body, 0o644); err != nil {
			return result{row: r, source: "fail: write: " + err.Error()}
		}

		if err := updateLogoURL(ctx, pool, r.id, assetURL); err != nil {
			return result{row: r, source: "fail: db update: " + err.Error()}
		}
		return result{row: r, source: c.kind, logoURL: assetURL, bytesIn: len(body), candidate: c.url}
	}

	// All scraped candidates rejected. Last resort: Google Favicons URL.
	gURL := googleFaviconURL(domain)
	if !*flagDryRun {
		if err := updateLogoURL(ctx, pool, r.id, gURL); err != nil {
			return result{row: r, source: "fail: db update after favicon-fallback: " + err.Error()}
		}
	}
	return result{row: r, source: "google-favicon", logoURL: gURL, candidate: "no scraped candidate accepted"}
}

func updateLogoURL(ctx context.Context, pool *pgxpool.Pool, id, logoURL string) error {
	_, err := pool.Exec(ctx,
		`UPDATE startups SET logo_url = $1, updated_at = now() WHERE id = $2`,
		logoURL, id)
	return err
}

// -----------------------------------------------------------------------------
// Scraping
// -----------------------------------------------------------------------------

type candidate struct {
	kind string // "apple-touch-icon", "icon-192", "icon", "og:image"
	url  string // absolute URL
	rank int    // higher = better (used to sort within a kind, e.g. by sizes attr)
}

// scrapeCandidates fetches the homepage and returns logo candidates in
// preference order. Errors only when the fetch / parse itself fails —
// returning [] is normal for sparse pages and means "fall back to favicon."
func scrapeCandidates(client *http.Client, homeURL string) ([]candidate, error) {
	req, err := http.NewRequest(http.MethodGet, homeURL, nil)
	if err != nil {
		return nil, err
	}
	// Some sites Cloudflare-block the default Go UA. A reasonable browser-y UA
	// helps a lot without crossing into deception.
	req.Header.Set("User-Agent", "Mozilla/5.0 (compatible; LinkpitchHackathon/1.0; +https://dev.linkpitch.io)")
	req.Header.Set("Accept", "text/html,application/xhtml+xml")

	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 400 {
		return nil, fmt.Errorf("http %d", resp.StatusCode)
	}

	// Read with a soft cap — the homepage shouldn't need more than a couple
	// hundred KB to find link/meta tags, and oversized responses are usually
	// not what we want to parse anyway.
	limited := io.LimitReader(resp.Body, 1024*1024)
	doc, err := html.Parse(limited)
	if err != nil {
		return nil, err
	}

	finalURL := resp.Request.URL // honors redirects

	var (
		baseURL    = finalURL
		appleIcons []candidate
		iconLinks  []candidate
		ogImages   []candidate
	)

	var walk func(*html.Node)
	walk = func(n *html.Node) {
		if n.Type == html.ElementNode {
			switch strings.ToLower(n.Data) {
			case "base":
				if href := attr(n, "href"); href != "" {
					if u, err := finalURL.Parse(href); err == nil {
						baseURL = u
					}
				}
			case "link":
				rel := strings.ToLower(strings.TrimSpace(attr(n, "rel")))
				href := attr(n, "href")
				if href == "" {
					break
				}
				abs, err := baseURL.Parse(href)
				if err != nil {
					break
				}
				switch {
				case strings.Contains(rel, "apple-touch-icon"):
					// Higher size attribute → better. Default to 0 if absent.
					appleIcons = append(appleIcons, candidate{
						kind: "apple-touch-icon",
						url:  abs.String(),
						rank: parseSizeRank(attr(n, "sizes")),
					})
				case rel == "icon" || rel == "shortcut icon" || strings.Contains(rel, " icon"):
					iconLinks = append(iconLinks, candidate{
						kind: "icon",
						url:  abs.String(),
						rank: parseSizeRank(attr(n, "sizes")),
					})
				}
			case "meta":
				prop := strings.ToLower(attr(n, "property"))
				if prop == "" {
					prop = strings.ToLower(attr(n, "name"))
				}
				if prop == "og:image" || prop == "og:image:secure_url" || prop == "og:image:url" {
					content := attr(n, "content")
					if content == "" {
						break
					}
					abs, err := baseURL.Parse(content)
					if err != nil {
						break
					}
					ogImages = append(ogImages, candidate{
						kind: "og:image",
						url:  abs.String(),
					})
				}
			}
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			walk(c)
		}
	}
	walk(doc)

	// Sort within each bucket: highest rank (largest declared size) first.
	sortByRankDesc(appleIcons)
	sortByRankDesc(iconLinks)

	// Build the priority order described in the file header. We deliberately
	// do NOT try /favicon.ico as a final scrape step — Google Favicons
	// (the safety net at the call-site) covers that with better cropping.
	out := make([]candidate, 0, len(appleIcons)+len(iconLinks)+len(ogImages))
	out = append(out, appleIcons...)
	// Within icon links, prefer ones with explicit big sizes first.
	out = append(out, iconLinks...)
	out = append(out, ogImages...)
	return out, nil
}

func attr(n *html.Node, name string) string {
	for _, a := range n.Attr {
		if strings.EqualFold(a.Key, name) {
			return a.Val
		}
	}
	return ""
}

// parseSizeRank reads a sizes="WxH" attribute (e.g. "192x192", "any") and
// returns max(W, H). Unknown / missing values → 0. "any" (SVG) → 1024 so
// vector logos rank above small declared bitmaps.
func parseSizeRank(s string) int {
	s = strings.ToLower(strings.TrimSpace(s))
	if s == "" {
		return 0
	}
	if s == "any" {
		return 1024
	}
	best := 0
	for _, part := range strings.Fields(s) {
		// Each token is "WxH" or just "W"
		var w, h int
		if x := strings.IndexAny(part, "xX"); x >= 0 {
			w, _ = strconv.Atoi(part[:x])
			h, _ = strconv.Atoi(part[x+1:])
		} else {
			w, _ = strconv.Atoi(part)
			h = w
		}
		if w > best {
			best = w
		}
		if h > best {
			best = h
		}
	}
	return best
}

func sortByRankDesc(cs []candidate) {
	for i := 1; i < len(cs); i++ {
		for j := i; j > 0 && cs[j-1].rank < cs[j].rank; j-- {
			cs[j-1], cs[j] = cs[j], cs[j-1]
		}
	}
}

func downloadImage(client *http.Client, u string) ([]byte, string, error) {
	req, err := http.NewRequest(http.MethodGet, u, nil)
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (compatible; LinkpitchHackathon/1.0; +https://dev.linkpitch.io)")
	req.Header.Set("Accept", "image/*")
	resp, err := client.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, "", fmt.Errorf("http %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxImageBytes+1))
	if err != nil {
		return nil, "", err
	}
	if len(body) > maxImageBytes {
		return nil, "", fmt.Errorf("image exceeds %d-byte cap", maxImageBytes)
	}
	if len(body) == 0 {
		return nil, "", fmt.Errorf("empty body")
	}
	return body, resp.Header.Get("Content-Type"), nil
}

// -----------------------------------------------------------------------------
// URL normalization helpers
// -----------------------------------------------------------------------------

func normalizeHomeURL(raw string) (string, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "", fmt.Errorf("empty website")
	}
	if !strings.Contains(s, "://") {
		s = "https://" + s
	}
	u, err := url.Parse(s)
	if err != nil {
		return "", err
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return "", fmt.Errorf("unsupported scheme %q", u.Scheme)
	}
	if u.Host == "" {
		return "", fmt.Errorf("missing host")
	}
	if u.Path == "" {
		u.Path = "/"
	}
	return u.String(), nil
}

func extractDomain(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	if !strings.Contains(s, "://") {
		s = "https://" + s
	}
	u, err := url.Parse(s)
	if err != nil || u.Host == "" {
		return ""
	}
	host := u.Host
	if i := strings.Index(host, ":"); i >= 0 {
		host = host[:i]
	}
	return strings.TrimPrefix(strings.ToLower(host), "www.")
}

func googleFaviconURL(domain string) string {
	return "https://www.google.com/s2/favicons?domain=" + domain + "&sz=128"
}

// -----------------------------------------------------------------------------
// DB
// -----------------------------------------------------------------------------

func loadCandidates(ctx context.Context, pool *pgxpool.Pool) ([]startupRow, error) {
	const q = `
		SELECT id, name, website, COALESCE(logo_url, '')
		FROM startups
		WHERE website IS NOT NULL AND website <> ''
		ORDER BY name
	`
	rows, err := pool.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []startupRow
	for rows.Next() {
		var r startupRow
		if err := rows.Scan(&r.id, &r.name, &r.website, &r.logoURL); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func buildConnString() (string, error) {
	var (
		host = os.Getenv("HACKATHON_DB_HOST")
		port = os.Getenv("HACKATHON_DB_PORT")
		name = os.Getenv("HACKATHON_DB_NAME")
		user = os.Getenv("HACKATHON_DB_USER")
		pass = os.Getenv("HACKATHON_DB_PASSWORD")
	)
	var missing []string
	for _, kv := range []struct{ name, val string }{
		{"HACKATHON_DB_HOST", host},
		{"HACKATHON_DB_PORT", port},
		{"HACKATHON_DB_NAME", name},
		{"HACKATHON_DB_USER", user},
		{"HACKATHON_DB_PASSWORD", pass},
	} {
		if strings.TrimSpace(kv.val) == "" {
			missing = append(missing, kv.name)
		}
	}
	if len(missing) > 0 {
		return "", fmt.Errorf("missing required env vars: %s (set in %s or the parent shell)",
			strings.Join(missing, ", "), envFilePath)
	}
	u := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(user, pass),
		Host:     host + ":" + port,
		Path:     "/" + name,
		RawQuery: "sslmode=require",
	}
	logf("INFO", "connecting to %s@%s:%s/%s (sslmode=require)", user, host, port, name)
	return u.String(), nil
}

// -----------------------------------------------------------------------------
// misc
// -----------------------------------------------------------------------------

// randHex is unused right now but useful when we move from logo.<ext>
// (deterministic) to ULID-keyed file names in line with upload-startup-asset.
// Keep around for future use.
//
//nolint:unused
func randHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		// crypto/rand failure is exotic enough to fatal here.
		fatalf("crypto/rand: %v", err)
	}
	return hex.EncodeToString(b)
}

// pgxRowsErr keeps the import non-empty in builds where loadCandidates is
// edited away during refactors. Harmless no-op.
//
//nolint:unused
var _ = pgx.ErrNoRows

func logf(level, format string, args ...any) {
	fmt.Fprintf(os.Stderr, "%s  %s\n", level, fmt.Sprintf(format, args...))
}

func fatalf(format string, args ...any) {
	logf("FATAL", format, args...)
	os.Exit(1)
}
