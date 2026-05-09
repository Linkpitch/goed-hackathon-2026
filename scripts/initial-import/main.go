// initial-import — one-shot hydration of the hackathon Postgres database.
//
// Reads:
//   ../../data/data-import/resources.json   (~248 entries → resources)
//   ../../data/data-import/directory.json   (~220 entries → startups)
//
// Connection:
//   Reads HACKATHON_DB_HOST / _PORT / _NAME / _USER / _PASSWORD from
//   /x/alera/.env (loaded via godotenv, which handles CRLF cleanly) or
//   from the parent shell environment. Connects with sslmode=require.
//   The database itself must already exist on the remote — this script
//   does not CREATE DATABASE. Resetting the schema is done out-of-band
//   by dropping and recreating the `public` schema.
//
// Behavior:
//   • Bootstraps if needed: runs any un-applied migrations against the
//     remote DB — webapp-core migrations first (so the `users` table FK
//     target exists), then hackathon migrations from
//     /x/alera/projects/hackathon/data/migrations/hackathon/. Disable
//     with --skip-bootstrap.
//   • Validates closed-enum fields. Bad value → log error, skip that row.
//   • Coerces empty strings to NULL where the data model says nullable.
//   • Splits funding_type pipe-delimited string into text[].
//   • Hard-sets startups.verification_status='imported' per the spec;
//     preserves the *_original fields, programs_attended, notable_alumni.
//     Strips source fields prefixed with `_` (enrichment-pipeline metadata
//     not stored in our schema).
//   • Detects suspected description-name mismatches in directory.json (the
//     "alcomy carries alphaMountain's blurb" case). Logs a warning per
//     suspected row; never modifies the row.
//   • Idempotent: every INSERT uses ON CONFLICT (id) DO NOTHING. Re-running
//     changes 0 rows.
//
// Why direct pgx instead of webapp-core/database/execute-query?
//   /webapp-core/database/execute-query is `internalOnly: true` — only
//   reachable from in-process subrequests dispatched by the Alera runtime.
//   A standalone Go program can't talk to it over HTTP, so we connect
//   directly with pgx using the HACKATHON_DB_* credentials.
//
// Usage (from the alera root):
//
//   cd /x/alera/projects/hackathon/scripts/initial-import && go run .
//
// Flags:
//   --resources           path to resources.json
//   --directory           path to directory.json
//   --map                 deprecated alias for --directory
//   --migrations-dir      path to hackathon migrations dir
//   --core-migrations-dir path to webapp-core migrations dir
//   --skip-bootstrap      skip migration apply
//   --dry-run             parse + validate but write nothing

package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/joho/godotenv"
)

// =========================================================================
// flags / globals
// =========================================================================

var (
	flagResources         = flag.String("resources", "../../data/data-import/resources.json", "path to resources.json")
	flagDirectory         = flag.String("directory", "../../data/data-import/directory.json", "path to directory.json")
	flagMap               = flag.String("map", "", "deprecated: alias for --directory")
	flagMigrationsDir     = flag.String("migrations-dir", "../../data/migrations/hackathon", "directory containing app migration .sql files")
	flagCoreMigrationsDir = flag.String("core-migrations-dir", "/x/alera/projects/webapp-core/data/migrations", "directory containing webapp-core migration .sql files (run before app migrations)")
	flagSkipBootstrap     = flag.Bool("skip-bootstrap", false, "skip migration apply")
	flagDryRun            = flag.Bool("dry-run", false, "validate + transform but skip DB writes")
)

const envFilePath = "/x/alera/.env"

// =========================================================================
// closed-enum vocabularies (must match data model + 001_app_schema.sql)
// =========================================================================

