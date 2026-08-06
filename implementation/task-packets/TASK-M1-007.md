# Task packet: `TASK-M1-007`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: persist immutable versioned policy definitions, assemble tenant-to-workspace snapshots, and fail closed on policy loosening without an explicit authorized override.
- Repository revision: `a712ea6` (M1-006 exact-target approval service; published as draft PR #14)
- Assigned role: policy registry/snapshot implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M1-005`, `TASK-M1-006`
- Required migrations/schemas: tenant/workspace identity, role/delegation, and exact-target approval tables
- Required fixtures: two tenants, tenant and workspace policy definitions at multiple versions, a fixed assembly timestamp, and an authorized override fixture
- Required commands that must already pass: `pnpm verify` on the M1-006 base

## Canonical grounding

- Context IDs: `ARC-GOVERNANCE`, `ARC-OVERVIEW`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-API-EVENTS`, `IMP-QUALITY`
- Decision IDs: `DEC-006`, `DEC-007`, `DEC-011`, `DEC-016`, `DEC-017`, `DEC-018`, `DEC-019`, `ADR-0003`, `ADR-0004`, `ADR-0005`, `ADR-0006`, `ADR-0007`, `ADR-0008`
- Invariant IDs: policy definitions are tenant-scoped and immutable; definitions are versioned; tenant policy is broader than workspace policy; workspace policy may tighten but cannot silently loosen; snapshots are immutable and content-addressed; missing or incomparable tightening evidence fails closed; authorized overrides include rationale, scope, approver, expiry, and audit linkage.
- Open questions that must remain open: `OQ-005` evaluator independence, `OQ-006` knowledge promotion, `OQ-007` staleness propagation, `OQ-012` privacy/access projection, and `OQ-013` reproducibility details.

## Scope

### Allowed paths

- `packages/kernel/src/policy.ts` and public exports
- `packages/adapters/persistence-sqlite/src/policy-repository.ts`, database table types, and public exports
- `packages/adapters/persistence-sqlite/src/migration-runner.ts` only to support transactional SQLite trigger statements used by the policy scope constraints
- `migrations/sqlite/0006_policy-registry.sql`
- `tests/policy-registry.test.ts` and affected SQLite migration expectations
- `docs/adr/0008-bounded-policy-registry-and-snapshots.md`, ADR index, decision catalog, decision log, and traceability row
- `docs/operations/sqlite-migrations.md`
- `implementation/task-packets/TASK-M1-007.md`, `implementation/handoffs/TASK-M1-007.md`

### Forbidden paths

- a general policy programming language, arbitrary executable policy expressions, or model-generated authorization
- changing role/delegation semantics, command bus middleware, approvals, events/outbox, API routes, workers, PostgreSQL, or semantic/world-model modules
- mutating an applied policy definition or snapshot in place
- accepting a workspace loosening without a concrete override record and authorization result
- silently resolving evaluator independence, privacy projection, or future policy inheritance questions

### Non-goals

- Choosing domain-specific policy semantics. Tightening is an injected, versioned evaluator contract.
- Executing policy decisions from JSON or model output. Definitions are stored and assembled; evaluators remain code-defined.
- Persisting a separate approval lifecycle for overrides. The override record is explicit and linked to a snapshot; approval semantics remain owned by the approval/command tasks.

## Contracts involved

- Records/state: `PolicyDefinition`, `PolicySnapshot`, `PolicySnapshotItem`, `PolicyOverrideRecord`, `PolicyTighteningResult`
- Commands/events: no new durable command/event implementation; later `ConfigurePolicy`/snapshot commands use these ports
- API/schema: stable `VALIDATION_FAILED`, `POLICY_BLOCKED`, `UNAUTHORIZED`, `APPROVAL_REQUIRED`, `NOT_FOUND`, and `CONFLICTED` failures
- Adapter capabilities: SQLite policy definitions, snapshots, items, and override linkage with tenant/workspace triggers and immutable-definition protection
- Authority/policy: tenant definitions have precedence `0`; workspace definitions have precedence `1`; only an injected tightening evaluator and authorized override can admit a loosening/incomparable pair
- Provenance/evidence: canonical body/content hashes and snapshot hash preserve the exact definition versions and override evidence used

## Prescribed steps

1. Inspect the governance architecture, canonical policy table model, existing migration/repository conventions, and open questions.
2. Restate behavior/data/files/tests/stop conditions before editing production code.
3. Record the bounded policy registry/snapshot decision; keep policy semantics behind an injected evaluator.
4. Add policy definition/snapshot/override contracts and typed failures.
5. Add the scoped SQLite migration, immutable definition constraints, snapshot-item precedence, and override linkage.
6. Implement registration, deterministic latest-active loading, tenant-to-workspace assembly, tightening checks, authorized override checks, and content hashes.
7. Add real SQLite tests for version selection, tenant isolation, tightening, failed loosening, authorized override, expiry, immutable snapshots, and no partial writes.
8. Run narrow checks, then the aggregate `pnpm verify` gate.
9. Self-review the diff and complete the handoff with deferred policy/evaluator/privacy boundaries.

## Required tests

- Registering a definition stores its canonical body hash and exact scope/version; duplicate scope/type/version and cross-tenant scopes fail.
- Loading chooses the highest active version per scope and policy type deterministically; draft/inactive definitions are not selected.
- A workspace definition that the injected evaluator marks `tightens` or `equal` assembles with the tenant definition and precedence metadata.
- A loosening or incomparable workspace definition fails with `POLICY_BLOCKED` when no matching override exists.
- An override must match tenant/workspace/policy type and definition IDs, contain rationale and a future expiry, and receive `ALLOW`; denied/expired/mismatched overrides create no snapshot.
- Snapshot content hash changes when a selected definition version or override changes; snapshots and definitions cannot be updated in place.
- Cross-tenant definition, workspace, snapshot, item, and override references are rejected by repository checks and SQLite constraints/triggers.
- A failed snapshot write leaves no snapshot, item, or override rows.

## Definition of done

- [x] Public policy registry and persistence behavior exist.
- [x] Failure/precedence behavior is typed, deterministic, and fail-closed.
- [x] Required tests pass against real SQLite and deterministic evaluator/authorizer/clock fakes.
- [x] Invariant evidence is recorded in the handoff and operations guide.
- [x] Decision/index/traceability documentation is current.
- [x] Only allowed paths are changed.
- [x] Handoff packet is complete.

## Stop conditions

- The implementation would require a general policy language or an unversioned executable policy expression.
- Tightening semantics cannot be supplied by an inspectable evaluator, or a loosening requires silently inventing precedence.
- A migration would mutate applied definitions/snapshots or cannot enforce tenant/workspace ownership.
- Override authorization would require resolving `OQ-005`, `OQ-012`, or another open governance question.
