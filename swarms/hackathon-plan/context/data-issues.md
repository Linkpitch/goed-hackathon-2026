# Data issues — consolidated

Operational caveats for `context/resources.json` and `context/map.json`. These are issues the build either inherits, fixes, or actively decides to live with.

---

## Resources data

### Duplicates still present

`2708` BIG Chamber and `2709` Cedar City Chamber share an office and phone — likely the same operation, both still in the dataset. Decide whether to merge.

### Entries flagged as not-actually-a-resource

| ID | Issue |
|---|---|
| `2731` ULCT (League of Cities) | Serves municipal governments, not founders. Optionally tag as `b2g`/`govtech` and surface only when the user signals B2G/govtech intent. |
| `2732` UAC (Counties) | Same as `2731`. Optional `b2g`/`govtech` tag; surface conditionally. |

Both are still in the dataset. Decide whether to keep, tag, recategorize, or remove.

### Empty or broken links

Eight resources have a missing or unreachable source URL:

| ID | Title | Issue |
|---|---|---|
| `2651` | A Bolder Way Forward | Link field empty |
| `2682` | Utah Center for Rural Development | Link field empty |
| `2562` | Startup Ogden | Site behind member portal |
| `2584` | Escalante City Innovation Center | Page empty |
| `2587` | Acceler8 Wasatch | Connection refused |
| `2620` | iHub | Minimal HTML returned |
| `2642` | Veteran-Owned Business Registry | SSL cert error |
| `2718` | Salina Chamber | No dedicated website (link is city government) |

UI implication: a "Visit website" button on these eight will look broken. Either suppress the button when the link is missing or dead, or pre-flag them.

### Defunct organizations not in the dataset

These four are documented as inactive in case anyone asks why they're missing:

- **Utah Capital Investment Corp (UCIC)** — in wind-down
- **Techstars Salt Lake** — no active 2026 cohort
- **USTAR**
- **LIFT Outdoor Accelerator**

## Map data

### Verification is decorative

Every row has `verification_status: "imported"`. Nothing is research-confirmed. If real verification ever happens, this field needs to become a real enum (e.g., `imported` → `scraped` → `verified`).

### Description-name mismatches

At least one row carries a description for a different company. `Alcomy`'s description is `alphaMountain`'s; both are in the dataset. The mismatch is in the source spreadsheet. Worth a sweep before launch.

### Sector narrowness

Seven sectors swallow everything (`b2b-software`, `bio-medtech`, `consumer`, `energy`, `fintech`, `marketplaces`, `security`). `b2b-software` is overloaded; `bio-medtech` collapses bio + medical device + diagnostics; `security` mixes cybersecurity and physical security.

### Wasatch-Front bias

Geographic distribution skews heavily Wasatch Front (Lehi, Provo, SLC, Draper, Park City). Whether that's Utah's actual ecosystem or selection bias from the source is unknown.

### 220 is the universe

No second source. If "impressive to investors" needs more density or different selection, that's a separate data-acquisition problem.

### Geocoding precision is uneven

- 146 rows: precise address (Nominatim)
- 64 rows: city-jittered (~2-mile deterministic jitter so pins don't stack)
- 10 rows: SLC-area fallback (no city in source)

34% of pins aren't where the company actually is. UI must either drop pin display, style imprecise pins differently, or accept the deception.

### Placeholder-only fields

`founded_year`, `is_hiring`, `job_postings_url`, `logo_url`, `photo_gallery` are `null`/`[]` on every row. Without a self-service profile flow or an enrichment pass, these stay empty.

---

## Open questions

1. **`2708`/`2709` BIG Chamber / Cedar City Chamber** — merge or leave?
2. **`2731`/`2732` ULCT / UAC** — keep with `b2g` tag, recategorize, or remove?
3. **The eight broken-link resources** — render with a disabled "Visit" affordance, hide them, or fix one-by-one?
4. **Map verification** — accept `"imported"` on every row, or set "research-confirmed" as the bar?