var (
	enumServiceType = set(
		"funding-grant", "funding-loan", "funding-equity", "funding-prize",
		"tax-incentive", "mentorship", "accelerator", "incubator",
		"coworking", "makerspace", "training", "education", "talent",
		"legal", "marketing-sales", "export-trade", "chamber",
		"trade-association", "ecosystem-org", "gov-agency", "econ-dev",
		"event", "data-research", "real-estate", "networking",
	)
	enumTargetStage = set(
		"idea", "pre-seed", "seed", "early", "growth", "late", "any",
	)
	enumTargetDemographics = set(
		"women", "veteran", "minority", "latino", "black", "native",
		"aapi", "pacific-islander", "korean", "chinese", "lgbtq", "muslim",
		"new-american", "student", "youth", "rural", "any",
	)
	enumIndustryFocus = set(
		"any", "aerospace-defense", "agriculture", "arts-entertainment",
		"bio", "construction", "consumer", "cpg", "cybersecurity",
		"education", "energy", "film", "financial-services", "fintech",
		"healthcare-life-sciences", "hospitality-food", "manufacturing",
		"medtech", "other", "outdoor-rec", "retail-ecommerce",
		"service-trades", "software-it", "tourism",
	)
	enumGoalsServed = set(
		"validate-idea", "learn-business-basics", "find-customers",
		"find-space", "get-grant", "get-investment", "get-loan",
		"get-sbir-research-funding", "hire-and-train", "legal-and-ip",
		"scale-operations", "win-government-contracts",
		"export-international",
	)
	enumGeographicScope = set(
		"national", "statewide", "multi-county", "county", "city", "region",
	)
	enumRegionsServed = set(
		"wasatch-front", "northern-utah", "southern-utah", "central-utah",
		"eastern-utah", "uinta-basin", "bear-lake", "san-juan",
		"statewide", "national",
	)
	enumApplicationType = set(
		"application", "membership", "inquiry", "walk-in",
		"event-registration", "self-serve",
	)
	enumFundingType = set(
		"grant", "loan", "microloan", "equity", "convertible", "safe",
		"prize", "tax-credit",
	)
	enumVerificationStatus = set(
		"verified", "inferred",
	)
	enumSourceAddedBy = set(
		"original", "net-new",
	)

	enumStartupStage = set(
		"bootstrapped", "pre-seed", "seed",
		"series-a", "series-b", "series-c", "series-d-plus",
	)
	enumStartupEmployees = set(
		"2-10", "11-50", "51-200", "201-500", "501-1000", "1000-5000",
	)
	enumStartupSector = set(
		"b2b-software", "bio-medtech", "consumer", "energy",
		"fintech", "marketplaces", "security",
	)
	enumStartupLatLngPrecision = set(
		"city-jittered", "state-fallback",
	)
	enumStartupVerificationStatus = set(
		"imported", "scraped", "verified",
	)
	enumStartupFundingLastRoundSeries = set(
		"Bootstrapped", "Pre-seed", "Seed",
		"Series A", "Series B", "Series C", "Series D", "Series E+",
		"Acquired",
	)
)

// enumStartupVerificationStatus is documented here for parity with the
// schema; the importer hard-sets verification_status='imported' so we never
// actually consult this map at insert time. Keep it referenced.
var _ = enumStartupVerificationStatus

func set(values ...string) map[string]bool {
	m := make(map[string]bool, len(values))
	for _, v := range values {
		m[v] = true
	}
	return m
}

// =========================================================================
// counters
// =========================================================================

type counters struct {
	inserted int
	skipped  int // already present (ON CONFLICT DO NOTHING returned 0 rows)
	errored  int // validation or DB error → row not attempted / failed
}

func (c counters) String() string {
	return fmt.Sprintf("inserted=%d skipped=%d errored=%d (total=%d)",
		c.inserted, c.skipped, c.errored,
		c.inserted+c.skipped+c.errored)
}

// =========================================================================
// main
// =========================================================================

func main() {
	flag.Parse()
	ctx := context.Background()

	logf("INFO", "starting initial-import (dryRun=%v skipBootstrap=%v)", *flagDryRun, *flagSkipBootstrap)

	// ─── Resolve --map → --directory (back-compat) ──────────────────────
	directoryPath := *flagDirectory
	if *flagMap != "" {
		logf("WARN", "--map is deprecated; use --directory instead")
		// If --map is provided it wins. Anyone passing both is asking
		// for trouble; the warning above is enough.
		directoryPath = *flagMap
	}

	// ─── Load .env (best-effort) and resolve DB connection ─────────────
	// godotenv.Load reads /x/alera/.env into os.Environ for keys not
	// already set. CRLF line endings are handled cleanly. Missing file
	// is non-fatal — the env-var validation below produces a clearer
	// error if HACKATHON_DB_* is genuinely absent.
	if err := godotenv.Load(envFilePath); err != nil {
		logf("INFO", "%s not loaded (%v); falling back to process environment", envFilePath, err)
	}

	connStr, err := buildConnString()
	if err != nil {
		fatalf("%v", err)
	}

	// ─── Bootstrap (migrations only — DB must already exist) ───────────
	if !*flagSkipBootstrap {
		if err := bootstrap(ctx, connStr); err != nil {
			fatalf("bootstrap failed: %v", err)
		}
	}

	// ─── Connect to the hackathon DB ────────────────────────────────────
	// In --dry-run mode we still want to validate the source data shape
	// without requiring the DB to be reachable. Pass nil through to
	// importResources / importStartups; doInsert short-circuits on dryRun.
	var conn *pgx.Conn
	if !*flagDryRun {
		c, err := pgx.Connect(ctx, connStr)
		if err != nil {
			fatalf("connect to hackathon DB: %v", err)
		}
		defer c.Close(ctx)
		conn = c
	}

	// ─── Load source files ──────────────────────────────────────────────
	resourcesRaw, err := readJSONArray(*flagResources)
	if err != nil {
		fatalf("reading resources file %q: %v", *flagResources, err)
	}
	logf("INFO", "loaded %d entries from %s", len(resourcesRaw), *flagResources)

	directoryRaw, err := readJSONArray(directoryPath)
	if err != nil {
		fatalf("reading directory file %q: %v", directoryPath, err)
	}
	logf("INFO", "loaded %d entries from %s", len(directoryRaw), directoryPath)

	// ─── Import ─────────────────────────────────────────────────────────
	resCounters := importResources(ctx, conn, resourcesRaw)
	startupCounters := importStartups(ctx, conn, directoryRaw)

	// ─── Summary ────────────────────────────────────────────────────────
	fmt.Println()
	fmt.Println("=========================================================")
	fmt.Println("initial-import summary")
	fmt.Println("=========================================================")
	fmt.Printf("  resources : %s\n", resCounters)
	fmt.Printf("  startups  : %s\n", startupCounters)
	fmt.Println("=========================================================")

	if resCounters.errored > 0 || startupCounters.errored > 0 {
		os.Exit(2)
	}
}

