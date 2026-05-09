/**
 * Hackathon API Client
 * ====================
 *
 * Typed wrappers around every routine in the /hackathon/api swarm.
 *
 * This is the SINGLE import surface for hackathon frontends — founder
 * pages, admin pages, and design-variant frontends should call the
 * backend exclusively through this lib.
 *
 *     import api, { HackathonApiError } from 'hackathon--api--api';
 *
 *     try {
 *       const { resources, total } = await api.resources.list({
 *         service_type: ['accelerator'],
 *         target_stage: ['seed', 'early'],
 *       });
 *     } catch (e) {
 *       if (e instanceof HackathonApiError && e.field) {
 *         showFieldError(e.field, e.message);
 *       } else {
 *         throw e;
 *       }
 *     }
 *
 * All requests carry the cookie-based session automatically (via
 * `credentials: 'same-origin'`). Non-2xx responses throw a
 * `HackathonApiError` with `{ status, code, message, field? }` so the
 * UI can surface form-level validation errors verbatim.
 *
 * `WebappCore` is loaded via <script type="module"> on the page; it is
 * not imported here. We only use its global presence opportunistically
 * for the session-staleness check exposed by `auth.me()`. The actual
 * fetch logic in this lib stays standalone so the lib works on pages
 * that load webapp-core later or not at all.
 */

// --------------------------------------------------------------------
// Ambient global from webapp-core.js (script tag — never imported)
// --------------------------------------------------------------------

declare const WebappCore: any;

// ====================================================================
// Closed-enum string-literal unions
//
// These mirror the closed enums declared in the data models. If a model
// changes, these must be updated to match. Sources:
//   - /hackathon/resource    (data-models/resource/model.yaml)
//   - /hackathon/startup     (data-models/startup/model.yaml)
// ====================================================================

// ── Resource enums (data-models/resource/model.yaml) ────────────────

export type ResourceServiceType =
  | 'funding-grant'
  | 'funding-loan'
  | 'funding-equity'
  | 'funding-prize'
  | 'tax-incentive'
  | 'mentorship'
  | 'accelerator'
  | 'incubator'
  | 'coworking'
  | 'makerspace'
  | 'training'
  | 'education'
  | 'talent'
  | 'legal'
  | 'marketing-sales'
  | 'export-trade'
  | 'chamber'
  | 'trade-association'
  | 'ecosystem-org'
  | 'gov-agency'
  | 'econ-dev'
  | 'event'
  | 'data-research'
  | 'real-estate'
  | 'networking';

export type ResourceTargetStage =
  | 'idea'
  | 'pre-seed'
  | 'seed'
  | 'early'
  | 'growth'
  | 'late'
  | 'any';

export type ResourceTargetDemographic =
  | 'women'
  | 'veteran'
  | 'minority'
  | 'latino'
  | 'black'
  | 'native'
  | 'aapi'
  | 'pacific-islander'
  | 'korean'
  | 'chinese'
  | 'lgbtq'
  | 'muslim'
  | 'new-american'
  | 'student'
  | 'youth'
  | 'rural'
  | 'any';

export type ResourceIndustryFocus =
  | 'any'
  | 'aerospace-defense'
  | 'agriculture'
  | 'arts-entertainment'
  | 'bio'
  | 'construction'
  | 'consumer'
  | 'cpg'
  | 'cybersecurity'
  | 'education'
  | 'energy'
  | 'film'
  | 'financial-services'
  | 'fintech'
  | 'healthcare-life-sciences'
  | 'hospitality-food'
  | 'manufacturing'
  | 'medtech'
  | 'other'
  | 'outdoor-rec'
  | 'retail-ecommerce'
  | 'service-trades'
  | 'software-it'
  | 'tourism';

export type ResourceGeographicScope =
  | 'national'
  | 'statewide'
  | 'multi-county'
  | 'county'
  | 'city'
  | 'region';

export type ResourceRegionServed =
  | 'wasatch-front'
  | 'northern-utah'
  | 'southern-utah'
  | 'central-utah'
  | 'eastern-utah'
  | 'uinta-basin'
  | 'bear-lake'
  | 'san-juan'
  | 'statewide'
  | 'national';

export type ResourceApplicationType =
  | 'application'
  | 'membership'
  | 'inquiry'
  | 'walk-in'
  | 'event-registration'
  | 'self-serve';

export type ResourceFundingType =
  | 'grant'
  | 'loan'
  | 'microloan'
  | 'equity'
  | 'convertible'
  | 'safe'
  | 'prize'
  | 'tax-credit';

export type ResourceVerificationStatus = 'verified' | 'inferred';

export type ResourceSourceAddedBy = 'original' | 'net-new';

