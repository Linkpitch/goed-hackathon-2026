# api — Hackathon API Client

> Typed wrappers around every routine in `/hackathon/api`. The single
> import surface for all hackathon frontends — founder pages, admin
> pages, and design-variant frontends.

Pages and components in the hackathon project should call the backend
**only** through this lib. They never touch routines directly.

## Prerequisites

This lib uses cookie-based session auth and does not require any
runtime dependency on `webapp-core.js`. If your page also wants the
login modal / account context UI, load `webapp-core.js` first and
initialize it normally:

```html
<!-- Optional but recommended for pages that surface auth UI -->
<meta name="webapp-core-app" content="hackathon">
<script type="module" src="/webapp-core/js-libs/webapp-core.js"></script>
<script type="module" src="/hackathon/api/js-libs/api.js"></script>
```

The api lib's calls work with or without `WebappCore` on the page —
the cookie handles auth either way. webapp-core just provides the
nicer UI surface for sign-in / sign-out.

## Import

The lib is published at `/hackathon/api/js-libs/api.js` and registered
in the import map under the bare specifier `hackathon--api--api`:

```typescript
import api, { HackathonApiError } from 'hackathon--api--api';
```

Or by URL (when import maps aren't in play, e.g. swarm-bundle pages):

```typescript
import api, { HackathonApiError } from '/hackathon/api/js-libs/api.js';
```

## Quick start

```typescript
import api, { HackathonApiError } from 'hackathon--api--api';

// Public read — no auth needed
const { resources, total } = await api.resources.list({
  service_type: ['accelerator', 'incubator'],
  target_stage: ['seed', 'early'],
  limit: 20,
});

// Founder self-service — requires session
try {
  const { startup, claim_status } = await api.startups.create({
    name: 'Limit Break',
    website: 'https://www.limitbreak.com',
    sector: 'b2b-software',
  });
  if (claim_status === 'primary') {
    showToast(`You're now the primary owner of ${startup.name}.`);
  }
} catch (e) {
  if (e instanceof HackathonApiError && e.field) {
    showFieldError(e.field, e.message);
  } else {
    throw e;
  }
}
```

## Error handling

Every non-2xx response throws a `HackathonApiError` with:

| Property | Type                   | Notes                                         |
| -------- | ---------------------- | --------------------------------------------- |
| status   | `number`               | HTTP status (0 for network failure)           |
| message  | `string`               | The server's `error` field, or statusText     |
| code     | `string \| null`       | Server-supplied error code (when present)     |
| field    | `string \| null`       | Offending field name on validation errors     |
| body     | `Record<string,...>`   | Full parsed response body, if JSON            |

Validation errors from the backend (enum failures from `create-resource`,
`update-resource`, `update-startup`, etc.) populate `field` so the UI
can surface inline errors:

```typescript
try {
  await api.resources.create(input);
} catch (e) {
  if (e instanceof HackathonApiError) {
    if (e.status === 400 && e.field) {
      // Inline form error: e.message describes the bad value
      formErrors[e.field] = e.message;
    } else if (e.status === 401) {
      // Not signed in — show login UI
    } else if (e.status === 403) {
      // Signed in but not authorized
    } else {
      throw e;
    }
  } else {
    throw e;
  }
}
```

## API reference

### `api.resources`

| Method                             | Auth        | Description                                 |
| ---------------------------------- | ----------- | ------------------------------------------- |
| `list(input?)`                     | public      | Filterable, paginated resource list         |
| `get({ id }) / get({ slug })`      | public      | Fetch a single resource (returns the row)   |
| `create(input)`                    | admin       | Author a new resource                       |
| `update({ id, ...patch })`         | admin       | Patch an existing resource                  |
| `delete({ id })`                   | admin       | Soft-delete a resource                      |

`list()` accepts every closed-enum filter from the routine plus a
free-text `q`. All filter values are typed against the data-model
enums:

```typescript
await api.resources.list({
  q: 'women-led',
  service_type: ['mentorship'],            // ResourceServiceType[]
  target_demographics: ['women'],          // ResourceTargetDemographic[]
  geographic_scope: 'statewide',           // ResourceGeographicScope
  is_free: true,
  limit: 50,
});
```

### `api.startups`

| Method                                  | Auth          | Description                                              |
| --------------------------------------- | ------------- | -------------------------------------------------------- |
| `list(input?)`                          | public        | Filterable, paginated startup directory                  |
| `get({ id }) / get({ slug })`           | public (opt.) | Single startup + claim count + my-claim flag             |
| `create(input)`                         | founder       | Self-service startup creation; auto-primary on domain match |
| `update({ id, ...patch })`              | owner         | Owner-only edit; bumps verification_status               |
| `claim({ id }) / claim({ slug })`       | founder       | Email-domain claim of an existing startup                |
| `listMine()`                            | founder       | Every startup with an active claim by the caller         |
| `uploadAsset(input)`                    | owner         | Logo or photo upload (base64, ≤5 MB)                    |

`startups.create()` returns a `claim_status` of `'primary'`,
`'domain_mismatch'`, or `'none'`. `startups.claim()` returns the same
plus `'granted'` and `'pending'`.

`startups.list()` accepts a `company_status?: StartupCompanyStatus[]`
filter (`'active' | 'acquired' | 'shutdown'`). Omit the field to get
the routine's active-only default; pass an explicit list (including
`'active'` if you want it) to widen.

### `api.startupClaims` (admin)

| Method                                       | Description                                            |
| -------------------------------------------- | ------------------------------------------------------ |
| `listFor(startup_id)`                        | All claims (active + revoked) for a startup            |
| `revoke(claim_id, reason?)`                  | Soft-revoke a claim; auto-promotes successor primary   |
| `promoteToPrimary(claim_id, reason?)`        | Transfer primary role to the supplied claim            |

### `api.admins` (admin)

| Method                          | Description                                           |
| ------------------------------- | ----------------------------------------------------- |
| `list()`                        | All currently active admins                           |
| `add(email)`                    | Promote an existing webapp-core user to admin         |
| `deactivate(user_id)`           | Soft-deactivate an admin (refuses last-admin removal) |

The target user of `add()` must have logged in via magic link at least
once — there is no placeholder-user flow.

### `api.auth`

Convenience wrappers around webapp-core auth endpoints. Pages that use
`webapp-core.js` for the login modal / account UI can keep using it
side-by-side; this surface is for callers that want raw access without
the UI.

| Method                              | Description                                                 |
| ----------------------------------- | ----------------------------------------------------------- |
| `me()`                              | Current user, or `null` if not signed in (no modal trigger) |
| `sendMagicLink({ email })`          | Send a magic-link email                                     |
| `getMagicLinkUrl(token, appName)`   | Build the verify URL (rendering only — the link is a GET)   |
| `logout()`                          | End the current session                                     |

`verifyMagicLink` is intentionally not exposed: the verify endpoint is
a GET redirect, followed by the browser when the user clicks the link
in the email. Use `getMagicLinkUrl()` if you need to display the URL.

## Closed-enum unions

All filter and writable enum fields are typed against TypeScript
string-literal unions sourced from the data models. The types are
re-exported from the lib so consumers get autocomplete and a compile
error when an enum value is wrong:

**Resource enums** (from `/hackathon/resource`)

- `ResourceServiceType` — 25 values (`funding-grant`, `accelerator`, `mentorship`, ...)
- `ResourceTargetStage` — 7 values (`idea`, `pre-seed`, `seed`, `early`, `growth`, `late`, `any`)
- `ResourceTargetDemographic` — 17 values (`women`, `veteran`, `lgbtq`, ...)
- `ResourceIndustryFocus` — 24 values (includes `retail-ecommerce`, `service-trades`)
- `ResourceGeographicScope` — 6 values
- `ResourceRegionServed` — 10 values
- `ResourceApplicationType` — 6 values
- `ResourceFundingType` — 8 values
- `ResourceVerificationStatus` — 2 values (`verified`, `inferred`)
- `ResourceSourceAddedBy` — 2 values
- `ResourceGoalServed` — 13 values (founder-journey vocabulary; required on every resource)

**Startup enums** (from `/hackathon/startup`)

- `StartupStage` — 7 values (lowercased-hyphenated: `bootstrapped`, `pre-seed`, `seed`, `series-a` ... `series-d-plus`)
- `StartupEmployeesBucket` — 6 values
- `StartupSector` — 7 values
- `StartupLatLngPrecision` — 2 values
- `StartupVerificationStatus` — 3 values
- `StartupCompanyStatus` — 3 values (`active`, `acquired`, `shutdown`). Filter-input only — the `Startup` row keeps `company_status: string` because the wire vocabulary is open.
- `StartupFundingLastRoundSeries` — 9 values, **mixed-case display strings** (`Bootstrapped`, `Pre-seed`, `Seed`, `Series A` ... `Series E+`, `Acquired`). Distinct vocabulary from `StartupStage`.

```typescript
import type {
  ResourceServiceType,
  StartupSector,
} from 'hackathon--api--api';

