# Implementation handoff

## Identity

- Task ID: `TASK-M1-007`
- Candidate revision/commit: local M1-007 implementation commit in the stacked draft PR
- Base revision: `a712ea6` (M1-006 exact-target approval service)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: immutable tenant/workspace policy definitions, deterministic highest-active-version loading, tenant precedence `0` and workspace precedence `1`, injected tightening evaluation, exact authorized expiring overrides, immutable policy snapshots, content hashes, and SQLite scope/immutability enforcement.
- Behavior deliberately not implemented: a general policy language or policy JSON execution, role/delegation changes, command/event/outbox wiring, API routes, workers, PostgreSQL, privacy projection, or independent evaluator selection.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/kernel/src/policy.ts` | Policy definition/snapshot/override contracts, typed failures, registry, tightening and override ports | versioned immutable inputs; fail-closed precedence and exact override requirements |
| `packages/kernel/src/index.ts` | Public policy exports | consumers use stable policy registry/evaluator ports |
| `migrations/sqlite/0006_policy-registry.sql` | Definitions, snapshots, snapshot items, override linkage, indexes, scope/immutability triggers | relational tenant/workspace enforcement and immutable audit inputs |
| `packages/adapters/persistence-sqlite/src/database.ts` | Kysely table types for policy records | typed persistence mapping |
| `packages/adapters/persistence-sqlite/src/policy-repository.ts` | SQLite definition loading, atomic snapshot/override/item writes, scoped reads | explicit scope predicates, canonical hashes, rollback on failed item/link insertion |
| `packages/adapters/persistence-sqlite/src/migration-runner.ts` | Trigger-aware SQL statement splitting inside migrations | explicit migration runner can execute transactional SQLite trigger bodies without partial migration parsing |
| `packages/adapters/persistence-sqlite/src/index.ts` | Public policy repository/table exports | adapter composition boundary |
| `tests/policy-registry.test.ts` | Real SQLite policy registry, precedence, override, scope, immutability, and rollback tests | invariant evidence against temporary file-backed database |
| `tests/persistence-sqlite.test.ts` | Clean migration history expectation | migration registry includes `0006_policy-registry` |
| `docs/adr/0008-bounded-policy-registry-and-snapshots.md` | Bounded policy/snapshot decision | policy semantics stay behind an inspectable evaluator; loosening needs exact override |
| `context/decisions/decision-log.md`, `context/catalog.yaml` | DEC-019 and accepted-decision index | corpus records the implementation decision |
| `docs/adr/README.md`, `implementation/reference/traceability-matrix.md` | ADR and invariant discoverability | reviewers can route policy constraints to executable evidence |
| `docs/operations/sqlite-migrations.md` | Policy migration and operational behavior | actual precedence, hash, trigger, and fail-closed behavior documented |
| `implementation/task-packets/TASK-M1-007.md` | Bounded worker instructions and completion checklist | one-task scope and open-question boundaries |

## Data/API/event impact

- Migrations: adds immutable `policy_definitions`, `policy_snapshots`, `policy_snapshot_items`, and `policy_overrides` tables with scope triggers and content/precedence constraints.
- Schema changes: no wire schema; kernel and adapter exports add policy contracts and repositories.
- Commands/events: no new command/event persistence; later policy commands can call the registry and emit events through the command/outbox path.
- Compatibility consequence: workspace policy pairs that are not proven equal/tighter are blocked unless an exact authorized expiring override is supplied. Existing role/delegation and approval records are unchanged.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm exec vitest run --config vitest.config.mjs tests/policy-registry.test.ts tests/persistence-sqlite.test.ts` | passed (2 files, 7 tests) | version selection, precedence, override, scope, trigger, and transaction tests |
| `pnpm typecheck` | passed | strict workspace build |
| `pnpm test` | passed (12 files, 46 tests) | aggregate unit/contract suite |
| `pnpm verify` | passed | formatting, lint, typecheck, architecture, fixture, generated, docs, taskboard, and tests |

## Invariant evidence

- Version immutability -> duplicate scope/type/version conflicts; direct definition and snapshot updates fail through SQLite immutability triggers.
- Deterministic precedence -> latest active version is selected per policy type; snapshots retain tenant precedence `0` and workspace precedence `1` items, while drafts are ignored.
- Tightening-only -> injected evaluator accepts equal/tightening pairs and blocks incomparable/loosening pairs without an exact override.
- Override authority -> override tenant/workspace/policy pair, rationale, approver, future expiry, and authorizer `ALLOW` are required; denied and expired cases produce no snapshot.
- Snapshot reproducibility -> canonical definition/body and assembled item/override hashes are persisted; reloading returns the same hash and exact item/override links.
- Tenant isolation -> repository scope checks and SQLite composite workspace/actor FKs plus policy triggers reject foreign tenant scope and cross-scope definition/link pairs.
- Atomicity -> snapshot, override, and item writes occur in one transaction; an invalid item rolls back the already-inserted snapshot and override.

## Decisions and assumptions

- New architectural decision: `DEC-019` / `ADR-0008` bounds policy storage and snapshot assembly without selecting a general policy language.
- Assumptions: status `active` is the only status loaded into a snapshot; `draft`, `superseded`, and `retired` are stored lifecycle values but their future transition commands remain later work. Policy-type semantics are supplied by the tightening evaluator.
- Open questions encountered: evaluator independence (`OQ-005`), knowledge promotion (`OQ-006`), staleness propagation (`OQ-007`), privacy/access projection (`OQ-012`), and model/prompt reproducibility (`OQ-013`) remain open and were not inferred.

## Known limitations and risks

- Policy definition registration is a repository/service capability and is not yet wrapped in a typed command or domain event; `TASK-M1-008` and later API work own that path.
- The registry stores JSON bodies but never interprets them. A bad or missing policy-specific tightening evaluator fails closed rather than guessing.
- Snapshot content currently captures policy inputs and override records; evaluator result/version persistence belongs to the kernel evaluator task.
- SQLite trigger parsing is intentionally scoped to `CREATE TRIGGER ... BEGIN ... END` migration bodies and should gain additional parser tests if future migrations introduce richer procedural SQL.

## Review guidance

- Highest-risk code path: selecting active versions, comparing tenant/workspace definitions, authorizing an override, and atomically persisting the snapshot links.
- Suggested reviewer jurisdiction: policy governance and persistence reviewer.
- Exact scenarios to challenge: active version ties, workspace-only policy types, missing policy data, equal/tightening/loosening/incomparable evaluator results, override expiry at equality, mismatched definition IDs, cross-tenant IDs, direct mutation/deletion, and rollback after an item-trigger failure.
