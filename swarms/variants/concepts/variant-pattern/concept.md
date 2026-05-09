# Variant Pattern

A **variant** is one isolated design exploration of either the Resources Navigator or the Startup Directory. Every variant is a child swarm of `/hackathon/variants` and follows the same shape so that variants can be built, swapped, and compared in parallel without entangling each other.

This concept is the contract. If a variant breaks any rule below, it isn't a conforming variant.

## Location & Layout

- **URI:** `/hackathon/variants/{slug}`
- **On disk:** `projects/hackathon/swarms/variants/{slug}/`
- **Required tree:**

```
swarms/variants/{slug}/
├── variant.yaml          # the variant manifest (see below)
├── swarm.yaml            # standard swarm declaration
├── www/
│   └── index.html        # the one and only page, served at /hackathon/variants/{slug}
└── web-components/       # optional, variant-private components
```

The web page at `www/index.html` is the variant's single entry point. It is served at the variant's URI. There is no second page.

## variant.yaml

Each variant declares itself with a `variant.yaml` containing exactly four fields:

```yaml
kind: directory          # or: resources
name: Bubbles Directory
description: A bubble-chart visualization of Utah's startup ecosystem.
owner_email: jane@example.com
```

| Field | Allowed values | Meaning |
|-------|----------------|---------|
| `kind` | `directory` or `resources` | Which of the two products this variant explores. |
| `name` | string | Human-readable label. |
| `description` | string | One-paragraph pitch. |
| `owner_email` | string | Contact for whoever owns this variant. |

No other fields. If you need to express something else, it belongs in `swarm.yaml` or in the variant's own code.

## Dependency Rules

A variant **may depend on**:

- `/hackathon/ui-shared` — shared theme tokens and reusable web components
- `/hackathon/api` — the backend JS API client and routines
- npm libraries — declared per the standard web-component conventions (`dependencies.libs`, `dependencies.external`, etc.)

A variant **may not depend on**:

- Any other `/hackathon/variants/*` swarm. Variants are siblings, never cousins. If two variants need the same component, hoist it into `/hackathon/ui-shared`.
- Anything outside `/hackathon` other than core platform primitives (`/alera/shared-js`, etc., reached transitively through `ui-shared`).

This isolation is the whole point of the harness. Cross-variant dependencies make swap-out and side-by-side comparison impossible.

## Required Frontend Shape

Every variant's `index.html`:

1. **Imports the shared theme** via `/hackathon/ui-shared/theme` so all variants render against the same design tokens.
2. **Uses `<hackathon-page-shell>` as its root element.** The page shell owns the global header/footer, the auth state, and the responsive layout frame. Variants render their unique content inside the shell, not around it.

Variants are free to invent any web components they need under their own `web-components/` subdirectory. Those components are private to the variant — other variants cannot import them.

## Why This Pattern

Variants exist so multiple shapes of the same product (quiz vs. chatbot vs. smart filter for Resources; bubbles vs. map vs. list for Directory) can be prototyped, judged, and demoed independently. The rules above guarantee:

- **Spawnability** — a generator agent can stamp out a new variant directory from a template without touching any other variant.
- **Disposability** — deleting a variant directory is a clean operation; no other variant breaks.
- **Comparability** — every variant renders against the same shell, theme, and API client, so visual differences are real differences in the variant, not in its plumbing.

See [Hackathon Overview](/hackathon/hackathon-overview) for how variants fit into the broader project, and the [Swarm concept](/alera/swarms/swarm) for how child swarms compose in general.
