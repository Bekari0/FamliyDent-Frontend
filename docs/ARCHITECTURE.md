# FamilyDent architecture

The repository is a private npm monorepo with a single lockfile. The root
package owns the React/Vite website and the repository-wide development and
test commands. The Express/Mongoose API lives in `backend/`. Both applications
consume the private `@familydent/contracts` workspace.

```mermaid
flowchart LR
    Web["Website and Vite prerender"] --> Contracts["@familydent/contracts"]
    API["Express API and worker"] --> Contracts
    Contracts --> Zod["Zod Mini"]
    Browser["Browser"] -->|HTTP /api| API
    API --> DB["Website MongoDB replica set"]
    API --> Bot["Bot HTTP integration"]
    Browser --> Media["R2/CDN or exact same-origin fallback"]
```

## Source and build boundaries

| Area | Responsibility | Build output |
| --- | --- | --- |
| `src/`, `public/` | Pages, feature components, shared UI and centralized API client | `dist/` |
| `scripts/`, `vite.config.ts` | Frontend build tooling, SEO prerendering and external media checks | Part of the website build |
| `backend/src/` | Express composition, domain modules, persistence, runtime configuration and worker | `backend/dist/` |
| `backend/scripts/` | Explicit database, content and media operations | Source tools |
| `packages/contracts/` | Public DTOs and field rules, application validators, media rules and manifests | TypeScript sources via package exports |
| `tests/` | Isolated cross-application browser and SEO verification | Temporary test output |

The website and the API import the shared code via package exports. Contracts
contain portable TypeScript and Zod Mini. Node's built-in type stripping loads
the linked workspace in the compiled API. The supported minimum for Node 22
is 22.18, and CI and hosting use Node 24. Vite compiles the same exports during
the website build. Neither application needs a separate contracts build.
`npm run check:architecture` checks declared imports, source boundaries and
static local cycles. The root integration test harness may compose both apps.

`src/lib/api.ts` owns browser HTTP behavior and binds a collection key to its
response type. `src/lib/published-content.tsx` tracks loading, live results and
the entry page's prerendered snapshot. Pages keep route-specific empty states.
Routes and larger UI flows use the existing lazy loading boundaries.

The backend is a modular monolith. `app.ts` composes middleware, dependency
checks, routers and error responses. The content module reads published fields
and resolves media references. Applications and outbox events are created in a
single transaction. The bot module verifies signed HTTP input before passing
the event to its transactional status handler. The worker delivers events with
leases and retries. The bot deduplicates by event ID for at-least-once delivery.
Auth owns credential verification, operator session rotation and CSRF. Admin
enforces role checks and keeps content revisions and delivery retries atomic
with their audit records.

Public field rules drive the published projection and inform the backend's
MongoDB schema adapter. BSON types, collection names, indexes and internal
models belong to the backend. Runtime checks schema initialization, while
migration commands own DDL. The website database `familydent_web` requires
Atlas or a replica set. The clinical database `FamilyDent` is separate.

## Deployment and compatibility

Netlify publishes the Vite artifact and proxies browser `/api` calls to
Northflank. SEO prerendering reads the deployed public HTTP API at build time.
The `api` Docker target builds and runs the API independently. The default
`combined` target preserves the existing Caddy VPS deployment with both the
API and built static site. Both targets use the repository root build context.
See the hosting and rollback steps in the [production runbook](../backend/docs/PRODUCTION.md).

Keep public routes, payloads, content identifiers and bot events backward
compatible across independently deployed revisions. For additive API changes,
deploy the compatible server before a client that requires the new fields.
Retain existing fields until old clients and cached pages can be retired.
Schema changes require an explicit compatibility and migration plan.
Media resolution remains R2, exact external fallback, then a neutral state.

[Local commands](../README.md) · [API](../backend/docs/API.md) ·
[Bot contract](../backend/docs/BOT_CONTRACT.md) ·
[MongoDB](../backend/docs/MONGODB_SCHEMA.md) · [Media](MEDIA.md) ·
[Operations](OPERATIONS.md)