export type ResourceGoalServed =
  | 'validate-idea'
  | 'learn-business-basics'
  | 'find-customers'
  | 'find-space'
  | 'get-grant'
  | 'get-investment'
  | 'get-loan'
  | 'get-sbir-research-funding'
  | 'hire-and-train'
  | 'legal-and-ip'
  | 'scale-operations'
  | 'win-government-contracts'
  | 'export-international';

// ── Startup enums (data-models/startup/model.yaml) ──────────────────

export type StartupStage =
  | 'bootstrapped'
  | 'pre-seed'
  | 'seed'
  | 'series-a'
  | 'series-b'
  | 'series-c'
  | 'series-d-plus';

export type StartupEmployeesBucket =
  | '2-10'
  | '11-50'
  | '51-200'
  | '201-500'
  | '501-1000'
  | '1000-5000';

export type StartupSector =
  | 'b2b-software'
  | 'bio-medtech'
  | 'consumer'
  | 'energy'
  | 'fintech'
  | 'marketplaces'
  | 'security';

export type StartupLatLngPrecision = 'city-jittered' | 'state-fallback';

export type StartupVerificationStatus = 'imported' | 'scraped' | 'verified';

/**
 * Closed vocabulary of `company_status` values accepted by the
 * `list-startups` filter today: `active`, `acquired`, `shutdown`.
 *
 * Intentionally narrower than the wire type on the `Startup` row,
 * which keeps `company_status: string` because the underlying
 * vocabulary is open and may grow without a code change. The filter
 * input is strict because the routine validates against this exact
 * closed set — any new status would require a coordinated routine +
 * lib update anyway, so the type catches that at the call site.
 */
export type StartupCompanyStatus = 'active' | 'acquired' | 'shutdown';

/**
 * Series label for a startup's most recent funding round. Closed enum
 * of mixed-case display strings sourced verbatim from the enrichment
 * pipeline. NOTE: these are display labels (e.g. `'Series A'`), NOT the
 * lowercased-hyphenated style used by `StartupStage` (e.g. `'series-a'`).
 * The two vocabularies are distinct.
 */
export type StartupFundingLastRoundSeries =
  | 'Bootstrapped'
  | 'Pre-seed'
  | 'Seed'
  | 'Series A'
  | 'Series B'
  | 'Series C'
  | 'Series D'
  | 'Series E+'
  | 'Acquired';

/**
 * Result-ordering options for `list-startups`. Closed enum, validated
 * server-side. Defaults to `'name_asc'` when omitted (preserving the
 * historical behaviour). All sorts use `name ASC` as a final tie-breaker
 * for stable LIMIT/OFFSET pagination.
 *
 * `'acquired_recency'` is best-effort: the routine pulls the first 4-digit
 * year out of `status_note` and falls back to `funding_last_round_year`.
 * Frontends that want only acquired companies should pair this sort with
 * `company_status: ['acquired']` — the routine does not couple them.
 */
export type StartupListSort =
  | 'name_asc'
  | 'funding_year_desc'
  | 'funding_total_desc'
  | 'acquired_recency';

// ====================================================================
// Data-model interfaces
//
// Snake-case JSON keys mirror the wire format produced by the routines
// (which mirrors the underlying data model). `string` instead of
// `Date` because the API returns ISO-8601 timestamps as strings.
// ====================================================================

/** A program / accelerator / VC alumni link on a Resource record. */
export interface NotableAlumni {
  map_id: string;
  name: string;
  match_confidence: 'high' | 'medium' | 'low';
  source: string;
}

/** A program-attended cross-link on a Startup or Resource record. */
export interface ProgramAttended {
  resource_id: string;
  title: string;
  source: string;
}

/**
 * One entry in a Resource's `key_offerings` array. `text` is the
 * offering itself; `when` is an optional open predicate that says when
 * this offering applies.
 *
 * `when` keys are facet shorthands (`stage`, `industry`, `demographics`,
 * `goals`) and values are arrays of allowed values from those facets'
 * vocabularies. Multiple keys combine with AND; values within a single
 * key combine with OR. Absent / null means the offering always applies.
 *
 * Intentionally typed as an open `Record<string, string[]>` rather than
 * a closed shape — the predicate vocabulary may grow.
 */
export interface ResourceKeyOffering {
  text: string;
  when?: Record<string, string[]> | null;
}

/**
 * A single state-curated resource for founders. Mirrors
 * /hackathon/resource — every column on the `resources` table.
 */
export interface Resource {
  id: string;
  slug: string;
  title: string;
  short_description: string;
  long_description: string;

  primary_service: ResourceServiceType | string;
  service_type: Array<ResourceServiceType | string>;

  target_stage: Array<ResourceTargetStage | string>;
  target_demographics: Array<ResourceTargetDemographic | string>;
  industry_focus: Array<ResourceIndustryFocus | string>;

