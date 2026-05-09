# Hackathon Overview

The `/hackathon` project is the **Utah Startup State platform** built for the Governor's Office of Economic Development (GOEO) AI Builder Day hackathon. It is two products on one platform: a **Resources Navigator** that helps founders find the state programs relevant to them, and a **Startup Directory** that shows Utah's ecosystem to investors and lets founders claim and maintain their own profiles.

The brief, in one sentence: *Utah's startup resources are world-class; the discovery isn't — fix that.* See [`brief.md`](./hackathon-plan/context/brief.md) for the original GOEO framing, including the six founder personas the Navigator must serve and the required profile fields for the Directory.

## For Whom

- **Customer:** GOEO. They commission, operate, and curate the platform.
- **Founders:** the audience for the Resources Navigator. Personalized discovery is the goal — a pre-seed founder in SLC and a rural agricultural operator in Washington County should see meaningfully different things.
- **Investors:** the audience for the Startup Directory. The directory should be visually striking and filterable enough to project on a screen at international investor events.

## Architecture

| Swarm | Role |
|-------|------|
| [`/hackathon/api`](/hackathon/api) | Backend. Routines for resources, startups, claims, admins, asset uploads. Plus the `api` JS library — the typed client every frontend uses. |
| [`/hackathon/ui-shared`](/hackathon/ui-shared) | Design system. The `theme` JS lib (tokens + global CSS) and the shared web components every variant uses (`hackathon-page-shell`, `hackathon-site-header`, `hackathon-site-footer`, `hackathon-magic-link-form`, state components, the funding panel, the startup form). |
| [`/hackathon/variants`](/hackathon/variants) | Isolated design variants of the Navigator and Directory. Each variant is its own child swarm with its own page and private components. See [Variant Pattern](/hackathon/variants/variant-pattern). |
| [`/hackathon/admin`](/hackathon/admin) | GOEO operations surface — admin-only authoring of resources, claim management, admin user management. |
| `/hackathon/hackathon-plan` | Planning and context for the build itself. Brief, schemas, screenshots, style guide, data caveats. |

Underneath, the platform runs on standard webapp-core plumbing: **Postgres** for persistence (resources, startups, claims, admins) and **S3** for assets (logos, photo galleries), reached through `/alera/webapp-core/execute-query` and `/alera/webapp-core/object-storage`. Authentication is **magic-link** — `/alera/webapp-core/send-magic-link` and `verify-magic-link`, with admin-gated endpoints protected by the `/hackathon/api/admin-required` middleware.

## What's Where

```
/hackathon
├── /api                  Routines + JS API client
├── /ui-shared            Theme + shared web components
├── /variants             Design variants (one child swarm per variant)
│   └── {slug}            See variant-pattern concept
├── /admin                GOEO admin surface
└── /hackathon-plan       Brief, schemas, style guide, data caveats
```

Data models — `resource`, `startup`, `startup-owner-claim`, `admin-user` — live at `/hackathon/data-models/*` and are the source of truth for both DB schema and API shapes.

## Adding a New Variant

Don't write a variant by hand. Use the **variant generator agent** (under `/hackathon/variants`), which stamps out a conforming directory from the template, and read the [Variant Pattern](/hackathon/variants/variant-pattern) concept first to understand the rules every variant must follow (kind, manifest, allowed dependencies, required `<hackathon-page-shell>` root).

## Known Data Caveats

The starter datasets imported from GOEO's spreadsheets have known gaps and inconsistencies that affect what the Navigator and Directory can promise. Read these before authoring UI that relies on field completeness:

- [`data-issues.md`](./hackathon-plan/context/data-issues.md) — enumerated data quality issues in the resource and startup imports.
- [`style-guide.md`](./hackathon-plan/context/style-guide.md) — visual and editorial conventions for the platform.

Both files are preserved at their original `hackathon-plan/context/` paths so the team can update them as the import is iterated.
