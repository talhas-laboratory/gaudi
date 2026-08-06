# Implementation handoff

## Identity

- Task ID: `TASK-M2-003`
- Candidate revision/commit: `28fb0da` (`Implement M2 world-model records`)
- Base revision: `4e9f1f6` (M2-002 verification handoff)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: provider-neutral world-model contracts and a SQLite registry for explicitly typed entities, immutable entity revisions, evidence-backed claims, exact provenance, contradiction/dispute/supersession relations, temporal/applicability bounds, and typed edges with scoped endpoints.
- Behavior deliberately not implemented: claim validation/dispute/supersession commands, universal ontology inference, source connectors/indexers, workspace model assembly/acceptance, graph-wide invalidation, API/query routes, or any resolution of `OQ-006`, `OQ-007`, `OQ-009`, `OQ-012`, `OQ-013`, `OQ-014`, or `OQ-016`.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/workspace/src/world-model.ts`, `packages/workspace/src/index.ts` | Defines world-model records, explicit entity/claim/relation/provenance/edge enums, temporal/applicability fields, registry port, and typed validation/scope/conflict/stale/integrity errors | Provider-neutral typed records; epistemic status, determination, lifecycle, scope, and provenance remain distinct |
| `packages/adapters/persistence-sqlite/src/database.ts`, `migrations/sqlite/0009_world-model-records.sql` | Adds entities/entity revisions, claims, provenance, claim relations, typed edges, indexes, composite FKs, JSON checks, endpoint/hash/scope triggers, compare-and-increment guard, and immutable-history triggers | Typed relational canonical storage, tenant/workspace ownership, canonical JSON, exact provenance hashes, temporal bounds, and append-only disagreement history |
| `packages/adapters/persistence-sqlite/src/world-model-repository.ts`, `packages/adapters/persistence-sqlite/src/index.ts` | Implements scoped registration/reads, entity revision compare-and-increment, claim value-shape/provenance checks, relation persistence, typed endpoint validation, and deterministic ordering | World records cannot bypass scope/provenance requirements and foreign endpoints fail closed |
| `tests/world-model.test.ts`, `tests/persistence-sqlite.test.ts` | Adds real SQLite evidence for entity revisions, stale/duplicate rollback, claims, provenance, assumed exceptions, temporal/applicability scope, contradiction/dispute/supersession, typed edges, tenant isolation, immutability, and migration rollback; upgrades migration expectation through 0009 | Executable invariant and migration evidence |
| `tests/source-registry.test.ts` | Extends the existing latest-migration rollback fixture so it rolls back 0009 before asserting the previous M2-002 boundary | Existing source-registry migration evidence remains valid after adding the M2-003 migration |
| `docs/operations/sqlite-migrations.md`, `implementation/reference/traceability-matrix.md` | Documents the world-model storage boundary and maps scoped disagreement/temporal applicability evidence | Operational and architectural grounding remains queryable |
| `implementation/task-packets/TASK-M2-003.md`, `implementation/taskboard.yaml` | Marks the bounded task complete | Ordered one-task execution remains machine-checkable |

## Data/API/event impact

- Migrations: `0009_world-model-records` adds the world-model tables and removes them in reverse dependency order on down migration.
- Schema changes: public `@gaudi/workspace` contracts and the SQLite database interface are additive; no HTTP route is introduced.
- Commands/events: this record task exposes persistence ports but does not promote or validate claims and emits no command events; M2-004 owns authorized claim commands and their integration facts.
- Compatibility consequence: source/artifact tables and M1 event/outbox behavior remain unchanged; all world-model records use the same tenant/workspace and canonical JSON conventions.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm exec vitest run --config vitest.config.mjs tests/world-model.test.ts tests/persistence-sqlite.test.ts` | passed (8 tests) | Real SQLite entity/revision/claim/provenance/relation/edge and migration tests |
| `pnpm verify` | passed | Format, lint, typecheck, architecture, fixture, generated, docs, taskboard, 5 contract tests, and 21 Vitest files / 99 tests |

## Invariant evidence

- Typed identity/revisions -> entity registration creates revision 1; compare-and-increment revision 2 preserves revision 1; stale and duplicate writes leave no partial rows; immutable entity history rejects direct update/delete.
- Epistemic and determination separation -> claims persist both categorical values and confidence independently; malformed value shape, invalid temporal bounds, and unsupported enums fail validation.
- Provenance and epistemic boundary -> non-assumed claims require exact same-scope source-revision provenance and matching content hash; assumed claims remain explicitly actor-attributed and may omit provenance; hash mismatch rolls back the claim.
- Disagreement preservation -> `contradicts`, `disputes`, and `supersedes` are separate immutable relations, duplicate relations conflict, and both claims remain queryable.
- Typed edges and scope -> endpoint types are explicit, entity/claim/source-revision edges resolve deterministically, missing endpoints return `NOT_FOUND`, foreign endpoints return `TENANT_SCOPE_VIOLATION`, and direct deletes are blocked.
- Open questions remain open -> this task stores caller-supplied epistemic/status/determination and local relations without selecting promotion thresholds, invalidation breadth, ontology granularity, privacy projection, uncertainty UX, reproducibility, or benchmark semantics.

## Decisions and assumptions

- New architectural decision: none. The migration extends the accepted typed-relational world model with explicit claim-relation and polymorphic typed-edge tables required to preserve disagreement without flattening it.
- Assumptions: claim records are immutable candidates/validated records at this boundary; later commands create authorized revisions or explicit relations rather than mutating content. A non-assumed claim must already carry at least one exact provenance reference when registered.
- Typed-edge endpoint types are intentionally bounded to entities, claims, sources, source revisions, and artifacts; adding more endpoint classes belongs to a later task or decision.

## Known limitations and risks

- Claim promotion and status transitions are not implemented here; storing `validated`, `disputed`, or `superseded` is explicit data, not proof that the caller had authority to set it.
- SQLite cannot enforce polymorphic edge foreign keys with ordinary FKs, so repository checks plus a trigger perform exact endpoint scope checks.
- No graph-wide source staleness traversal, contradiction resolver, uncertainty presentation, or semantic inference is included.

## Review guidance

- Highest-risk code paths: claim provenance insertion and content-hash trigger, entity revision compare-and-increment rollback, and polymorphic typed-edge endpoint trigger.
- Suggested reviewer jurisdiction: JSON canonicalization/JSON1 checks, temporal ordering, composite ownership, relation direction semantics, and typed error mapping for missing versus foreign endpoints.
- Exact scenarios to challenge: non-assumed claim without evidence, scalar/object ambiguity, wrong source hash, foreign source revision, same-tenant other-workspace entity endpoint, duplicate null-locator provenance, relation duplication, direct history mutation, and clean 0009 rollback.

## Interruption details

Not applicable; task completed.