  geographic_scope: ResourceGeographicScope | string;
  regions_served: Array<ResourceRegionServed | string>;
  counties_served: string[];
  cities_served: string[];
  address: string;
  lat: number | null;
  lng: number | null;

  link: string;
  application_url: string;
  application_type: ResourceApplicationType | '';
  email: string;
  phone: string;

  is_free: boolean | null;
  fee_summary: string;
  deadlines: string;
  eligibility_summary: string;

  key_offerings: ResourceKeyOffering[];
  funding_amount_range: string;
  funding_type: Array<ResourceFundingType | string>;
  tags: string[];

  goals_served: ResourceGoalServed[];

  verification_status: ResourceVerificationStatus;
  verification_notes: string;
  source_added_by: ResourceSourceAddedBy | null;

  notable_alumni: NotableAlumni[] | null;
  alumni_source_url: string;
  alumni_check_notes: string;
  programs_attended: ProgramAttended[] | null;

  description_original: string;
  communities_original: string;
  industries_original: string;
  locations_original: string;
  topics_original: string;

  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * A single Utah startup in the directory. Mirrors /hackathon/startup —
 * every column on the `startups` table.
 */
export interface Startup {
  id: string;
  slug: string;
  name: string;

  description: string | null;

  website: string | null;
  linkedin_url: string | null;

  address: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  lat: number | null;
  lng: number | null;
  lat_lng_precision: StartupLatLngPrecision | null;

  stage: StartupStage | null;
  employees: StartupEmployeesBucket | null;
  sector: StartupSector;

  founded_year: number | null;
  is_hiring: boolean | null;
  job_postings_url: string | null;
  logo_url: string | null;
  photo_gallery: string[];
  tags: string[];

  programs_attended: ProgramAttended[];

  employees_count: number | null;
  open_positions_count: number | null;

  funding_total_usd: number | null;
  funding_last_round_series: StartupFundingLastRoundSeries | null;
  funding_last_round_year: number | null;

  /**
   * Lifecycle status of the company itself. Free-text on the wire
   * (vocabulary will grow); known source values are `active`,
   * `acquired`, `shutdown`. Distinct from `verification_status`,
   * which tracks data quality, not company state.
   */
  company_status: string;
  /** Free-text note explaining a non-active `company_status`. Null for active companies. */
  status_note: string | null;

  verification_status: StartupVerificationStatus;
  source: string;

  created_at: string;
  updated_at: string;
}

/** Active or revoked claim row joined with claimant + grantor emails. */
export interface StartupOwnerClaimRow {
  claim_id: string;
  user_id: string;
  user_email: string;
  is_primary: boolean;
  claimed_at: string;
  revoked_at: string | null;
  granted_by_user_email: string | null;
}

/** Admin-user record (post-join with webapp-core users). */
export interface AdminUser {
  user_id: string;
  email: string;
  added_by_email: string | null;
  created_at: string;
}

// ====================================================================
// Resources — request / response types
// ====================================================================

export interface ListResourcesInput {
  q?: string;
  service_type?: ResourceServiceType[];
  target_stage?: ResourceTargetStage[];
  target_demographics?: ResourceTargetDemographic[];
  industry_focus?: ResourceIndustryFocus[];
  geographic_scope?: ResourceGeographicScope;
  regions_served?: ResourceRegionServed[];
  application_type?: ResourceApplicationType;
  funding_type?: ResourceFundingType[];
  is_free?: boolean;
  /** Admin-only. Pass `'deleted'` to include soft-deleted rows. */
  include?: 'deleted';
  limit?: number;
  offset?: number;
}

export interface ListResourcesOutput {
  resources: Resource[];
  total: number;
  limit: number;
  offset: number;
}

export interface GetResourceInput {
  /** Provide either id or slug, not both. */
  id?: string;
  slug?: string;
  /** Admin-only. Pass `'deleted'` to surface a soft-deleted row. */
  include?: 'deleted';
}

export interface GetResourceOutput {
  resource: Resource;
}

/**
 * Writable fields on a Resource. Used by both create and update.
 * `id` and `slug` are server-generated on create — pass them only when
 * deliberately overriding the generator.
 */
export interface ResourceWritable {
  id?: string;
  slug?: string;
  title?: string;
  short_description?: string;
  long_description?: string;

  primary_service?: ResourceServiceType;
  service_type?: ResourceServiceType[];

  target_stage?: ResourceTargetStage[];
  target_demographics?: ResourceTargetDemographic[];
  industry_focus?: ResourceIndustryFocus[];

  geographic_scope?: ResourceGeographicScope;
  regions_served?: ResourceRegionServed[];
  counties_served?: string[];
  cities_served?: string[];
  address?: string;
  lat?: number | null;
  lng?: number | null;

  link?: string;
  application_url?: string;
  application_type?: ResourceApplicationType | '';
  email?: string;
  phone?: string;

