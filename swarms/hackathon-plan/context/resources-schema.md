# Founder's Navigator — Resource Schema & Filter Taxonomy

The schema for a single resource entry, plus the controlled vocabularies that power founder-facing filters. Source of truth: `resources.json` (currently 248 entries).

## Core principles
1. **`goals_served` is the primary founder-journey facet.** A 13-value closed enum covering the full founder journey from idea to international expansion. This is the most natural way to interpret a founder's free-text query ("I need help finding customers", "I want to validate this idea") — prefer it over `service_type` / `funding_type` for intent-mapping.
2. **Every filter is fed by a closed enum.** No free-text in fields the UI filters on.
3. **Multi-value fields are arrays**, not pipe-delimited strings. No exceptions.
4. **Verification status is explicit.** `verified` = pulled from the resource's own site; `inferred` = rule-based classification.

## Schema (full)

```jsonc
{
  "id": "2543",
  "slug": "utah-dws",                       // url-safe id
  "title": "Utah Department of Workforce Services",
  "short_description": "≤140 char one-liner for cards",
  "long_description": "2-3 sentence summary the UI shows",

  "service_type": ["funding-grant","mentorship", "..."],   // see vocab below
  "primary_service": "funding-grant",                      // single most-defining type
  "target_stage": ["idea","pre-seed","seed","early","growth","late","any"],
  "target_demographics": ["women","veteran","..."],
  "industry_focus": ["any","aerospace-defense","..."],

  "geographic_scope": "national|statewide|multi-county|county|city|region",
  "regions_served": ["wasatch-front","..."],
  "counties_served": ["Salt Lake","Utah","Davis","Weber"],
  "cities_served": ["Salt Lake City","Provo"],
  "address": "...",                         // physical HQ if applicable
  "lat": 40.76, "lng": -111.89,             // for map overlay

  "link": "https://jobs.utah.gov/",
  "application_url": "https://...",         // direct apply link if separate from main link
  "application_type": "application|membership|inquiry|walk-in|event-registration|self-serve",
  "email": "...",
  "phone": "+1-801-...",

  "is_free": true,
  "fee_summary": "Free | $X membership | varies",
  "deadlines": "rolling | quarterly | annual cohort: applications open Mar/Sep | event-based",

  "eligibility_summary": "Plain-English 1-2 sentences on who qualifies",

  "key_offerings": [
    { "text": "1:1 advisory" },
    { "text": "$5K-$50K microloans",
      "when": { "stage": ["pre-seed","seed"] } },
    { "text": "Cohort-based 12-week program",
      "when": { "goals": ["validate-idea","learn-business-basics"] } }
  ],
  "funding_amount_range": "5000-50000",                    // for funding entries
  "funding_type": ["equity","convertible"],                // multi-value; see vocab below

  "tags": ["women-owned","first-time-founder","scaling","hardware","b2b"],

  "goals_served": ["get-investment","scale-operations"],   // 13-value closed enum; primary founder-journey facet

  "verification_status": "verified|inferred",
  "verification_notes": "Confirmed eligibility on /apply page",
  "source_added_by": "original|net-new",    // provenance: source sheet vs. added during enrichment

  // Alumni tracking (present on a subset, mostly VC / accelerator / incubator entries)
  "notable_alumni": [
    { "map_id": "lendio", "name": "Lendio",
      "match_confidence": "high",
      "source": "https://mercatopartners.com/portfolio" }
  ],
  "alumni_source_url": "https://mercatopartners.com/portfolio",
  "alumni_check_notes": "From mercatopartners.com/portfolio. Listed 32; matched 5 to the map.",

  // Raw pipe-delimited strings preserved from the source sheet
  "communities_original": "...",
  "industries_original": "...",
  "locations_original": "...",
  "topics_original": "...",
  "description_original": "..."
}
```

The `*_original` fields carry the raw pipe-delimited strings from the source sheet so legacy consumers and audit checks can still see what the source said. UI filtering and display use the structured fields above them.

### `key_offerings` shape (structured, not strings)

Each entry is `{ text, when? }`:

- `text` (required) — the offering itself (e.g. "$5K–$50K microloans").
- `when` (optional) — open predicate object. Absent or null means the offering always applies. When present, keys are **facet shorthands** (NOT the same as the top-level field names) and values are arrays from those facets' vocabularies. Multiple keys combine with AND; values within a single key combine with OR.

  Shorthand → top-level mapping:

  | shorthand | top-level field |
  |---|---|
  | `stage` | `target_stage` |
  | `industry` | `industry_focus` |
  | `demographics` | `target_demographics` |
  | `goals` | `goals_served` |

  These shorthands are a deliberately shorter vocabulary used **only** inside `when` predicates; they are not plural/singular variants of the top-level names.

