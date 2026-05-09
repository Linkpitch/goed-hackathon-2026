# initial-import

One-shot hydration of the hackathon Postgres database from the source JSON
files. After this runs, Postgres is the source of truth.

## What it does

1. Reads `swarms/hackathon-plan/context/resources.json` (248 entries) →
   `resources` table.
2. Reads `swarms/hackathon-plan/context/map.json` (220 entries) →
   `startups` table.
3. Idempotent: every `INSERT` uses `ON CONFLICT (id) DO NOTHING`, so re-runs
   are no-ops.
4. Logs a per-table summary at the end: `inserted / skipped / errored`.

It also bootstraps the database on first run: connects to the
embedded-Postgres instance webapp-core manages, creates the `hackathon`
database if missing, then applies any un-applied migrations from
`webapp-core/data/migrations/` and `hackathon/data/migrations/hackathon/`.

## Usage

From this directory:

```sh
go run .
```

Or, if you've already built the binary:

```sh
./initial-import
```

### Flags

| Flag | Default | Purpose |
|---|---|---|
| `--port` | `0` (read from pid-file) | Embedded-Postgres port |
| `--pid-file` | `/x/alera/projects/webapp-core/data/embedded-postgres/postmaster.pid` | Where to discover the port |
| `--resources` | `../../swarms/hackathon-plan/context/resources.json` | Source resources file |
| `--map` | `../../swarms/hackathon-plan/context/map.json` | Source startup map file |
| `--migrations-dir` | `../../data/migrations/hackathon` | App migrations directory |
| `--core-migrations-dir` | `/x/alera/projects/webapp-core/data/migrations` | webapp-core migrations |
| `--skip-bootstrap` | `false` | Skip `CREATE DATABASE` + migrations |
| `--dry-run` | `false` | Validate + transform; write nothing |

## Verification

After a successful run:

```sql
SELECT count(*) FROM resources;   -- 248
SELECT count(*) FROM startups;    -- 216
```

Re-running the importer changes 0 rows.

### Why startups returns 216, not 220

The source `map.json` has 220 entries but only 216 distinct ids. Four ids
appear twice — `referpro`, `neighbor`, `solo`, and `alcomy`. `ON CONFLICT
(id) DO NOTHING` keeps the first occurrence and silently drops the
duplicates, which is the expected behavior per the spec. (The spec called
out three of the four duplicates explicitly; the importer found the fourth
— `alcomy` — and logs it the same way.)

## Why this script talks to Postgres directly (not through execute-query)

`/webapp-core/database/execute-query` is `internalOnly: true` — only
reachable from in-process subrequests dispatched by the Alera runtime. A
standalone Go program can't talk to it over HTTP. The clean path is to
connect directly to the embedded-Postgres instance webapp-core manages,
using the published embedded-postgres conventions (user/pass =
`postgres`/`postgres`, port discovered from `postmaster.pid` line 4).

## Known caveats discovered while reading the source

- **lat/lng in resources are empty strings, not numbers.** 245 of 248 rows
  have `lat: ""`. Coerced to `NULL`.
- **funding_type is pipe-delimited.** Values like `"equity|convertible"` are
  split on `|` and validated against the closed enum before insertion.
- **is_free is sometimes `""`.** Coerced to `NULL`.
- **phone/email empty strings.** Both `null` and `""` become `NULL` in the
  table.
- **map.json has 4 duplicate ids, not 3** as the spec said. Handled by
  `ON CONFLICT`.
- **Description-name mismatches: heuristic flagged 9 rows.** The canonical
  `alcomy carries alphaMountain's blurb` case is one of them; the other
  eight are similar — descriptions that name another startup and not the
  startup the row purports to be about. The importer logs a `WARN` per
  suspected row and inserts the row as-is. Manual sweep happens later, per
  the spec.
- **Eight broken-link resources** (`2651`, `2682`, `2562`, `2584`, `2587`,
  `2620`, `2642`, `2718`) are imported with their existing `link` value;
  the UI is responsible for suppressing the "Visit website" button at
  render time, per the spec.
- **template1 has a collation version mismatch.** On systems whose libc/ICU
  version moved underneath the embedded cluster, `CREATE DATABASE
  hackathon` fails because the default template is `template1`. We
  explicitly use `TEMPLATE template0` to avoid that.

## Files

- `main.go` — entrypoint and all logic (single-file program)
- `go.mod`, `go.sum` — Go module declaration; depends only on
  `github.com/jackc/pgx/v5`
- `initial-import` — compiled binary (built by `go run` or `go build`)