  is_free?: boolean | null;
  fee_summary?: string;
  deadlines?: string;
  eligibility_summary?: string;

  key_offerings?: ResourceKeyOffering[];
  funding_amount_range?: string;
  funding_type?: ResourceFundingType[];
  tags?: string[];

  goals_served?: ResourceGoalServed[];

  verification_status?: ResourceVerificationStatus;
  verification_notes?: string;
  source_added_by?: ResourceSourceAddedBy | null;

  notable_alumni?: NotableAlumni[] | null;
  alumni_source_url?: string;
  alumni_check_notes?: string;
  programs_attended?: ProgramAttended[] | null;

  description_original?: string;
  communities_original?: string;
  industries_original?: string;
  locations_original?: string;
  topics_original?: string;
}

/** create-resource requires title + primary_service + geographic_scope. */
export interface CreateResourceInput extends ResourceWritable {
  title: string;
  primary_service: ResourceServiceType;
  geographic_scope: ResourceGeographicScope;
}

export interface CreateResourceOutput {
  resource: Resource;
}

/** update-resource requires id; everything else is a partial patch. */
export interface UpdateResourceInput extends ResourceWritable {
  id: string;
}

export interface UpdateResourceOutput {
  resource: Resource;
}

export interface DeleteResourceInput {
  id: string;
}

export interface DeleteResourceOutput {
  deleted_resource_id: string;
  deleted_at: string;
}

// ====================================================================
// Startups — request / response types
// ====================================================================

export interface ListStartupsInput {
  q?: string;
  sector?: StartupSector[];
  stage?: StartupStage[];
  employees?: StartupEmployeesBucket[];
  is_hiring?: boolean;
  funding_min_usd?: number;
  funding_max_usd?: number;
  has_funding?: boolean;
  verification_status?: StartupVerificationStatus[];
  /**
   * Multi-value filter over `Startup.company_status`. When omitted the
   * routine defaults to active-only; pass an explicit list (including
   * `'active'` if you want it) to widen.
   */
  company_status?: StartupCompanyStatus[];
  /** Filter to startups with programs_attended entry having this resource_id. */
  program_id?: string;
  /**
   * Case-insensitive equality on the `city` column. The routine does NOT
   * consult an allowlist — the caller passes whatever value it wants
   * (typically a normalized slug-form name from the curated city list).
   * Garbage values present in the data won't match any legit query.
   */
  city?: string;
  /** Lower bound on `funding_last_round_year`. */
  min_funding_year?: number;
  /** Upper bound on `funding_last_round_year`. */
  max_funding_year?: number;
  /**
   * `true` keeps only startups whose `photo_gallery` has at least one
   * entry; `false` keeps only startups with a NULL or empty gallery.
   */
  has_photo?: boolean;
  /**
   * `true` keeps only startups with at least one active (non-revoked)
   * owner claim. Implemented server-side via EXISTS, so totals and
   * pagination remain correct.
   */
  claimed_only?: boolean;
  /** Result ordering. See `StartupListSort` for options. */
  sort?: StartupListSort;
  limit?: number;
  offset?: number;
}

export interface ListStartupsOutput {
  startups: Startup[];
  total: number;
  limit: number;
  offset: number;
}

export interface GetStartupInput {
  /** Provide either id or slug, not both. */
  id?: string;
  slug?: string;
}

export interface GetStartupOutput {
  startup: Startup;
  claim_count: number;
  /**
   * True when the calling user has an active claim on this startup.
   * Always false for unauthenticated callers.
   */
  is_claimed_by_me: boolean;
}

export interface CreateStartupInput {
  name: string;
  website: string;
  description?: string;
  linkedin_url?: string;
  address?: string;
  street?: string;
  city?: string;
  state?: string;
  lat?: number;
  lng?: number;
  lat_lng_precision?: StartupLatLngPrecision;
  sector?: StartupSector;
  stage?: StartupStage;
  employees?: StartupEmployeesBucket;
  founded_year?: number;
  is_hiring?: boolean;
  job_postings_url?: string;
  logo_url?: string;
  tags?: string[];
}

export type CreateStartupClaimStatus = 'primary' | 'domain_mismatch' | 'none';

export interface CreateStartupOutput {
  startup: Startup;
  claim_status: CreateStartupClaimStatus;
  /** Populated only when a primary claim was inserted. */
  claim_id: string | null;
}

/**
 * Writable fields on a Startup via update-startup. The whitelist
 * matches the routine; closed-enum fields are validated server-side.
 * Pass `null` to clear a nullable column (subject to NOT NULL
 * constraints — `name`, `id`, `slug`, `sector` cannot be cleared).
 */
export interface UpdateStartupInput {
  /** Required — identifies the startup to patch. */
  id: string;

  name?: string;
  description?: string | null;

  website?: string | null;
  linkedin_url?: string | null;

