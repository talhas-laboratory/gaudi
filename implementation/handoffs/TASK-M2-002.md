# Implementation handoff

## Identity

- Task ID: `TASK-M2-002`
- Candidate revision/commit: `6b6161c`
- Base revision: `1879a85` (M2-001 verification handoff)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: provider-neutral source and artifact metadata contracts plus a SQLite source registry. Sources retain explicit authority class, external identity, permission-policy reference, lifecycle status, aggregate revision, and provenance. Source revisions pin exact external version, observation time, content hash, canonical metadata, and immutable same-scope artifact metadata. A replacement revision atomically marks the previous current revision stale and publishes recorded/stale events and outbox messages.
- Behavior deliberately not implemented: source connectors or external fetching, repository/Git indexing, claims/world-model/model assembly, graph-wide invalidation, remote artifact storage, encryption/retention, API/CLI routes, or any resolution of `OQ-006`, `OQ-007`, `OQ-012`, `OQ-013`, or `OQ-016`.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/workspace/src/source-registry.ts`, `packages/workspace/src/index.ts` | Defines source authority/status/revision records, register/record inputs, artifact metadata port, source registry port, and typed validation/conflict/scope/stale errors | Provider-neutral source identity, explicit authority/permission references, typed failures, and no implicit truth promotion |
| `packages/adapters/persistence-sqlite/src/database.ts`, `migrations/sqlite/0008_artifact-source-registry.sql` | Adds artifact, source, and source-revision tables, indexes, composite foreign keys, immutable-history triggers, source identity guard, current-revision uniqueness, and hash/scope insert guard | Relational canonical storage, tenant/workspace ownership, exact artifact/hash pinning, controlled current-to-stale transition, and reconstructable history |
| `packages/adapters/persistence-sqlite/src/artifact-repository.ts` | Maps and idempotently registers immutable scoped artifact metadata | Artifact references cannot silently change metadata and cross-scope ownership fails closed |
| `packages/adapters/persistence-sqlite/src/source-repository.ts`, `packages/adapters/persistence-sqlite/src/index.ts` | Implements transactional source registration/revision recording, expected-revision compare-and-increment, stale marking, scoped reads, and event/outbox publication | Revision concurrency, atomic stale-event publication, exact scope, canonical metadata, and replaceable adapter boundary |
| `tests/source-registry.test.ts`, `tests/persistence-sqlite.test.ts` | Adds real SQLite source, artifact, migration, scope, hash, stale-event, duplicate, rollback, and immutability evidence; upgrades migration expectation through 0008 | Executable evidence for M2-002 invariants and migration rollback safety |
| `docs/operations/sqlite-migrations.md`, `implementation/reference/traceability-matrix.md` | Documents the artifact/source registry boundary and indexes source authority/staleness evidence | Operational and invariant grounding stays current and queryable |
| `implementation/task-packets/TASK-M2-002.md`, `implementation/taskboard.yaml` | Marks the bounded task complete | Ordered one-task execution remains machine-checkable |

## Data/API/event impact

- Migrations: `0008_artifact-source-registry` adds the immutable artifact catalog and source/source-revision tables; its down section removes all indexes/triggers/tables in reverse order.
- Schema changes: public `@gaudi/workspace` contracts and the SQLite database interface are additive; no HTTP/API route is introduced.
- Commands/events: repository ports model `RegisterSource` and `RecordSourceRevision`; persistence emits `SourceRegistered`, `SourceRevisionRecorded`, and `SourceRevisionStaled` with one outbox message each when applicable.
- Compatibility consequence: M1 tables and event/outbox behavior remain unchanged; M2-001 byte storage remains the provider-specific byte boundary and now has a relational metadata owner for source references.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm exec vitest run --config vitest.config.mjs tests/source-registry.test.ts tests/persistence-sqlite.test.ts` | passed (9 tests) | Real file-backed SQLite source registration, revision replacement, scope/hash/duplicate/rollback/immutability, and migration upgrade/rollback checks |
| `pnpm verify` | passed | Format, lint, typecheck, architecture, fixture, generated, docs, taskboard, 5 contract tests, and 20 Vitest files / 94 tests |

## Invariant evidence

- Explicit scoped source and retained permission reference -> first source test asserts tenant/workspace, `repository_state`, and persisted policy ID; the foreign policy test rejects another tenant's policy.
- Exact artifact/hash/reference -> first test verifies canonical metadata, SHA-256, byte length, artifact metadata ownership, and source-revision linkage; the mismatch test rejects disagreement before any row/event is written; the SQLite insert trigger covers raw cross-scope/hash attacks.
- Revision concurrency and visible staleness -> replacement test requires aggregate revision 2, preserves revision 1 content as `stale`, creates exactly one current revision, and checks both recorded/stale event and outbox topics.
- Atomicity and idempotency boundaries -> stale expected revision, duplicate source/revision IDs, and a duplicate event ID all leave source, artifact, revision, domain-event, and outbox counts unchanged.
- Immutable history -> SQLite tests reject artifact/source/source-revision update/delete attempts while the repository performs only the explicit current-to-stale transition.
- Tenant isolation -> scoped reads return null/empty for a foreign tenant, foreign artifact references are rejected, and composite FKs/triggers reject a raw cross-workspace source revision.
- Open questions remain open -> authority is descriptive, permission references are retained, and no claim promotion, privacy projection, graph-wide invalidation, reproducibility, or benchmark semantics were selected.

## Decisions and assumptions

- New architectural decision: none. The migration adds the explicit artifact metadata owner required to connect M2-001 byte references to source revisions, as authorized by the M2-002 task packet.
- Assumptions: callers provide an exact immutable `ArtifactRecord` for the already stored bytes; the SQLite metadata repository registers that reference in the same source-revision transaction so a failed event/outbox write cannot leave an orphan catalog row. Authority class remains descriptive and does not authorize reads.
- Local staleness is deliberately limited to the immediately superseded source revision; graph-wide dependent invalidation belongs to later M2/M3 work.

## Known limitations and risks

- No connector fetches or validates external source contents; source adapters must supply exact external version and artifact metadata.
- Source lifecycle transitions beyond active-at-registration are not exposed by this task; source identity/provenance fields are guarded against mutation.
- Artifact bytes remain outside SQLite and require the M2-001 adapter/provider for authorized reads; retention, encryption, and remote storage remain deferred.

## Review guidance

- Highest-risk code paths: the transaction ordering around artifact registration, source revision compare-and-increment, current-to-stale update, and event/outbox append; the migration's composite scope/hash trigger boundary.
- Suggested reviewer jurisdiction: SQLite trigger/FK correctness, event aggregate revisions and causation, metadata canonicalization, typed scope errors, and rollback behavior under duplicate event/outbox IDs.
- Exact scenarios to challenge: same ID with changed artifact metadata, mismatched content hash, foreign permission policy, stale expected source revision, duplicate recorded event, raw cross-workspace insert, direct history mutation, and migration down after a clean upgrade.

## Interruption details

Not applicable; task completed.
