# Task packet: `TASK-M1-002`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: add tenant-owned identity/scope records and repository methods that cannot cross tenant boundaries.
- Repository revision: `9acb11d` (M1-001 SQLite persistence adapter)
- Assigned role: kernel identity/persistence implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M1-001`
- Required migrations/schemas: `schema_versions` and the SQLite migration runner
- Required fixtures: two tenants with separate workspaces, actors, and roles
- Required commands that must already pass: `pnpm verify`, `pnpm db:migrate`, and `pnpm db:verify`

## Canonical grounding

- Context IDs: `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-API-EVENTS`, `IMP-QUALITY`, `ARC-GOVERNANCE`
- Decision IDs: `DEC-006`, `DEC-017`, `ADR-0006`
- Invariant IDs: composite tenant ownership, explicit scope on every scoped repository method, workspace revision starts at `1`, archive has no implicit exit.
- Open questions that must remain open: tenant/actor/role status taxonomies remain extensible until a governance task defines their state machines.

## Scope

### Allowed paths

- `packages/kernel/**`
- `packages/adapters/persistence-sqlite/**`
- `migrations/sqlite/0002_identity-scope.sql`
- identity/persistence integration tests and affected docs/context decision records

### Forbidden paths

- command bus, authorization evaluator, delegation/approval tables, API routes, outbox, or PostgreSQL
- silently fixing an open status taxonomy or adding implicit default tenant scope

### Non-goals

- role/delegation authorization behavior (`TASK-M1-005`)
- workspace transition commands (`TASK-M1-003` and later)
- revision update helpers (`TASK-M1-004`)

## Contracts involved

- Records/state: tenants, workspaces, actors, roles, and role assignments
- Commands/events: none; repositories are the persistence port used by later commands
- API/schema: no HTTP routes yet
- Adapter capabilities: SQLite composite FKs and Kysely typed queries
- Authority/policy: repository scope is explicit and fail-closed; it does not decide role authority
- Provenance/evidence: migration owner comment, ADR-0006, and cross-tenant integration tests

## Required tests

- Same-tenant create/read returns typed records.
- A tenant cannot read another tenant's workspace, actor, role, or assignment by ID.
- A cross-tenant assignment fails before insertion and direct SQL still fails at the FK boundary.
- Workspace revision starts at `1` and illegal lifecycle statuses are rejected.
- Parent deletion is restricted while scoped children exist.

## Stop conditions

- A required status transition is not defined by the corpus.
- Composite FK behavior differs from the accepted SQLite-first constraint model.
- Repository methods would need to infer tenant scope from a workspace or actor ID.