  address?: string | null;
  street?: string | null;
  city?: string | null;
  state?: string | null;
  lat?: number | null;
  lng?: number | null;
  lat_lng_precision?: StartupLatLngPrecision | null;

  stage?: StartupStage | null;
  employees?: StartupEmployeesBucket | null;
  sector?: StartupSector;

  founded_year?: number | null;
  is_hiring?: boolean | null;
  job_postings_url?: string | null;
  logo_url?: string | null;
  photo_gallery?: string[];
  tags?: string[];

  employees_count?: number | null;
  open_positions_count?: number | null;

  funding_total_usd?: number | null;
  funding_last_round_series?: StartupFundingLastRoundSeries | null;
  funding_last_round_year?: number | null;
}

export interface UpdateStartupOutput {
  startup: Startup;
}

export interface ClaimStartupInput {
  /** Provide either id or slug. */
  id?: string;
  slug?: string;
}

export type ClaimStatus = 'primary' | 'granted' | 'domain_mismatch' | 'pending';

export interface ClaimStartupOutput {
  claim_status: ClaimStatus;
  claim_id?: string;
  /** Present on `domain_mismatch`. */
  user_domain?: string;
  /** Present on `domain_mismatch`. */
  website_domain?: string;
  /** Present on `pending` (an active primary belongs to someone else). */
  primary_user_email_redacted?: string;
  /** Server-supplied error string for non-success statuses. */
  error?: string;
}

export interface ListMyStartupsItem {
  startup: Startup;
  is_primary: boolean;
  claimed_at: string;
}

export interface ListMyStartupsOutput {
  items: ListMyStartupsItem[];
}

export type StartupAssetType = 'logo' | 'photo';

export type StartupAssetContentType =
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp';

export interface UploadStartupAssetInput {
  startup_id: string;
  asset_type: StartupAssetType;
  content_type: StartupAssetContentType;
  /** Base64-encoded image bytes. Decoded payload <= 5 MB. */
  data: string;
  /** Audit only. The storage key is server-generated. */
  filename?: string;
}

export interface UploadStartupAssetOutput {
  asset_url: string;
  asset_type: StartupAssetType;
}

// ── Startup stats (homepage chyron + section pages) ─────────────────

/**
 * Scope filter for `api.startups.stats()`. All fields optional; an
 * empty / omitted scope returns global aggregates.
 *
 * - `sector` is closed-enum (validated server-side).
 * - `city` is exact case-insensitive match against the messy raw
 *   `city` column — pass the precise value you want.
 * - `program_id` is a `resource_id` whose presence in a startup's
 *   `programs_attended` jsonb selects that startup.
 */
export interface StartupStatsScope {
  sector?: StartupSector;
  city?: string;
  program_id?: string;
}

/** Per-cluster row in `StartupStatsOutput.perCluster`. */
export interface StartupClusterStat {
  companies: number;
  /** Whole US dollars (not cents). Frontend formats. */
  fundingRaisedUsd: number;
}

/**
 * Aggregate stats for the Startup Directory's "by the numbers"
 * sections, mini-map cluster badges, and section-page numbers strips.
 *
 * Implicit base filter: `company_status IN ('active','acquired')` for
 * every metric except `acquisitionsCount`, which targets `'acquired'`
 * specifically. `'shutdown'` rows are excluded everywhere.
 *
 * NOTE: response keys are camelCase — intentional divergence from the
 * snake_case used elsewhere in this lib. This is a computed payload,
 * not a row from the `startups` table; the spec calls for camelCase.
 */
export interface StartupStatsOutput {
  totalCompanies: number;
  /** SUM(funding_total_usd) over active+acquired in scope, whole US dollars. */
  fundingRaisedUsd: number;
  acquisitionsCount: number;
  /** Distinct lower(trim(city)) over active+acquired. Overcounts a bit due to source data quality. */
  citiesRepresented: number;
  /**
   * Per-cluster breakdown over the curated six-cluster allowlist:
   * `salt-lake-city`, `lehi`, `provo`, `park-city`, `ogden`, `st-george`.
   *
   * Present at global and sector-only scope. Omitted when `scope.city`
   * or `scope.program_id` is set (a per-cluster breakdown of one city
   * doesn't make sense). When present, all six keys are always there
   * — clusters with zero companies in the current scope are zero-filled.
   */
  perCluster?: Record<string, StartupClusterStat>;
}

// ====================================================================
// Startup claims — admin
// ====================================================================

export interface ListStartupClaimsInput {
  startup_id: string;
}

/** list-startup-claims returns a bare array, not a wrapped object. */
export type ListStartupClaimsOutput = StartupOwnerClaimRow[];

export interface RevokeStartupClaimInput {
  claim_id: string;
  reason?: string;
}

export interface RevokeStartupClaimOutput {
  revoked_claim_id: string;
  /** Null when the revoked claim was not primary or no successor exists. */
  new_primary_claim_id: string | null;
}

export interface PromoteClaimToPrimaryInput {
  claim_id: string;
  reason?: string;
}

export interface PromoteClaimToPrimaryOutput {
  startup_id: string;
  new_primary_claim_id: string;
  /** Null when no prior primary existed for the startup. */
  demoted_claim_id: string | null;
}

// ====================================================================
// Admins — admin
// ====================================================================

export interface ListAdminsOutput {
  admins: AdminUser[];
}

export interface AddAdminOutput {
  admin: {
    user_id: string;
    email: string;
    created_at: string;
  };
}

export interface DeactivateAdminOutput {
  deactivated_user_id: string;
}

// ====================================================================
// Auth — convenience surface
// ====================================================================

export interface AuthAccount {
  accountId: string;
  accountName: string;
  accountSlug: string;
  roleId: string;
  roleName: string;
}

export interface AuthMeUser {
  id: string;
  email: string;
  createdAt: string;
  isSystemAdmin: boolean;
  accounts: AuthAccount[];
}

export interface AuthMeResponse {
  user: AuthMeUser;
}

export interface SendMagicLinkInput {
  email: string;
  /** Optional URL to redirect to after verifying the magic link. */
  redirectTo?: string;
}

export interface SendMagicLinkOutput {
  /** Server returns an opaque success body; we type it as a record. */
  [key: string]: unknown;
}

// ====================================================================
// HackathonApiError
// ====================================================================

/**
 * Thrown on any non-2xx response. Carries everything a UI needs to
 * surface inline form errors:
 *
 *   - status:  HTTP status code (400, 401, 403, 404, 409, 500, ...)
 *   - code:    server-supplied error code (when present — currently
 *              the routines mostly use `message` strings, but
 *              `code` is reserved for future structured errors)
 *   - message: human-readable error string from the server's `error`
 *              field, or the response statusText as fallback
 *   - field:   name of the offending field for validation errors
 *              (e.g. `'primary_service'` on enum-validation failures)
 */
export class HackathonApiError extends Error {
  public readonly status: number;
  public readonly code: string | null;
  public readonly field: string | null;
  /** The full parsed response body (when JSON) for callers that need more. */
  public readonly body: Record<string, unknown> | null;