// =========================================================================
// connection string
// =========================================================================

// buildConnString reads HACKATHON_DB_* from the environment and assembles a
// pgx connection URI with sslmode=require. Missing or empty variables
// produce a single error listing all the missing names.
func buildConnString() (string, error) {
	var (
		host = os.Getenv("HACKATHON_DB_HOST")
		port = os.Getenv("HACKATHON_DB_PORT")
		name = os.Getenv("HACKATHON_DB_NAME")
		user = os.Getenv("HACKATHON_DB_USER")
		pass = os.Getenv("HACKATHON_DB_PASSWORD")
	)
	var missing []string
	for _, kv := range []struct {
		name, val string
	}{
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

// =========================================================================
// bootstrap: run any pending migrations
// =========================================================================

// bootstrap connects to the remote hackathon DB and runs un-applied
// migrations — webapp-core's first (so the `users` table referenced by
// startup_owner_claims FK exists), then the hackathon app's. The database
// itself must already exist; this script does not CREATE DATABASE.
func bootstrap(ctx context.Context, connStr string) error {
	if *flagDryRun {
		logf("INFO", "skipping bootstrap (--dry-run)")
		return nil
	}

	conn, err := pgx.Connect(ctx, connStr)
	if err != nil {
		return fmt.Errorf("connect to hackathon DB: %v", err)
	}
	defer conn.Close(ctx)

	if err := runMigrations(ctx, conn, *flagCoreMigrationsDir); err != nil {
		return fmt.Errorf("run webapp-core migrations: %v", err)
	}
	if err := runMigrations(ctx, conn, *flagMigrationsDir); err != nil {
		return fmt.Errorf("run hackathon migrations: %v", err)
	}
	return nil
}

// runMigrations mirrors webapp-core/routines/database/run-migrations: it
// auto-creates a `_migrations` table tracking name + applied_at, discovers
// .sql files in dir sorted lexically, and applies any whose name isn't yet
// recorded. Each migration runs in its own transaction.
func runMigrations(ctx context.Context, conn *pgx.Conn, dir string) error {
	if _, err := conn.Exec(ctx, `CREATE TABLE IF NOT EXISTS _migrations (
		id SERIAL PRIMARY KEY,
		name VARCHAR(255) UNIQUE NOT NULL,
		applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
	)`); err != nil {
		return fmt.Errorf("ensure _migrations table: %v", err)
	}

	rows, err := conn.Query(ctx, "SELECT name FROM _migrations")
	if err != nil {
		return fmt.Errorf("read _migrations: %v", err)
	}
	applied := map[string]bool{}
	for rows.Next() {
		var n string
		if err := rows.Scan(&n); err != nil {
			rows.Close()
			return err
		}
		applied[n] = true
	}
	rows.Close()

	entries, err := os.ReadDir(dir)
	if err != nil {
		return fmt.Errorf("read dir %q: %v", dir, err)
	}
	var files []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(strings.ToLower(e.Name()), ".sql") {
			files = append(files, e.Name())
		}
	}
	sort.Strings(files)

	for _, name := range files {
		if applied[name] {
			logf("INFO", "migration %s already applied", name)
			continue
		}
		path := filepath.Join(dir, name)
		body, rerr := os.ReadFile(path)
		if rerr != nil {
			return fmt.Errorf("read %s: %v", path, rerr)
		}

		tx, err := conn.Begin(ctx)
		if err != nil {
			return fmt.Errorf("begin tx for %s: %v", name, err)
		}
		if _, err := tx.Exec(ctx, string(body)); err != nil {
			tx.Rollback(ctx)
			return fmt.Errorf("apply %s: %v", name, err)
		}
		if _, err := tx.Exec(ctx, "INSERT INTO _migrations (name) VALUES ($1)", name); err != nil {
			tx.Rollback(ctx)
			return fmt.Errorf("record %s in _migrations: %v", name, err)
		}
		if err := tx.Commit(ctx); err != nil {
			return fmt.Errorf("commit %s: %v", name, err)
		}
		logf("INFO", "applied migration %s", name)
	}
	return nil
}

// =========================================================================
// resources
// =========================================================================

func importResources(ctx context.Context, conn *pgx.Conn, raw []map[string]any) counters {
	c := counters{}
	for i, row := range raw {
		id, _ := row["id"].(string)
		title, _ := row["title"].(string)

		if strings.TrimSpace(id) == "" {
			logf("ERROR", "resources[%d] (title=%q): missing id, skipping", i, title)
			c.errored++
			continue
		}

		query, params, err := buildResourceInsert(row)
		if err != nil {
			logf("ERROR", "resources[%d] id=%s title=%q: %v", i, id, title, err)
			c.errored++
			continue
		}

		inserted, derr := doInsert(ctx, conn, query, params)
		if derr != nil {
			logf("ERROR", "resources[%d] id=%s: db error: %v", i, id, derr)
			c.errored++
			continue
		}
		if inserted {
			c.inserted++
		} else {
			c.skipped++
		}
	}
	return c
}

func buildResourceInsert(row map[string]any) (string, []any, error) {
	id := strOf(row["id"])
	if id == "" {
		return "", nil, fmt.Errorf("missing id")
	}
	slug := strOf(row["slug"])
	if slug == "" {
		return "", nil, fmt.Errorf("missing slug")
	}
	title := strOf(row["title"])
	if title == "" {
		return "", nil, fmt.Errorf("missing title")
	}

	// ── Closed-enum scalars (NOT NULL on the table) ──────────────────────
	primaryService := strOf(row["primary_service"])
	if !enumServiceType[primaryService] {
		return "", nil, fmt.Errorf("invalid primary_service=%q", primaryService)
	}
	geographicScope := strOf(row["geographic_scope"])
	if !enumGeographicScope[geographicScope] {
		return "", nil, fmt.Errorf("invalid geographic_scope=%q", geographicScope)
	}

	verificationStatus := strOf(row["verification_status"])
	if verificationStatus == "" {
		verificationStatus = "inferred"
	}
	if !enumVerificationStatus[verificationStatus] {
		return "", nil, fmt.Errorf("invalid verification_status=%q", verificationStatus)
	}

	// ── Closed-enum scalars (nullable on the table) ──────────────────────
	applicationType := strOrNil(row["application_type"])
	if applicationType != nil && !enumApplicationType[applicationType.(string)] {
		return "", nil, fmt.Errorf("invalid application_type=%q", applicationType)
	}
	sourceAddedBy := strOrNil(row["source_added_by"])
	if sourceAddedBy != nil && !enumSourceAddedBy[sourceAddedBy.(string)] {
		return "", nil, fmt.Errorf("invalid source_added_by=%q", sourceAddedBy)
	}

	// ── Closed-enum array fields (NOT NULL DEFAULT '{}' on the table) ────
	serviceType, err := enumArrayField("service_type", row["service_type"], enumServiceType)
	if err != nil {
		return "", nil, err
	}
	// Per the data model, service_type[] must include primary_service.
	if !contains(serviceType, primaryService) {
		serviceType = append([]string{primaryService}, serviceType...)
	}

	targetStage, err := enumArrayField("target_stage", row["target_stage"], enumTargetStage)
	if err != nil {
		return "", nil, err
	}
	targetDemographics, err := enumArrayField("target_demographics", row["target_demographics"], enumTargetDemographics)
	if err != nil {
		return "", nil, err
	}
	industryFocus, err := enumArrayField("industry_focus", row["industry_focus"], enumIndustryFocus)
	if err != nil {
		return "", nil, err
	}
	regionsServed, err := enumArrayField("regions_served", row["regions_served"], enumRegionsServed)
	if err != nil {
		return "", nil, err
	}
	goalsServed, err := enumArrayField("goals_served", row["goals_served"], enumGoalsServed)
	if err != nil {
		return "", nil, err
	}

	// ── funding_type — pipe-delimited STRING in source, text[] in DB ─────
	fundingType, err := coerceFundingType(row["funding_type"])
	if err != nil {
		return "", nil, err
	}

	// ── Free-form arrays (no closed vocab) ───────────────────────────────
	countiesServed := strArray(row["counties_served"])
	citiesServed := strArray(row["cities_served"])
	keyOfferingsJSON, err := normalizeKeyOfferings(row["key_offerings"])
	if err != nil {
		return "", nil, fmt.Errorf("key_offerings: %v", err)
	}
	tags := strArray(row["tags"])

	// ── Coercions ────────────────────────────────────────────────────────
	lat := coerceFloat(row["lat"])
	lng := coerceFloat(row["lng"])
	isFree := coerceBool(row["is_free"])
	phone := coerceNullableString(row["phone"])
	email := coerceNullableString(row["email"])

	// ── jsonb fields ─────────────────────────────────────────────────────
	notableAlumni, err := jsonbOrNil(row["notable_alumni"])
	if err != nil {
		return "", nil, fmt.Errorf("notable_alumni: %v", err)
	}
	programsAttended, err := jsonbOrNil(row["programs_attended"])
	if err != nil {
		return "", nil, fmt.Errorf("programs_attended: %v", err)
	}

	// ── Build the INSERT ─────────────────────────────────────────────────
	b := newInsertBuilder("resources")
	b.add("id", id)
	b.add("slug", slug)
	b.add("title", title)
	b.add("short_description", emptyToNil(strOf(row["short_description"])))
	b.add("long_description", emptyToNil(strOf(row["long_description"])))

	b.add("primary_service", primaryService)
	b.addCast("service_type", serviceType, "text[]")

	b.addCast("target_stage", targetStage, "text[]")
	b.addCast("target_demographics", targetDemographics, "text[]")
	b.addCast("industry_focus", industryFocus, "text[]")

	b.addCast("goals_served", goalsServed, "text[]")

	b.add("geographic_scope", geographicScope)
	b.addCast("regions_served", regionsServed, "text[]")
	b.addCast("counties_served", countiesServed, "text[]")
	b.addCast("cities_served", citiesServed, "text[]")

	b.add("address", emptyToNil(strOf(row["address"])))
	b.add("lat", lat)
	b.add("lng", lng)

	b.add("link", emptyToNil(strOf(row["link"])))
	b.add("application_url", emptyToNil(strOf(row["application_url"])))
	b.add("application_type", applicationType)
	b.add("email", email)
	b.add("phone", phone)

	b.add("is_free", isFree)
	b.add("fee_summary", emptyToNil(strOf(row["fee_summary"])))
	b.add("deadlines", emptyToNil(strOf(row["deadlines"])))
	b.add("eligibility_summary", emptyToNil(strOf(row["eligibility_summary"])))

	b.addCast("key_offerings", keyOfferingsJSON, "jsonb")
	b.add("funding_amount_range", emptyToNil(strOf(row["funding_amount_range"])))
	b.addCast("funding_type", fundingType, "text[]")
	b.addCast("tags", tags, "text[]")

	b.add("verification_status", verificationStatus)
	b.add("verification_notes", emptyToNil(strOf(row["verification_notes"])))
	b.add("source_added_by", sourceAddedBy)

	if notableAlumni != nil {
		b.addCast("notable_alumni", *notableAlumni, "jsonb")
	}
	b.add("alumni_source_url", emptyToNil(strOf(row["alumni_source_url"])))
	b.add("alumni_check_notes", emptyToNil(strOf(row["alumni_check_notes"])))
	if programsAttended != nil {
		b.addCast("programs_attended", *programsAttended, "jsonb")
	}

	b.add("description_original", emptyToNil(strOf(row["description_original"])))
	b.add("communities_original", emptyToNil(strOf(row["communities_original"])))
	b.add("industries_original", emptyToNil(strOf(row["industries_original"])))
	b.add("locations_original", emptyToNil(strOf(row["locations_original"])))
	b.add("topics_original", emptyToNil(strOf(row["topics_original"])))

	q, params := b.buildOnConflictDoNothing("id")
	return q, params, nil
}

// =========================================================================
// startups
// =========================================================================

func importStartups(ctx context.Context, conn *pgx.Conn, raw []map[string]any) counters {
	c := counters{}

	// Build name-token lookup table for the description-name mismatch heuristic.
	nameTokens := make(map[string]string) // token → owning name
	for _, row := range raw {
		name, _ := row["name"].(string)
		tok := nameToken(name)
		if tok != "" && len(tok) >= 4 {
			if _, exists := nameTokens[tok]; !exists {
				nameTokens[tok] = name
			}
		}
	}

	seen := make(map[string]bool, len(raw))

	for i, row := range raw {
		id, _ := row["id"].(string)
		name, _ := row["name"].(string)
		if strings.TrimSpace(id) == "" {
			logf("ERROR", "startups[%d] (name=%q): missing id, skipping", i, name)
			c.errored++
			continue
		}
		if seen[id] {
			logf("WARN", "startups[%d] id=%s: duplicate id in source data; ON CONFLICT will keep first occurrence", i, id)
		}
		seen[id] = true

		// Description-name mismatch heuristic — log only.
		checkDescriptionMismatch(id, name, strOf(row["description"]), nameTokens)

		query, params, err := buildStartupInsert(row)
		if err != nil {
			logf("ERROR", "startups[%d] id=%s name=%q: %v", i, id, name, err)
			c.errored++
			continue
		}

		inserted, derr := doInsert(ctx, conn, query, params)
		if derr != nil {
			logf("ERROR", "startups[%d] id=%s: db error: %v", i, id, derr)
			c.errored++
			continue
		}
		if inserted {
			c.inserted++
		} else {
			c.skipped++
		}
	}
	return c
}

func buildStartupInsert(row map[string]any) (string, []any, error) {
	id := strOf(row["id"])
	if id == "" {
		return "", nil, fmt.Errorf("missing id")
	}
	slug := strOf(row["slug"])
	if slug == "" {
		slug = id
	}
	name := strOf(row["name"])
	if name == "" {
		return "", nil, fmt.Errorf("missing name")
	}

	sector := strOf(row["sector"])
	if !enumStartupSector[sector] {
		return "", nil, fmt.Errorf("invalid sector=%q", sector)
	}

	stage := strOrNil(row["stage"])
	if stage != nil && !enumStartupStage[stage.(string)] {
		return "", nil, fmt.Errorf("invalid stage=%q", stage)
	}
	employees := strOrNil(row["employees"])
	if employees != nil && !enumStartupEmployees[employees.(string)] {
		return "", nil, fmt.Errorf("invalid employees=%q", employees)
	}
	latLngPrecision := strOrNil(row["lat_lng_precision"])
	if latLngPrecision != nil && !enumStartupLatLngPrecision[latLngPrecision.(string)] {
		return "", nil, fmt.Errorf("invalid lat_lng_precision=%q", latLngPrecision)
	}

	// Per spec: hard-set verification_status='imported'.
	verificationStatus := "imported"
	source := strOf(row["source"])
	if source == "" {
		source = "state-provided"
	}

	lat := coerceFloat(row["lat"])
	lng := coerceFloat(row["lng"])
	foundedYear := coerceInt(row["founded_year"])
	isHiring := coerceBool(row["is_hiring"])

	photoGallery := strArray(row["photo_gallery"])
	tags := strArray(row["tags"])

	// ── Enrichment-pipeline scalars ───────────────────────────
	// Source field name `employee_count_exact` maps to our `employees_count`.
	employeesCount := coerceInt(row["employee_count_exact"])
	openPositionsCount := coerceInt(row["open_positions_count"])
	fundingTotalUSD := coerceInt(row["funding_total_usd"])
	fundingLastRoundYear := coerceInt(row["funding_last_round_year"])

	fundingLastRoundSeries := strOrNil(row["funding_last_round"])
	if fundingLastRoundSeries != nil && !enumStartupFundingLastRoundSeries[fundingLastRoundSeries.(string)] {
		return "", nil, fmt.Errorf("invalid funding_last_round=%q", fundingLastRoundSeries)
	}

	companyStatus := strOf(row["company_status"])
	if companyStatus == "" {
		companyStatus = "active"
	}
	statusNote := coerceNullableString(row["status_note"])

	// programs_attended is NOT NULL DEFAULT '[]'::jsonb; always pass a value.
	progsRaw, hasProgs := row["programs_attended"]
	progsJSON := "[]"
	if hasProgs && progsRaw != nil {
		bb, err := json.Marshal(progsRaw)
		if err != nil {
			return "", nil, fmt.Errorf("programs_attended: %v", err)
		}
		progsJSON = string(bb)
	}

	b := newInsertBuilder("startups")
	b.add("id", id)
	b.add("slug", slug)
	b.add("name", name)

	b.add("description", coerceNullableString(row["description"]))

	b.add("website", coerceNullableString(row["website"]))
	b.add("linkedin_url", coerceNullableString(row["linkedin_url"]))

	b.add("address", coerceNullableString(row["address"]))
	b.add("street", coerceNullableString(row["street"]))
	b.add("city", coerceNullableString(row["city"]))
	b.add("state", coerceNullableString(row["state"]))
	b.add("lat", lat)
	b.add("lng", lng)
	b.add("lat_lng_precision", latLngPrecision)

	b.add("stage", stage)
	b.add("employees", employees)
	b.add("sector", sector)

	b.add("founded_year", foundedYear)
	b.add("is_hiring", isHiring)
	b.add("job_postings_url", coerceNullableString(row["job_postings_url"]))
	b.add("logo_url", coerceNullableString(row["logo_url"]))
	b.addCast("photo_gallery", photoGallery, "text[]")
	b.addCast("tags", tags, "text[]")

	b.addCast("programs_attended", progsJSON, "jsonb")

	b.add("employees_count", employeesCount)
	b.add("open_positions_count", openPositionsCount)

	b.add("funding_total_usd", fundingTotalUSD)
	b.add("funding_last_round_series", fundingLastRoundSeries)
	b.add("funding_last_round_year", fundingLastRoundYear)

	b.add("company_status", companyStatus)
	b.add("status_note", statusNote)

	b.add("verification_status", verificationStatus)
	b.add("source", source)

	q, params := b.buildOnConflictDoNothing("id")
	return q, params, nil
}

// =========================================================================
// description-name mismatch heuristic
// =========================================================================

var nonAlnumRe = regexp.MustCompile(`[^a-z0-9]+`)

func nameToken(name string) string {
	return nonAlnumRe.ReplaceAllString(strings.ToLower(name), "")
}

// checkDescriptionMismatch flags rows whose description appears to belong to
// a different startup. The classic case: alcomy's description contains the
// token "alphamountain" but does not contain "alcomy".
func checkDescriptionMismatch(id, name, description string, nameTokens map[string]string) {
	if description == "" {
		return
	}
	descNorm := nonAlnumRe.ReplaceAllString(strings.ToLower(description), "")
	ownTok := nameToken(name)

	if ownTok != "" && len(ownTok) >= 4 && strings.Contains(descNorm, ownTok) {
		return
	}
	for tok, otherName := range nameTokens {
		if tok == ownTok {
			continue
		}
		if strings.Contains(descNorm, tok) {
			logf("WARN",
				"startups id=%s name=%q: suspected description-name mismatch — description mentions %q but not %q",
				id, name, otherName, name)
			return
		}
	}
}

// =========================================================================
// INSERT builder
// =========================================================================

type insertBuilder struct {
	table  string
	cols   []string
	vals   []string
	params []any
}

func newInsertBuilder(table string) *insertBuilder {
	return &insertBuilder{table: table}
}

func (b *insertBuilder) add(col string, v any) {
	b.params = append(b.params, v)
	b.cols = append(b.cols, col)
	b.vals = append(b.vals, fmt.Sprintf("$%d", len(b.params)))
}

func (b *insertBuilder) addCast(col string, v any, cast string) {
	b.params = append(b.params, v)
	b.cols = append(b.cols, col)
	b.vals = append(b.vals, fmt.Sprintf("$%d::%s", len(b.params), cast))
}

func (b *insertBuilder) buildOnConflictDoNothing(conflictCol string) (string, []any) {
	q := fmt.Sprintf(
		"INSERT INTO %s (%s) VALUES (%s) ON CONFLICT (%s) DO NOTHING",
		b.table,
		strings.Join(b.cols, ", "),
		strings.Join(b.vals, ", "),
		conflictCol,
	)
	return q, b.params
}

// =========================================================================
// type coercions
// =========================================================================

func strOf(v any) string {
	if v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	return ""
}

func strOrNil(v any) any {
	if v == nil {
		return nil
	}
	s, ok := v.(string)
	if !ok {
		return nil
	}
	if s == "" {
		return nil
	}
	return s
}

func coerceNullableString(v any) any {
	if v == nil {
		return nil
	}
	s, ok := v.(string)
	if !ok {
		return nil
	}
	if s == "" {
		return nil
	}
	return s
}

func emptyToNil(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func coerceFloat(v any) any {
	switch n := v.(type) {
	case nil:
		return nil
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
	case string:
		return nil
	}
	return nil
}

func coerceInt(v any) any {
	switch n := v.(type) {
	case nil:
		return nil
	case float64:
		return int64(n)
	case int:
		return int64(n)
	case int64:
		return n
	case json.Number:
		i, err := n.Int64()
		if err != nil {
			return nil
		}
		return i
	case string:
		return nil
	}
	return nil
}

func coerceBool(v any) any {
	switch b := v.(type) {
	case nil:
		return nil
	case bool:
		return b
	case string:
		return nil
	}
	return nil
}

func coerceFundingType(v any) ([]string, error) {
	if v == nil {
		return []string{}, nil
	}
	switch x := v.(type) {
	case string:
		if x == "" {
			return []string{}, nil
		}
		parts := strings.Split(x, "|")
		out := make([]string, 0, len(parts))
		for _, p := range parts {
			p = strings.TrimSpace(p)
			if p == "" {
				continue
			}
			if !enumFundingType[p] {
				return nil, fmt.Errorf("invalid funding_type=%q (full string %q)", p, x)
			}
			out = append(out, p)
		}
		return out, nil
	case []any:
		out := make([]string, 0, len(x))
		for _, e := range x {
			s, ok := e.(string)
			if !ok {
				return nil, fmt.Errorf("funding_type element not a string: %v", e)
			}
			if !enumFundingType[s] {
				return nil, fmt.Errorf("invalid funding_type=%q", s)
			}
			out = append(out, s)
		}
		return out, nil
	}
	return nil, fmt.Errorf("funding_type unexpected type %T", v)
}

func enumArrayField(field string, v any, vocab map[string]bool) ([]string, error) {
	if v == nil {
		return []string{}, nil
	}
	arr, ok := v.([]any)
	if !ok {
		return nil, fmt.Errorf("%s: expected array, got %T", field, v)
	}
	out := make([]string, 0, len(arr))
	for _, e := range arr {
		s, ok := e.(string)
		if !ok {
			return nil, fmt.Errorf("%s: element not a string: %v", field, e)
		}
		if !vocab[s] {
			return nil, fmt.Errorf("%s: invalid value %q", field, s)
		}
		out = append(out, s)
	}
	return out, nil
}

func strArray(v any) []string {
	if v == nil {
		return []string{}
	}
	arr, ok := v.([]any)
	if !ok {
		return []string{}
	}
	out := make([]string, 0, len(arr))
	for _, e := range arr {
		if s, ok := e.(string); ok {
			out = append(out, s)
		}
	}
	return out
}

// jsonbOrNil marshals a value to a JSON string for the ::jsonb cast. Returns
// nil for absent / JSON-null / empty array — the data model says
// "absent → NULL, not empty array" for notable_alumni and programs_attended.
func jsonbOrNil(v any) (*string, error) {
	if v == nil {
		return nil, nil
	}
	if arr, ok := v.([]any); ok && len(arr) == 0 {
		return nil, nil
	}
	b, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	s := string(b)
	if s == "null" {
		return nil, nil
	}
	return &s, nil
}

// normalizeKeyOfferings validates and serializes the new key_offerings shape:
// an array of {text: string, when?: object|null}. The `when` object is open
// — we don't validate its keys/values, just that it's an object or null.
// Returns a JSON string ready for ::jsonb cast. Empty/absent input → "[]".
// Strings (the OLD shape) are also accepted and lifted into {text: s} for
// backward compatibility with any source still emitting flat strings.
func normalizeKeyOfferings(v any) (string, error) {
	if v == nil {
		return "[]", nil
	}
	arr, ok := v.([]any)
	if !ok {
		return "", fmt.Errorf("expected array, got %T", v)
	}
	out := make([]any, 0, len(arr))
	for i, e := range arr {
		switch x := e.(type) {
		case string:
			if x == "" {
				continue
			}
			out = append(out, map[string]any{"text": x})
		case map[string]any:
			text, _ := x["text"].(string)
			if text == "" {
				return "", fmt.Errorf("item[%d]: missing/empty text", i)
			}
			item := map[string]any{"text": text}
			if w, hasWhen := x["when"]; hasWhen && w != nil {
				whenObj, ok := w.(map[string]any)
				if !ok {
					return "", fmt.Errorf("item[%d]: when must be object or null, got %T", i, w)
				}
				item["when"] = whenObj
			}
			out = append(out, item)
		default:
			return "", fmt.Errorf("item[%d]: expected object or string, got %T", i, e)
		}
	}
	b, err := json.Marshal(out)
	if err != nil {
		return "", err
	}
	return string(b), nil
}

func contains(s []string, v string) bool {
	for _, x := range s {
		if x == v {
			return true
		}
	}
	return false
}

// =========================================================================
// DB execution
// =========================================================================

// doInsert runs an INSERT … ON CONFLICT (id) DO NOTHING and reports whether
// a row was actually inserted (CommandTag.RowsAffected() == 1) vs skipped (0).
func doInsert(ctx context.Context, conn *pgx.Conn, query string, params []any) (inserted bool, err error) {
	if *flagDryRun {
		return true, nil
	}
	tag, err := conn.Exec(ctx, query, params...)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// =========================================================================
// io helpers
// =========================================================================

func readJSONArray(path string) ([]map[string]any, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	var raw []map[string]any
	if err := json.NewDecoder(f).Decode(&raw); err != nil {
		return nil, err
	}
	return raw, nil
}

// =========================================================================
// logging
// =========================================================================

func logf(level, format string, args ...any) {
	fmt.Fprintf(os.Stderr, "[%s] %s %s\n",
		time.Now().Format("15:04:05"),
		padRight(level, 5),
		fmt.Sprintf(format, args...))
}

func fatalf(format string, args ...any) {
	logf("FATAL", format, args...)
	os.Exit(1)
}

func padRight(s string, n int) string {
	if len(s) >= n {
		return s
	}
	return s + strings.Repeat(" ", n-len(s))
}
