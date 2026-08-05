# Task packet: `TASK-M1-001`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: provide a real SQLite connection and explicit, transactional migration lifecycle for later kernel tables.
- Repository revision: `f2961fc` (M0-008 taskboard validator)
- Assigned role: persistence-adapter implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M0-007` (CI skeleton)
- Required migrations/schemas: none; M1-001 owns the adapter bookkeeping table.
- Required fixtures: a temporary file-backed SQLite database and a disposable migration directory.
- Required commands that must already pass: `pnpm verify` on the M0-008 base.

## Canonical grounding

- Context IDs: `IMP-STACK`, `IMP-REPO-LAYOUT`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-QUALITY`
- Decision IDs: `ADR-0003`, `ADR-0004`, `DEC-006`, `DEC-016`
- Invariant IDs: SQLite foreign-key enforcement, WAL mode, explicit transaction boundaries, immutable applied migration history.
- Open questions that must remain open: PostgreSQL is a later target; do not claim PostgreSQL support in this task.

## Scope

### Allowed paths

- `packages/adapters/persistence-sqlite/**`
- `migrations/sqlite/**`
- `tests/persistence-sqlite.test.ts`
- root workspace/build scripts and migration documentation required to expose the adapter

### Forbidden paths

- domain command handlers, identity/scope tables, API routes, workers, PostgreSQL support, or model integrations
- changes to accepted ADR decisions without a new decision record

### Non-goals

- M1 identity and scope schema (`TASK-M1-002`)
- command bus, outbox, repositories, or domain records
- in-memory database claims; WAL must be exercised against a file-backed database

## Contracts involved

- Records/state: adapter-owned `schema_versions` rows (`version`, `description`, `applied_at`)
- Commands/events: none; migration application is an operator action
- API/schema: root `db:migrate` and `db:verify` commands
- Adapter capabilities: Kysely 0.29.4 over better-sqlite3 13.0.3; foreign keys, WAL, busy timeout
- Authority/policy: migrations are explicit files with owning task comments and immutable descriptions
- Provenance/evidence: migration source path and owner task are retained by the loader; tests are the evidence bundle

## Prescribed steps

1. Inspect the storage ADRs and repository boundary rules.
2. Add a connection factory that configures and exposes SQLite runtime pragmas.
3. Add an explicit SQL migration format and runner with schema-version history.
4. Make each migration apply/record atomically and support one-step rollback.
5. Add clean, upgrade, rollback, and failure-rollback tests against real temporary files.
6. Add root CLI/docs without exposing adapter internals to domain modules.
7. Run narrow checks, then the aggregate `pnpm verify` gate.
8. Self-review the diff and produce the handoff packet.

## Required tests

- Foreign keys, WAL, and busy timeout are enabled on every connection.
- A clean database migrates to the latest version and records its history.
- A database at an earlier fixture upgrades in order.
- The latest migration can be rolled back.
- A failed multi-statement migration rolls back both schema changes and its version row.

## Definition of done

- [x] Public persistence behavior exists.
- [x] Migration failures are surfaced as typed adapter errors.
- [x] Required tests pass against real SQLite.
- [x] Invariant evidence is recorded in the handoff and operations guide.
- [x] Documentation and root commands are current.
- [x] Only the task scope is changed.
- [x] Handoff packet completed.

## Stop conditions

- Native driver cannot install/build on the pinned Node runtime.
- A required behavior would require choosing an unresolved PostgreSQL or deployment policy.
- A migration would need to create a domain table owned by a later task.