  constructor(
    status: number,
    message: string,
    opts: {
      code?: string | null;
      field?: string | null;
      body?: Record<string, unknown> | null;
    } = {}
  ) {
    super(message);
    this.name = 'HackathonApiError';
    this.status = status;
    this.code = opts.code ?? null;
    this.field = opts.field ?? null;
    this.body = opts.body ?? null;

    // Restore prototype chain when transpiled to ES5.
    Object.setPrototypeOf(this, HackathonApiError.prototype);
  }
}

// ====================================================================
// Internal: low-level fetch
//
// We DON'T route through WebappCore.fetch() unconditionally — that
// helper triggers a login modal on 401, which is the wrong UX for
// `auth.me()` (which uses 401 as a "not signed in" signal) and for
// founder-page calls that want to render a 401 inline. We accept the
// cookie via `credentials: 'same-origin'` and let callers handle 401
// explicitly through HackathonApiError.
//
// When WebappCore is loaded on the page, its session-staleness ping
// still runs independently because it intercepts fetch on its own
// instance; this lib's calls don't share that state.
// ====================================================================

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | string[] | undefined>;
}

async function request<T>(
  routinePath: string,
  opts: RequestOptions = {}
): Promise<T> {
  const method = opts.method ?? 'POST';

  // Build URL with optional query string.
  let url = routinePath;
  if (opts.query) {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(opts.query)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const v of value) qs.append(key, String(v));
      } else {
        qs.append(key, String(value));
      }
    }
    const queryString = qs.toString();
    if (queryString) url += '?' + queryString;
  }

  const headers: Record<string, string> = {};
  let bodyInit: BodyInit | undefined;
  if (opts.body !== undefined && method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    bodyInit = JSON.stringify(opts.body);
  }

  let resp: Response;
  try {
    resp = await fetch(url, {
      method,
      headers,
      body: bodyInit,
      credentials: 'same-origin',
    });
  } catch (e) {
    // Network failures land here.
    throw new HackathonApiError(0, (e as Error)?.message ?? 'Network error', {
      code: 'network_error',
    });
  }

  // Parse response — tolerate empty bodies and non-JSON text.
  const text = await resp.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!resp.ok) {
    const body =
      parsed && typeof parsed === 'object'
        ? (parsed as Record<string, unknown>)
        : null;
    const message =
      (body && typeof body.error === 'string' && body.error) ||
      (body && typeof body.message === 'string' && body.message) ||
      resp.statusText ||
      `HTTP ${resp.status}`;
    const code =
      body && typeof body.code === 'string' ? (body.code as string) : null;
    const field =
      body && typeof body.field === 'string' ? (body.field as string) : null;
    throw new HackathonApiError(resp.status, message, { code, field, body });
  }

  return parsed as T;
}