const filterButtons: ResourceServiceType[] = [
  'accelerator',
  'incubator',
  'mentorship',
];
```

## Types

Every named type is exported. Common imports:

```typescript
import type {
  // Records
  Resource,
  Startup,
  StartupOwnerClaimRow,
  AdminUser,
  AuthMeUser,

  // Inputs
  ListResourcesInput,
  CreateResourceInput,
  UpdateResourceInput,
  ListStartupsInput,
  CreateStartupInput,
  UpdateStartupInput,
  ClaimStartupInput,
  UploadStartupAssetInput,

  // Outputs
  ListResourcesOutput,
  ListStartupsOutput,
  GetStartupOutput,
  CreateStartupOutput,
  ClaimStartupOutput,
  ListMyStartupsOutput,
  ListStartupClaimsOutput,
  RevokeStartupClaimOutput,
  PromoteClaimToPrimaryOutput,

  // Closed enums
  ResourceServiceType,
  ResourceTargetStage,
  ResourceTargetDemographic,
  ResourceIndustryFocus,
  ResourceGeographicScope,
  ResourceRegionServed,
  ResourceApplicationType,
  ResourceFundingType,
  ResourceVerificationStatus,
  ResourceSourceAddedBy,
  ResourceGoalServed,
  ResourceKeyOffering,
  StartupStage,
  StartupEmployeesBucket,
  StartupSector,
  StartupLatLngPrecision,
  StartupVerificationStatus,
  StartupCompanyStatus,
  StartupFundingLastRoundSeries,
} from 'hackathon--api--api';
```

## Building

This lib is built with `build_js_artifact`:

```
build_js_artifact(name: "api", swarm: "/hackathon/api")
```

The build externalizes `/webapp-core/js-libs/webapp-core.js` (declared
in `lib.yaml`) so the bundle stays small and the runtime import map
resolves it at load time.

## Wrapped routines

Every method here wraps a single routine in `/hackathon/api`:

| Namespace.method                         | Routine                                       |
| ---------------------------------------- | --------------------------------------------- |
| `resources.list`                         | `list-resources`                              |
| `resources.get`                          | `get-resource`                                |
| `resources.create`                       | `create-resource`                             |
| `resources.update`                       | `update-resource`                             |
| `resources.delete`                       | `delete-resource`                             |
| `startups.list`                          | `list-startups`                               |
| `startups.get`                           | `get-startup`                                 |
| `startups.create`                        | `create-startup`                              |
| `startups.update`                        | `update-startup`                              |
| `startups.claim`                         | `claim-startup`                               |
| `startups.listMine`                      | `list-my-startups`                            |
| `startups.uploadAsset`                   | `upload-startup-asset`                        |
| `startupClaims.listFor`                  | `list-startup-claims`                         |
| `startupClaims.revoke`                   | `revoke-startup-claim`                        |
| `startupClaims.promoteToPrimary`         | `promote-claim-to-primary`                    |
| `admins.list`                            | `list-admins`                                 |
| `admins.add`                             | `add-admin`                                   |
| `admins.deactivate`                      | `deactivate-admin`                            |
| `auth.me`                                | `/webapp-core/auth/me`                        |
| `auth.sendMagicLink`                     | `/webapp-core/auth/send-magic-link`           |
| `auth.logout`                            | `/webapp-core/auth/logout`                    |