### Free-text search reaches into `key_offerings.text`

The `q` parameter on `list-resources` matches against `title`, `short_description`, `long_description`, `tags`, AND inside the `text` field of `key_offerings` items. Domain-specific terms ("CDFI", "FDA 510(k)", "agritourism") that don't fit any closed enum often surface useful matches via `q`.

## Filter-facing controlled vocabularies

These are the values that actually appear in `resources.json`. Strings the UI filters on must come from these lists.

### `service_type` (multi)

| slug | what it means |
|------|---------------|
| `funding-grant` | Non-dilutive grants (state, federal, foundation) |
| `funding-loan` | Loans, microloans, revolving loan funds |
| `funding-equity` | VC, angel, equity investors |
| `funding-prize` | Pitch comp / prize money |
| `tax-incentive` | Tax credits, EDTIF, opportunity zones |
| `mentorship` | 1:1 mentor matching, advisory hours |
| `accelerator` | Cohort-based program, often equity |
| `incubator` | Longer-term residency, often non-equity |
| `coworking` | Shared physical workspace |
| `makerspace` | Shared physical fabrication / tools |
| `training` | Classes, workshops, certificate programs |
| `education` | University programs, degrees |
| `talent` | Hiring, workforce, apprenticeships |
| `legal` | Legal/IP/compliance support |
| `marketing-sales` | GTM, marketing, sales support |
| `export-trade` | International expansion, export support |
| `chamber` | Chamber of commerce |
| `trade-association` | Industry trade group |
| `ecosystem-org` | Convening / networking org |
| `gov-agency` | Government agency, state/federal |
| `econ-dev` | County/city/regional economic development |
| `event` | Recurring conference/summit |
| `data-research` | Market data, research institutes |
| `real-estate` | Site selection, real estate support |
| `networking` | Networking-focused groups (overlap with ecosystem-org) |

### `target_stage` (multi)
| slug | what it means |
|------|---------------|
| `idea` | Pre-formation, exploring an idea |
| `pre-seed` | Incorporated, no revenue, validating |
| `seed` | Early customers, seeking institutional money |
| `early` | $1M-$10M revenue, scaling go-to-market |
| `growth` | $10M+ revenue, scaling org |
| `late` | $50M+, prepping exit |
| `any` | Stage-agnostic |

### `target_demographics` (multi)
Use `any` when a resource has no demographic targeting (most resources).

`women`, `veteran`, `minority`, `latino`, `black`, `native`, `aapi`, `pacific-islander`, `korean`, `chinese`, `lgbtq`, `muslim`, `new-american`, `student`, `youth`, `rural`, `any`

### `goals_served` (multi) — PRIMARY founder-journey facet

The single most important filter for interpreting founder intent. Closed 13-value vocabulary covering the full founder journey from idea to international expansion. When a founder describes what they're trying to *accomplish* in plain language, map it here first.

| slug | what it means | typical founder phrasing |
|------|---------------|--------------------------|
| `validate-idea` | Pre-formation idea validation, market research | "is this a real problem", "validate my idea", "figure out if this works" |
| `learn-business-basics` | Foundational education for first-time founders | "new to all this", "how do I start a business", "first-time founder" |
| `find-customers` | Sales, GTM, customer acquisition, market access | "find customers", "first sales", "market access", "reach buyers" |
| `find-space` | Coworking, makerspace, retail/industrial real estate | "need a space", "office", "shop", "workshop", "coworking" |
| `get-grant` | Non-dilutive grant funding | "grant", "non-dilutive", "foundation funding" |
| `get-investment` | Equity / convertible / SAFE investment | "raise", "investors", "VC", "angel", "equity" |
| `get-loan` | Conventional or micro loans, SBA, CDFI lending | "loan", "line of credit", "SBA", "microloan" |
| `get-sbir-research-funding` | Federal R&D funding (SBIR/STTR) | "SBIR", "STTR", "research grant", "federal R&D" |
| `hire-and-train` | Workforce, hiring, apprenticeships, training programs | "hire", "workforce", "training my team", "apprentices" |
| `legal-and-ip` | Legal, IP, patents, trademarks, incorporation | "legal", "trademark", "patent", "IP", "incorporate" |
| `scale-operations` | Operational scaling, expansion, ops infrastructure | "scale", "grow operations", "expand the team" |
| `win-government-contracts` | GSA, state/federal procurement, govcon | "government contracts", "GSA", "sell to the state" |
| `export-international` | International expansion, export support | "export", "international", "sell overseas" |

Multi-goal queries are normal — "starting a fabrication shop" plausibly hits `[find-space, learn-business-basics, get-loan]`. Set all that genuinely apply; don't pad. Empty array means no specific goal was identified for that resource.