// ====================================================================
// resources namespace
// ====================================================================

const resources = {
  /** List resources with closed-enum filters and a free-text query. Public. */
  async list(input: ListResourcesInput = {}): Promise<ListResourcesOutput> {
    return request<ListResourcesOutput>('/hackathon/api/list-resources', {
      method: 'POST',
      body: input,
    });
  },

  /** Fetch a single resource by id or slug. Public. */
  async get(input: GetResourceInput): Promise<Resource> {
    const out = await request<GetResourceOutput>(
      '/hackathon/api/get-resource',
      { method: 'POST', body: input }
    );
    return out.resource;
  },

  /** Create a new resource. Admin-only. */
  async create(input: CreateResourceInput): Promise<Resource> {
    const out = await request<CreateResourceOutput>(
      '/hackathon/api/create-resource',
      { method: 'POST', body: input }
    );
    return out.resource;
  },

  /** Patch an existing resource by id. Admin-only. */
  async update(input: UpdateResourceInput): Promise<Resource> {
    const out = await request<UpdateResourceOutput>(
      '/hackathon/api/update-resource',
      { method: 'POST', body: input }
    );
    return out.resource;
  },

  /** Soft-delete a resource by id. Admin-only. */
  async delete(input: DeleteResourceInput): Promise<DeleteResourceOutput> {
    return request<DeleteResourceOutput>('/hackathon/api/delete-resource', {
      method: 'POST',
      body: input,
    });
  },
};

// ====================================================================
// startups namespace
// ====================================================================

const startups = {
  /** List startups with closed-enum filters and a free-text query. Public. */
  async list(input: ListStartupsInput = {}): Promise<ListStartupsOutput> {
    return request<ListStartupsOutput>('/hackathon/api/list-startups', {
      method: 'POST',
      body: input,
    });
  },

  /**
   * Fetch a single startup by id or slug. Public; auth optional. When
   * authenticated, the response includes `is_claimed_by_me`.
   */
  async get(input: GetStartupInput): Promise<GetStartupOutput> {
    return request<GetStartupOutput>('/hackathon/api/get-startup', {
      method: 'POST',
      body: input,
    });
  },

  /** Founder self-service startup creation. Auth required. */
  async create(input: CreateStartupInput): Promise<CreateStartupOutput> {
    return request<CreateStartupOutput>('/hackathon/api/create-startup', {
      method: 'POST',
      body: input,
    });
  },

  /** Owner-only edit. Auth + active claim on the startup required. */
  async update(input: UpdateStartupInput): Promise<Startup> {
    const out = await request<UpdateStartupOutput>(
      '/hackathon/api/update-startup',
      { method: 'POST', body: input }
    );
    return out.startup;
  },

  /**
   * Founder claims edit ownership of an existing startup via
   * email-domain match. Auth required. Idempotent when the caller
   * already has an active claim.
   */
  async claim(input: ClaimStartupInput): Promise<ClaimStartupOutput> {
    return request<ClaimStartupOutput>('/hackathon/api/claim-startup', {
      method: 'POST',
      body: input,
    });
  },

  /** Every startup the calling user has an active claim on. Auth required. */
  async listMine(): Promise<ListMyStartupsOutput> {
    return request<ListMyStartupsOutput>('/hackathon/api/list-my-startups', {
      method: 'POST',
      body: {},
    });
  },

  /**
   * Upload a logo or photo-gallery image for a startup. Auth + active
   * claim required. The image must be base64-encoded and <= 5 MB
   * decoded.
   */
  async uploadAsset(
    input: UploadStartupAssetInput
  ): Promise<UploadStartupAssetOutput> {
    return request<UploadStartupAssetOutput>(
      '/hackathon/api/upload-startup-asset',
      { method: 'POST', body: input }
    );
  },

  /**
   * Aggregate stats for the Directory's homepage chyron, mini-map
   * cluster badges, and section-page numbers strips. Public — no
   * auth required. Pass an optional `scope` to restrict every
   * aggregate to a sector, city, or program. Returns `perCluster`
   * at global and sector-only scope; omitted for city or program scope.
   */
  async stats(scope?: StartupStatsScope): Promise<StartupStatsOutput> {
    const body = scope && Object.keys(scope).length > 0 ? { scope } : {};
    return request<StartupStatsOutput>('/hackathon/api/list-startup-stats', {
      method: 'POST',
      body,
    });
  },
};

// ====================================================================
// startupClaims namespace — admin
// ====================================================================

