-- Hackathon — Initial application schema for the Utah Resources Navigator
-- and Startup Directory.
--
-- Runs against the `hackathon` database AFTER webapp-core's
-- 001_webapp_core_schema.sql, so webapp-core's `users` table (UUID id) is
-- available for FKs.
--
-- This app is single-account / multi-user: there is ONE shared dataset of
-- Utah resources and startups. There are no `accounts` and these tables are
-- NOT account-scoped. Per-row ownership is tracked through
-- `startup_owner_claims` (founders) and `admin_users` (GOEO admins).

-- ============================================================
-- ENUM TYPES
-- ============================================================
-- `CREATE TYPE` does not support IF NOT EXISTS, so wrap each in a DO block
-- that checks pg_type. This makes the migration safely re-runnable.

DO $$ BEGIN
    CREATE TYPE resource_service_type AS ENUM (
        'funding-grant',
        'funding-loan',
        'funding-equity',
        'funding-prize',
        'tax-incentive',
        'mentorship',
        'accelerator',
        'incubator',
        'coworking',
        'makerspace',
        'training',
        'education',
        'talent',
        'legal',
        'marketing-sales',
        'export-trade',
        'chamber',
        'trade-association',
        'ecosystem-org',
        'gov-agency',
        'econ-dev',
        'event',
        'data-research',
        'real-estate',
        'networking'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE resource_target_stage AS ENUM (
        'idea',
        'pre-seed',
        'seed',
        'early',
        'growth',
        'late',
        'any'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE resource_target_demographic AS ENUM (
        'women',
        'veteran',
        'minority',
        'latino',
        'black',
        'native',
        'aapi',
        'pacific-islander',
        'korean',
        'chinese',
        'lgbtq',
        'muslim',
        'new-american',
        'student',
        'youth',
        'rural',
        'any'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE resource_industry_focus AS ENUM (
        'any',
        'aerospace-defense',
        'agriculture',
        'arts-entertainment',
        'bio',
        'construction',
        'consumer',
        'cpg',
        'cybersecurity',
        'education',
        'energy',
        'film',
        'financial-services',
        'fintech',
        'healthcare-life-sciences',
        'hospitality-food',
        'manufacturing',
        'medtech',
        'other',
        'outdoor-rec',
        'retail-ecommerce',
        'service-trades',
        'software-it',
        'tourism'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE resource_geographic_scope AS ENUM (
        'national',
        'statewide',
        'multi-county',
        'county',
        'city',
        'region'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE resource_application_type AS ENUM (
        'application',
        'membership',
        'inquiry',
        'walk-in',
        'event-registration',
        'self-serve'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE resource_funding_type AS ENUM (
        'grant',
        'loan',
        'microloan',
        'equity',
        'convertible',
        'safe',
        'prize',
        'tax-credit'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE resource_verification_status AS ENUM (
        'verified',
        'inferred'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE resource_source_added_by AS ENUM (
        'original',
        'net-new'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE resource_goals_served AS ENUM (
        'validate-idea',
        'learn-business-basics',
        'find-customers',
        'find-space',
        'get-grant',
        'get-investment',
        'get-loan',
        'get-sbir-research-funding',
        'hire-and-train',
        'legal-and-ip',
        'scale-operations',
        'win-government-contracts',
        'export-international'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE startup_stage AS ENUM (
        'bootstrapped',
        'pre-seed',
        'seed',
        'series-a',
        'series-b',
        'series-c',
        'series-d-plus'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE startup_employees AS ENUM (
        '2-10',
        '11-50',
        '51-200',
        '201-500',
        '501-1000',
        '1000-5000'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE startup_sector AS ENUM (
        'b2b-software',
        'bio-medtech',
        'consumer',
        'energy',
        'fintech',
        'marketplaces',
        'security'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE startup_lat_lng_precision AS ENUM (
        'city-jittered',
        'state-fallback'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE startup_verification_status AS ENUM (
        'imported',
        'scraped',
        'verified'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE startup_funding_last_round_series AS ENUM (
        'Bootstrapped',
        'Pre-seed',
        'Seed',
        'Series A',
        'Series B',
        'Series C',
        'Series D',
        'Series E+',
        'Acquired'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- resources
-- ============================================================
-- Global, NOT account-scoped. PK is text — IDs come from the source data
-- as opaque strings (e.g. "2543", "NN_001") and must be preserved verbatim.
CREATE TABLE IF NOT EXISTS resources (
    id                      text PRIMARY KEY,
    slug                    varchar(255) NOT NULL UNIQUE,
    title                   text NOT NULL,
    short_description       text,
    long_description        text,

    -- Service classification
    primary_service         resource_service_type NOT NULL,
    service_type            text[] NOT NULL DEFAULT '{}',

    -- Audience
    target_stage            text[] NOT NULL DEFAULT '{}',
    target_demographics     text[] NOT NULL DEFAULT '{}',
    industry_focus          text[] NOT NULL DEFAULT '{}',

    -- Goals (founder-facing primary filter facet)
    goals_served            text[] NOT NULL DEFAULT '{}',

    -- Geography
    geographic_scope        resource_geographic_scope NOT NULL,
    regions_served          text[] NOT NULL DEFAULT '{}',
    counties_served         text[] NOT NULL DEFAULT '{}',
    cities_served           text[] NOT NULL DEFAULT '{}',
    address                 text,
    lat                     double precision,
    lng                     double precision,

    -- Contact & application
    link                    text,
    application_url         text,
    application_type        resource_application_type,
    email                   varchar(320),
    phone                   varchar(64),

    -- Cost & eligibility
    is_free                 boolean,
    fee_summary             text,
    deadlines               text,
    eligibility_summary     text,

    -- Offerings (jsonb — items are {text, when?})
    --   text  : string, required
    --   when  : open object — keys are facet shorthands (`stage`, `industry`,
    --           `demographics`, `goals`); values are arrays of allowed values
    --           from those facets' vocabularies. null/absent means "always".
    --           Multiple keys combine with AND; values within a key combine
    --           with OR.
    key_offerings           jsonb NOT NULL DEFAULT '[]'::jsonb,
    funding_amount_range    text,
    funding_type            text[] NOT NULL DEFAULT '{}',
    tags                    text[] NOT NULL DEFAULT '{}',

    -- Provenance & verification
    verification_status     resource_verification_status NOT NULL DEFAULT 'inferred',
    verification_notes      text,
    source_added_by         resource_source_added_by,

    -- Alumni tracking (jsonb; NULL when not applicable)
    notable_alumni          jsonb,
    alumni_source_url       text,
    alumni_check_notes      text,

    -- Future use (jsonb; NULL until populated)
    programs_attended       jsonb,

    -- Raw audit fields (preserved from source spreadsheet)
    description_original    text,
    communities_original    text,
    industries_original     text,
    locations_original      text,
    topics_original         text,

    -- Soft delete
    deleted_at              timestamptz,

    -- Housekeeping
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now()
);

-- Soft-delete filter (most queries are WHERE deleted_at IS NULL)
CREATE INDEX IF NOT EXISTS resources_deleted_at_idx
    ON resources(deleted_at);

-- GIN indexes for array containment filters (multi-select UI chips)
CREATE INDEX IF NOT EXISTS resources_service_type_gin_idx
    ON resources USING GIN (service_type);
CREATE INDEX IF NOT EXISTS resources_target_stage_gin_idx
    ON resources USING GIN (target_stage);
CREATE INDEX IF NOT EXISTS resources_target_demographics_gin_idx
    ON resources USING GIN (target_demographics);
CREATE INDEX IF NOT EXISTS resources_industry_focus_gin_idx
    ON resources USING GIN (industry_focus);
CREATE INDEX IF NOT EXISTS resources_goals_served_gin_idx
    ON resources USING GIN (goals_served);
CREATE INDEX IF NOT EXISTS resources_regions_served_gin_idx
    ON resources USING GIN (regions_served);
CREATE INDEX IF NOT EXISTS resources_tags_gin_idx
    ON resources USING GIN (tags);

-- jsonb GIN for `when` predicate queries on offerings
CREATE INDEX IF NOT EXISTS resources_key_offerings_gin_idx
    ON resources USING GIN (key_offerings);

-- btree single-value filters
CREATE INDEX IF NOT EXISTS resources_geographic_scope_idx
    ON resources(geographic_scope);
CREATE INDEX IF NOT EXISTS resources_verification_status_idx
    ON resources(verification_status);
CREATE INDEX IF NOT EXISTS resources_primary_service_idx
    ON resources(primary_service);

-- ============================================================
-- startups
-- ============================================================
-- Global, NOT account-scoped. PK is text — IDs are slug-form strings
-- like "alcomy", "altitude-ai" derived from company names.
CREATE TABLE IF NOT EXISTS startups (
    id                              text PRIMARY KEY,
    slug                            varchar(255) NOT NULL UNIQUE,
    name                            text NOT NULL,

    -- Description
    description                     text,

    -- Web links
    website                         text,
    linkedin_url                    text,

    -- Address
    address                         text,
    street                          text,
    city                            text,
    state                           text,
    lat                             double precision,
    lng                             double precision,
    lat_lng_precision               startup_lat_lng_precision,

    -- Classification
    stage                           startup_stage,
    employees                       startup_employees,
    sector                          startup_sector NOT NULL,

    -- Brief / placeholder profile fields
    founded_year                    integer,
    is_hiring                       boolean,
    job_postings_url                text,
    logo_url                        text,
    photo_gallery                   text[] NOT NULL DEFAULT '{}',
    tags                            text[] NOT NULL DEFAULT '{}',

    -- Programs / cross-links to resources (denormalized jsonb, not FK)
    programs_attended               jsonb NOT NULL DEFAULT '[]'::jsonb,

    -- Enrichment-pipeline scalars
    employees_count                 integer,
    open_positions_count            integer,

    -- Funding panel
    funding_total_usd               bigint,
    funding_last_round_series       startup_funding_last_round_series,
    funding_last_round_year         integer,

    -- Lifecycle
    company_status                  text NOT NULL DEFAULT 'active',
    status_note                     text,

    -- Provenance / verification
    verification_status             startup_verification_status NOT NULL DEFAULT 'imported',
    source                          text NOT NULL DEFAULT 'state-provided',

    -- Timestamps
    created_at                      timestamptz NOT NULL DEFAULT now(),
    updated_at                      timestamptz NOT NULL DEFAULT now(),

    -- Sanity bounds matching the model.yaml constraints
    CONSTRAINT startups_founded_year_range_chk
        CHECK (founded_year IS NULL OR (founded_year BETWEEN 1900 AND 2030)),
    CONSTRAINT startups_employees_count_positive_chk
        CHECK (employees_count IS NULL OR employees_count >= 1),
    CONSTRAINT startups_open_positions_count_nonneg_chk
        CHECK (open_positions_count IS NULL OR open_positions_count >= 0),
    CONSTRAINT startups_funding_total_nonneg_chk
        CHECK (funding_total_usd IS NULL OR funding_total_usd >= 0),
    CONSTRAINT startups_funding_last_round_year_range_chk
        CHECK (funding_last_round_year IS NULL OR (funding_last_round_year BETWEEN 1900 AND 2030))
);

-- Filter UI indexes
CREATE INDEX IF NOT EXISTS startups_sector_idx        ON startups(sector);
CREATE INDEX IF NOT EXISTS startups_stage_idx         ON startups(stage);
CREATE INDEX IF NOT EXISTS startups_employees_idx     ON startups(employees);
CREATE INDEX IF NOT EXISTS startups_is_hiring_idx     ON startups(is_hiring);
CREATE INDEX IF NOT EXISTS startups_company_status_idx ON startups(company_status);

-- "Show all startups that went through {program}" queries
CREATE INDEX IF NOT EXISTS startups_programs_attended_gin_idx
    ON startups USING GIN (programs_attended);

-- Tag search
CREATE INDEX IF NOT EXISTS startups_tags_gin_idx
    ON startups USING GIN (tags);

-- ============================================================
-- startup_owner_claims
-- ============================================================
-- Per-row ownership tracking for startups. A user with an email domain
-- matching a startup's website domain becomes its primary owner; the
-- primary may grant rights to other users.
CREATE TABLE IF NOT EXISTS startup_owner_claims (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    startup_id          text NOT NULL REFERENCES startups(id) ON DELETE CASCADE,
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email               varchar(320) NOT NULL,
    email_domain        varchar(255) NOT NULL,
    website_domain      varchar(255) NOT NULL,
    claimed_at          timestamptz NOT NULL DEFAULT now(),
    is_primary          boolean NOT NULL DEFAULT false,
    granted_by_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
    revoked_at          timestamptz
);

-- Common access pattern: "all claims for this startup"
CREATE INDEX IF NOT EXISTS startup_owner_claims_startup_id_idx
    ON startup_owner_claims(startup_id);

-- Common access pattern: "all claims held by this user"
CREATE INDEX IF NOT EXISTS startup_owner_claims_user_id_idx
    ON startup_owner_claims(user_id);

-- Partial unique: at most one ACTIVE claim per (startup, user).
-- Revoked claims are excluded so users can be re-granted access.
CREATE UNIQUE INDEX IF NOT EXISTS uq_startup_owner_claims_active
    ON startup_owner_claims (startup_id, user_id)
    WHERE revoked_at IS NULL;

-- Partial unique: at most one ACTIVE primary owner per startup.
CREATE UNIQUE INDEX IF NOT EXISTS uq_startup_owner_claims_primary
    ON startup_owner_claims (startup_id)
    WHERE is_primary = true AND revoked_at IS NULL;

-- ============================================================
-- admin_users
-- ============================================================
-- GOEO admins authorized to manage resources, startups, and other admins.
-- One row per webapp-core user that holds admin authorization.
CREATE TABLE IF NOT EXISTS admin_users (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    email               varchar(320) NOT NULL,
    is_active           boolean NOT NULL DEFAULT true,
    added_by_user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at          timestamptz NOT NULL DEFAULT now(),
    deactivated_at      timestamptz
);

-- Case-insensitive unique email among ACTIVE admins. Allows the same
-- email to exist in deactivated rows (e.g. re-invite under a new user_id).
CREATE UNIQUE INDEX IF NOT EXISTS admin_users_lower_email_active_key
    ON admin_users (lower(email))
    WHERE is_active = true;