**Don't double-encode with `service_type` / `funding_type`.** If `goals_served: [get-loan]` captures the intent, you don't also need `service_type: [funding-loan]` and `funding_type: [loan]`. Reserve `service_type` for explicit noun-flavored requests ("accelerator", "coworking space") and `funding_type` for explicit instrument names ("convertible note", "SBA loan").

### `industry_focus` (multi)
Only the industries a resource actually specializes in. Use `any` for cross-industry resources.

`any`, `aerospace-defense`, `agriculture`, `arts-entertainment`, `bio`, `construction`, `consumer`, `cpg`, `cybersecurity`, `education`, `energy`, `film`, `financial-services`, `fintech`, `healthcare-life-sciences`, `hospitality-food`, `manufacturing`, `medtech`, `other`, `outdoor-rec`, `retail-ecommerce`, `service-trades`, `software-it`, `tourism`

- `retail-ecommerce` — retail storefronts and e-commerce / online stores.
- `service-trades` — plumbing, electrical, HVAC, landscaping, and other skilled service trades.

### `geographic_scope` (single)
- `national` — federal program / national resource available to Utahns
- `statewide` — Utah-wide
- `multi-county` — region (e.g., Five County, Mountainland)
- `county` — single county
- `city` — single city
- `region` — informal region (Bear Lake, Uinta Basin, etc.) — currently unused in data

### `regions_served`
- `wasatch-front` (Salt Lake, Utah, Davis, Weber, Tooele)
- `northern-utah` (Cache, Box Elder, Rich, Morgan)
- `southern-utah` (Washington, Iron, Beaver, Garfield, Kane, Wayne)
- `central-utah` (Sevier, Sanpete, Millard, Juab, Piute)
- `eastern-utah` (Carbon, Emery, Grand)
- `uinta-basin` (Uintah, Duchesne, Daggett)
- `bear-lake` (Rich + Idaho overlap)
- `san-juan` (San Juan)
- `statewide`
- `national`

### `application_type` (single)
`application`, `membership`, `inquiry`, `walk-in`, `event-registration`, `self-serve`

### `funding_type` (multi)
Array of slugs. Empty array (or omitted) when not applicable.

| slug | what it means |
|------|---------------|
| `grant` | Non-dilutive grant |
| `loan` | Conventional debt |
| `microloan` | Small-dollar loan, often <$50K |
| `equity` | Priced equity investment |
| `convertible` | Convertible note |
| `safe` | SAFE instrument |
| `prize` | Pitch-comp / competition prize |
| `tax-credit` | Tax credit or incentive |

#### Migration from the legacy string form

The field was previously a single string with pipe-compound values. The migration mapping:

| old string value | new array value | rows |
|---|---|---|
| `grant` | `["grant"]` | 21 |
| `loan` | `["loan"]` | 19 |
| `equity` | `["equity"]` | 15 |
| `equity\|convertible` | `["equity","convertible"]` | 5 |
| `equity\|safe` | `["equity","safe"]` | 5 |
| `prize` | `["prize"]` | 4 |
| `microloan` | `["microloan"]` | 2 |
| `tax-credit` | `["tax-credit"]` | 2 |
| `null` or `""` | `[]` (or omit) | — |

A jq one-liner for the data-side rewrite:

```sh
jq 'map(if (.funding_type // "") == "" then del(.funding_type)
      else .funding_type |= split("|") end)' \
  resources.json > resources.next.json
```

### `verification_status` (single)
Closed two-value vocabulary: `verified` (pulled from the resource's own site by a human or agent) or `inferred` (rule-based classification without direct confirmation). No other values are accepted.

### `source_added_by` (single)
- `original` — present in the source sheet (~189 entries)
- `net-new` — added during enrichment (~47 entries)
- `""` (empty string) — provenance not recorded (~12 entries)

## Deduplication

Known duplicate / near-duplicate entries flagged for merge:
- `2668` Bear River Association of Governments / `2694` Bear River Association of Governments
- `2695` Five County / `2733` Five County
- `2657` 1 Million Cups (Salt Lake) / `2909` 1MC Salt Lake
- `2552` SLCC The Mill / `2574` The Mill Entrepreneurship Center
- `2556` Utah Tech Atwood / `2573` Business Resource Center - Utah Tech / `2578` Atwood Innovation Plaza (related, may merge)
- `3770` First Step Entrepreneur / `3771` FSTEP Idea Explorer (parent + sub-tool)

## Quality flags

Entries flagged as not-actually-a-resource:
- `3623` Offices.net coworking, `3624` Offices.co — third-party directories. Recommend remove.
- `3783` A-Tech home plans — looks unrelated to startup support. Recommend remove pending verification.
- `3683` Ai Seminar for Small Businesses — one-time event, not a resource. Recommend reclassify or remove.