const startupClaims = {
  /**
   * List every claim (active and revoked) for a startup, joined with
   * claimant + grantor emails. Admin-only.
   */
  async listFor(startup_id: string): Promise<ListStartupClaimsOutput> {
    return request<ListStartupClaimsOutput>(
      '/hackathon/api/list-startup-claims',
      { method: 'POST', body: { startup_id } }
    );
  },

  /**
   * Soft-revoke a claim. If the revoked claim was primary, the oldest
   * other active claim is promoted to primary in the same transaction.
   * Admin-only.
   */
  async revoke(
    claim_id: string,
    reason?: string
  ): Promise<RevokeStartupClaimOutput> {
    const body: RevokeStartupClaimInput = { claim_id };
    if (reason !== undefined) body.reason = reason;
    return request<RevokeStartupClaimOutput>(
      '/hackathon/api/revoke-startup-claim',
      { method: 'POST', body }
    );
  },

  /**
   * Transfer the primary role from the current primary (if any) to the
   * supplied claim. Admin-only.
   */
  async promoteToPrimary(
    claim_id: string,
    reason?: string
  ): Promise<PromoteClaimToPrimaryOutput> {
    const body: PromoteClaimToPrimaryInput = { claim_id };
    if (reason !== undefined) body.reason = reason;
    return request<PromoteClaimToPrimaryOutput>(
      '/hackathon/api/promote-claim-to-primary',
      { method: 'POST', body }
    );
  },
};

// ====================================================================
// admins namespace — admin
// ====================================================================

const admins = {
  /** List all currently active admins. Admin-only. */
  async list(): Promise<AdminUser[]> {
    const out = await request<ListAdminsOutput>(
      '/hackathon/api/list-admins',
      { method: 'POST', body: {} }
    );
    return out.admins;
  },

  /**
   * Promote an existing webapp-core user to admin (or reactivate a
   * previously-deactivated admin). The target user must have logged
   * in via magic link at least once. Admin-only.
   */
  async add(email: string): Promise<AddAdminOutput['admin']> {
    const out = await request<AddAdminOutput>('/hackathon/api/add-admin', {
      method: 'POST',
      body: { email },
    });
    return out.admin;
  },

  /**
   * Soft-deactivate an admin. Refuses to deactivate the last active
   * admin. Admin-only.
   */
  async deactivate(user_id: string): Promise<DeactivateAdminOutput> {
    return request<DeactivateAdminOutput>(
      '/hackathon/api/deactivate-admin',
      { method: 'POST', body: { user_id } }
    );
  },
};

// ====================================================================
// auth namespace — thin convenience wrappers
//
// We choose to expose a small auth surface here rather than asking
// every consumer to know about webapp-core. The implementation calls
// /webapp-core/auth/* endpoints directly; pages that already use
// WebappCore (login modal, account switching, role checks) should
// keep using it — the two surfaces compose.
//
// `verifyMagicLink` is intentionally NOT exposed: the magic-link URL
// is a GET endpoint that the user follows in their browser. JS callers
// don't normally call it directly. Use `getMagicLinkUrl()` to build
// the URL if you need to render it somewhere unusual.
// ====================================================================

const auth = {
  /**
   * Returns the current authenticated user, or null if no valid
   * session. Does NOT trigger a login modal — uses HTTP 401 as a
   * signal and converts it into a `null` return value.
   */
  async me(): Promise<AuthMeUser | null> {
    try {
      const out = await request<AuthMeResponse>('/webapp-core/auth/me', {
        method: 'GET',
      });
      return out.user;
    } catch (e) {
      if (e instanceof HackathonApiError && e.status === 401) {
        return null;
      }
      throw e;
    }
  },

  /**
   * Request a magic-link email be sent to the supplied address. The
   * link verifies and creates a session when followed in a browser.
   */
  async sendMagicLink(
    input: SendMagicLinkInput
  ): Promise<SendMagicLinkOutput> {
    return request<SendMagicLinkOutput>(
      '/webapp-core/auth/send-magic-link',
      { method: 'POST', body: input }
    );
  },

  /**
   * Build the magic-link verify URL. The verify endpoint is a GET
   * redirect — the user follows the link in their browser; JS doesn't
   * normally call it. Provided for cases where the consumer needs to
   * display or copy the URL.
   */
  getMagicLinkUrl(token: string, appName: string): string {
    const qs = new URLSearchParams({ token, appName });
    return '/webapp-core/auth/verify?' + qs.toString();
  },

  /** End the current session. Idempotent. */
  async logout(): Promise<void> {
    await request<unknown>('/webapp-core/auth/logout', { method: 'POST' });
  },
};

// ====================================================================
// Root api object
// ====================================================================

const api = {
  resources,
  startups,
  startupClaims,
  admins,
  auth,
};

export default api;

// Named exports — the namespaces themselves can also be imported.
export { resources, startups, startupClaims, admins, auth };
