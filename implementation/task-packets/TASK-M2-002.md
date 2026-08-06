# Task packet: `TASK-M2-002`

## Identity

- Milestone: M2 — Workspace genesis and evidence model
- Objective: register explicit tenant/workspace sources and immutable source revisions, with artifact metadata ownership and atomic stale-event publication.
- Repository revision: `1879a85` (M2-001 verification handoff)
- Assigned role: source-registry implementer
- Status: `COMPLETED`

## Prerequisites

- Required task IDs: `TASK-M1-001` through `TASK-M1-012`, `TASK-M2-001`
- Required contracts: `IMP-CROSS-CONTRACTS` provenance/hash/scope/event contracts, `IMP-DATA-MODEL` M2 artifact/source/source-revision rows, `IMP-API-EVENTS` source event names, `DEC-006` typed relational storage, `DEC-017` tenant-scoped identity, and `ARC-GOVERNANCE` source authority/permission boundary
- Required commands that must already pass: `pnpm verify` on the M2-001 base

## Canonical grounding

- Context IDs: `ARC-OVERVIEW`, `ARC-GOVERNANCE`, `ARC-RUNTIME`, `CTX-VOCABULARY`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-API-EVENTS`, `IMP-QUALITY`
- Decision IDs: `DEC-006`, `DEC-007`, `DEC-009`, `DEC-014`, `DEC-017`
- Invariant IDs: source identity is explicit and scoped; authority class is not truth; permission policy references are retained; source revisions pin exact external version, content hash, and immutable artifact; revision numbers compare-and-increment; prior revisions become visibly stale; `SourceRevisionRecorded` and `SourceRevisionStaled` events/outbox messages commit atomically with registry rows; cross-tenant references fail closed; history is not deleted or rewritten.
- Open questions that must remain open: `OQ-006`, `OQ-007`, `OQ-012`, `OQ-013`, and `OQ-016`. This task records permission references and stale markers but does not choose claim promotion, privacy projection, invalidation breadth, reproducibility, or benchmark semantics.

## Scope

### Allowed paths

- `packages/workspace/src/**` source-registry contracts and typed errors
- `packages/adapters/persistence-sqlite/src/database.ts`, `artifact-repository.ts`, `source-repository.ts`, `index.ts`
- New `migrations/sqlite/0008_artifact-source-registry.sql`
- M1 persistence migration tests and new `tests/source-registry.test.ts`
- `docs/operations/sqlite-migrations.md` and invariant traceability/evaluation docs when behavior makes a prior statement stale
- `implementation/task-packets/TASK-M2-002.md`, `implementation/handoffs/TASK-M2-002.md`, and `implementation/taskboard.yaml`

### Forbidden paths

- Source connectors, Git/TypeScript indexers, claims/world-model/model assembly, API/CLI routes, remote artifact storage, encryption, or M3–M8 behavior
- Mutating immutable source-revision content, bypassing authorization/scope, silent current-source substitution, or generic property-bag schemas for identity/provenance
- Resolving `OQ-006`, `OQ-007`, `OQ-012`, `OQ-013`, or `OQ-016`

## Non-goals

- Fetching or interpreting external systems; callers provide an already stored artifact and exact external revision identity.
- Computing source permissions from authority class; the permission policy reference remains an explicit input for a later authorization layer.
- Full staleness propagation into claims/models; this task marks the immediately superseded source revision stale and emits an event for later dependency traversal.

## Supporting artifact metadata boundary

M2-001 deliberately stored bytes locally without a relational catalog. Because a source revision must reference an owned artifact, this task adds the minimal immutable `artifacts` metadata table and repository in the same migration as the source tables. The local byte adapter remains separate; the registry never trusts a raw artifact ID without an exact scoped metadata record.

## Contracts involved

- Records/state: `SourceRecord`, `SourceRevisionRecord`, `ArtifactRecord`, explicit authority classes/statuses, exact external reference/version, permission policy reference, content hash, and metadata JSON.
- Commands/events: source registration, source revision recording, `SourceRegistered`, `SourceRevisionRecorded`, and `SourceRevisionStaled` when a prior current revision exists; each emitted event has correlation/causation and an outbox message.
- Persistence: one transaction inserts/updates artifact/source/revision rows and emits events/outbox messages; composite foreign keys enforce tenant/workspace ownership.
- Authority: source authority class is descriptive metadata, not automatic authorization; permission references are retained and never bypassed.

## Prescribed steps

1. Define source authority/status enums, source/source-revision records and inputs, registry port, artifact metadata port, and typed failures in `@gaudi/workspace`.
2. Add migration `0008_artifact-source-registry.sql` with immutable artifact metadata, tenant-scoped sources, source revisions, controlled stale status, composite foreign keys, and deterministic indexes.
3. Add SQLite artifact metadata mapping/repository and source registry transaction implementation. Validate exact scope, hashes, external versions, metadata canonicalization, expected source revision, and artifact ownership.
4. Publish source events and outbox messages in the same transaction. A new source revision must mark the prior current revision stale and preserve its content.
5. Add migration-upgrade, repository, rollback, scope, stale-event, duplicate/idempotency, and immutable-history tests against real SQLite.
6. Run the focused suite, then aggregate `pnpm verify`; update taskboard/handoff and commit this task.

## Required tests

- Source creation requires explicit scope, authority class, external identity, permission reference, creator, and initial revision.
- A source revision references an existing same-scope artifact, verifies matching hash/scope, stores canonical metadata, and creates exactly one current revision.
- Recording revision N+1 requires expected source revision N, marks N stale without rewriting its content, and emits deterministic recorded/stale events and outbox rows atomically.
- Reusing IDs, source revision numbers, or stale expected revisions fails with typed conflicts/stale errors and leaves no partial rows/events/outbox.
- Cross-tenant source, artifact, permission/reference, and scoped reads fail closed through repositories and SQLite constraints.
- Immutable artifact/source-revision content cannot be updated/deleted; only the explicit stale status transition is legal.
- A failed event/outbox write rolls back the source and revision rows together.

## Definition of done

- [x] Source/artifact contracts are provider-neutral and exported publicly.
- [x] SQLite migration and repository enforce ownership, revisions, hash/reference, and stale-event invariants.
- [x] Required tests and aggregate verification pass.
- [x] Scenario-to-invariant evidence is recorded in the handoff.
- [x] Only allowed paths changed and the task is marked done.
- [x] The task is committed with a clean worktree.

## Stop conditions

- The artifact reference requires remote storage, encryption, or an unresolved privacy decision.
- Staleness requires graph-wide propagation or a new governance decision rather than a local prior-revision marker/event.
- The implementation would need to interpret external source contents or cross into claims/indexing tasks.
