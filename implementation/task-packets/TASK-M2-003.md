# Task packet: `TASK-M2-003`

## Identity

- Milestone: M2 — Workspace genesis and evidence model
- Objective: persist typed world-model entities, immutable entity revisions, evidence-backed claims, explicit claim relations, provenance references, temporal/applicability scope, and typed edges.
- Repository revision: `4e9f1f6` (M2-002 verification handoff)
- Assigned role: world-model records implementer
- Status: `COMPLETED`

## Prerequisites

- Required task IDs: `TASK-M1-001` through `TASK-M1-012`, `TASK-M2-001`, `TASK-M2-002`
- Required contracts: `IMP-CROSS-CONTRACTS` record/revision/provenance/epistemic/hash/scope contracts, `IMP-DATA-MODEL` M2 entity/claim/provenance/edge rows, `IMP-API-EVENTS` query and event boundaries, `DEC-006` typed relational storage, `DEC-017` tenant-scoped identity, and `ARC-GOVERNANCE` knowledge-promotion boundary
- Required commands that must already pass: `pnpm verify` on the M2-002 base

## Canonical grounding

- Context IDs: `CTX-PRINCIPLES`, `CTX-VOCABULARY`, `ARC-GOVERNANCE`, `ARC-RUNTIME`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-QUALITY`
- Decision IDs: `DEC-005`, `DEC-006`, `DEC-007`, `DEC-009`, `DEC-017`
- Invariant IDs: world records are explicitly typed and scoped; semantic status/epistemic status/determination remain distinct; entity revisions and evidence links are immutable; claims require a subject and provenance or an explicit assumed actor; temporal/applicability scope is retained; contradictory/disputed/superseding claims coexist as visible relations; typed edges cannot cross tenant/workspace boundaries; canonical JSON is deterministic.
- Open questions that must remain open: `OQ-006`, `OQ-007`, `OQ-009`, `OQ-012`, `OQ-014`, `OQ-013`, and `OQ-016`. This task stores epistemic/status and local relations but does not choose promotion thresholds, graph-wide invalidation, repository graph granularity, privacy projection, uncertainty UX, reproducibility, or benchmark semantics.

## Scope

### Allowed paths

- `packages/workspace/src/**` world-model records, enums, relation/provenance contracts, and typed errors
- `packages/adapters/persistence-sqlite/src/database.ts`, `world-model-repository.ts`, `index.ts`
- New `migrations/sqlite/0009_world-model-records.sql`
- `tests/persistence-sqlite.test.ts`, `tests/source-registry.test.ts`, and new `tests/world-model.test.ts`
- `docs/operations/sqlite-migrations.md` and invariant traceability/evaluation docs when behavior makes a prior statement stale
- `implementation/task-packets/TASK-M2-003.md`, `implementation/handoffs/TASK-M2-003.md`, and `implementation/taskboard.yaml`

### Forbidden paths

- Claim validation/dispute/supersession commands, source connectors, Git/TypeScript indexers, model assembly, query/API routes, M3–M8 behavior, or graph-wide invalidation
- Generic property bags for identity, type, scope, lifecycle, epistemic status, determination, or provenance
- Mutating accepted/entity-revision/claim/provenance/edge content, bypassing authorization/scope, or silently collapsing contradictory claims
- Resolving `OQ-006`, `OQ-007`, `OQ-009`, `OQ-012`, `OQ-013`, `OQ-014`, or `OQ-016`

## Non-goals

- This task stores records and explicit relations; M2-004 owns authorized claim validation, dispute, and supersession commands.
- It does not infer semantic purpose from source material, execute an indexer, choose a universal ontology, or propagate staleness through dependent models.
- It does not decide whether a claim is true. Epistemic and determination values are explicit caller-supplied fields and remain queryable.

## Contracts involved

- Records/state: `EntityRecord`, `EntityRevisionRecord`, `ClaimRecord`, `ClaimProvenanceRecord`, `ClaimRelationRecord`, `TypedEdgeRecord`, explicit lifecycle/epistemic/determination/relation enums, temporal bounds, and applicability scope.
- Ports: provider-neutral `WorldModelRegistry` with scoped entity/claim/provenance/relation/edge registration and deterministic reads.
- Persistence: typed relational tables with composite foreign keys/triggers, immutable records, canonical JSON, and transactionally consistent entity/revision and relation writes.
- Authority/provenance: source-revision references verify exact same-scope content hashes; claims may be `assumed` only when the creating actor is recorded; no registration operation promotes a claim through governance.

## Prescribed steps

1. Read the M2 source/artifact contracts and define explicit world-model records, enum values, temporal/applicability types, relation/provenance inputs, and typed failures.
2. Add migration `0009_world-model-records.sql` with entities/entity revisions, claims, claim provenance, claim relations, typed edges, composite ownership, canonical JSON checks, indexes, and immutable-history triggers.
3. Implement SQLite mapping/repository for scoped entity creation/revision, claim registration, provenance hash/reference checks, contradiction/dispute/supersession relation records, typed-edge endpoint checks, and deterministic reads.
4. Keep entity revision compare-and-increment explicit; preserve old revisions and claims rather than rewriting them. Leave command-level validation/dispute/supersession transitions for M2-004.
5. Add real SQLite migration-upgrade/rollback, scope, temporal, provenance, conflict-coexistence, typed-edge, duplicate, and immutable-history tests.
6. Run the focused suite, then aggregate `pnpm verify`; update taskboard/handoff and commit this task.

## Required tests

- Entity registration creates revision 1; recording revision 2 requires expected revision 1, preserves revision 1, and stale/duplicate writes leave no partial row.
- Claims require explicit subject/entity scope, distinct epistemic status and determination, exactly one typed object or scalar value, canonical applicability JSON, and temporal bounds.
- A non-`assumed` claim requires at least one exact same-scope source-revision provenance reference whose content hash matches; assumed claims retain their creating actor and may be recorded without provenance.
- Contradictory, disputed, and superseding claim relations coexist, are queryable in deterministic order, and do not rewrite either claim.
- Typed edges require valid same-scope endpoints and explicit relation type; foreign/missing endpoints fail closed.
- Cross-tenant reads and writes return no foreign records or typed scope errors; direct SQLite foreign-key/trigger attacks fail.
- Entity revisions, claims, provenance, relations, and edges cannot be updated or deleted through the database boundary.
- Migration 0009 upgrades from the M2-002 schema and rolls back cleanly without leaving world-model tables.

## Definition of done

- [x] World-model contracts are provider-neutral and exported publicly.
- [x] SQLite migration and repository enforce typed ownership, revisions, provenance/hash, temporal/applicability, and immutable history.
- [x] Required tests and aggregate verification pass.
- [x] Scenario-to-invariant evidence is recorded in the handoff.
- [x] Only allowed paths changed and the task is marked done.
- [x] The task is committed with a clean worktree.

## Stop conditions

- Implementing a claim promotion/validation policy would require resolving `OQ-006` or adding new authority semantics.
- Typed-edge endpoint semantics require a universal ontology or graph-wide invalidation decision rather than explicit bounded types.
- Privacy projection, reproducibility, or uncertainty semantics cannot be represented without resolving `OQ-012`, `OQ-013`, or `OQ-014`.
