# Task packet: `TASK-M1-012`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: close the M1 exit gate with a deterministic adversarial/recovery suite that proves rollback, lease recovery, delivery deduplication, authority expiry/revocation, stale revisions, and cross-tenant isolation under failure-oriented conditions.
- Repository revision: `bb75043` (M1-011 audit reconstruction plus handoff)
- Assigned role: recovery and adversarial verification implementer
- Status: `COMPLETED`

## Prerequisites

- Required task IDs: `TASK-M1-001` through `TASK-M1-011`
- Required contracts: transaction manager, immutable event/outbox records, outbox lease/worker contract, approval service, role/delegation evaluator, revision repository, composite tenant-scoped foreign keys, and audit reconstruction
- Required fixtures: clean migrated SQLite databases, deterministic clocks/IDs, two tenants/workspaces/actors, one revisioned aggregate, one approval/grant, one event/outbox message, and an injectable transaction failure seam
- Required commands that must already pass: `pnpm verify` on the M1-011 base

## Canonical grounding

- Context IDs: `ARC-GOVERNANCE`, `ARC-RUNTIME`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-QUALITY`
- Decision IDs: `DEC-006`, `DEC-011`, `DEC-014`, `DEC-016`, `DEC-017`, `DEC-018`, `DEC-019`, `DEC-020`, `DEC-021`, `ADR-0003`, `ADR-0005`, `ADR-0006`, `ADR-0007`, `ADR-0008`, `ADR-0009`, `ADR-0010`
- Invariant IDs: command state/event/outbox writes are atomic; leases recover after expiry; delivery is idempotent; expired/revoked authority fails closed; stale revisions cannot overwrite current state; cross-tenant references and ambient scope are rejected; immutable history cannot be updated/deleted; failures are typed and preserve correlation/causation.
- Open questions that must remain open: `OQ-005`, `OQ-007`, `OQ-012`, and `OQ-013`. This task tests deterministic kernel behavior only and does not select evaluator independence, staleness propagation, privacy projection, or model reproducibility semantics.

## Scope

### Allowed paths

- New `tests/adversarial-m1.test.ts` and affected existing M1 tests when extracting shared deterministic helpers
- `packages/kernel/src/**` and `packages/adapters/persistence-sqlite/src/**` only if a test exposes a concrete M1 correctness defect; changes must remain within existing contracts and use no new domain scope
- `implementation/task-packets/TASK-M1-012.md`, `implementation/handoffs/TASK-M1-012.md`, `implementation/taskboard.yaml`, and invariant traceability/evaluation docs if evidence needs indexing

### Forbidden paths

- New M2–M8 domain behavior, model/provider/integration adapters, API/CLI feature expansion, migrations/schema changes, destructive database operations, or a replacement transaction/event architecture
- Weakening constraints, swallowing failures, retrying unsafe mutations, relying on wall-clock sleeps, or changing accepted policy/authority semantics to make a test pass
- Resolving `OQ-005`, `OQ-007`, `OQ-012`, `OQ-013`, or changing the audit/API result contract from M1-011

## Non-goals

- A production chaos framework, process supervisor, distributed database test, or performance benchmark
- Testing external side effects before commit; outbox consumers remain the only post-commit side-effect seam
- Repeating every positive unit test already covered by M1 tasks; this suite focuses on failure ordering, boundary crossings, and recovery evidence

## Contracts involved

- Records/state: command receipts, domain events, outbox messages/dead letters, approvals, delegation grants, workspace revisions, and immutable policy/audit rows
- Commands/events: existing command transaction callbacks and event/outbox drafts only; no new command/event
- API/schema: none; M1-012 is a kernel/persistence verification increment
- Adapter capabilities: real file-backed SQLite with migrations, foreign keys, WAL, deterministic clocks, and an injectable transaction/write-failure seam
- Authority/policy: default deny, exact scope, expiry/revocation, risk ceilings, and exact approval revisions remain unchanged
- Provenance/evidence: failures retain stable error codes plus correlation/causation/event IDs; rollback leaves no partial rows

## Prescribed steps

1. Inspect M1-001 through M1-011 tests and identify which required adversarial scenarios are already covered versus missing; do not duplicate assertions without adding failure-order evidence.
2. Define one deterministic integration fixture with two isolated tenants/workspaces and a failure injector that throws at each transactional write boundary without sleeping or relying on process-global state.
3. Add rollback tests for failures after a domain event, before/after outbox insertion, and during receipt persistence; assert all command/event/outbox rows are absent and the error remains typed.
4. Add lease/process-loss tests that advance a fixed clock beyond lease expiry, recover with another owner, preserve attempt count, and reject unauthorized heartbeat/delivery.
5. Add duplicate-delivery tests proving a delivered outbox message is not consumed twice and a duplicate dedupe key does not create a second message.
6. Add authority/revision/scope attacks: expired approval, revoked approval/delegation, risk/object mismatch, stale compare-and-increment, forged cross-tenant foreign-key references, and scoped reads against another tenant/workspace.
7. Run the new suite narrowly, then the aggregate `pnpm verify`; self-review for deterministic cleanup and no test-only weakening of production code.
8. Mark only this task done, commit the implementation and tests, and complete the handoff with scenario-to-invariant evidence.

## Required tests

- Any injected failure after a domain write rolls back the event, outbox, receipt, and state mutation together; a retry from the clean state can succeed.
- A lease abandoned at process loss is recoverable only after expiry; a second owner cannot heartbeat or deliver before expiry, and attempts/causation remain intact.
- A delivered message and a duplicate dedupe enqueue invoke the consumer/storage effect once.
- Expired/revoked approvals and delegation grants deny at command/evaluator time without mutating the record into an allowed state.
- Stale expected revision permits exactly one compare-and-increment winner and leaves the losing state unchanged.
- Cross-tenant/workspace command receipts, events, grants, approvals, policy references, and reads fail closed through both repository checks and SQLite constraints.
- Immutable event/dead-letter/policy/approval history rejects update/delete attempts.
- Every failure assertion checks a stable typed code or constraint error and no partial durable rows remain.

## Definition of done

- [x] The adversarial/recovery scenarios are executable against real SQLite and deterministic clocks.
- [x] Any production defect discovered by the suite is fixed within the existing M1 contract and covered by a regression assertion. No production defect was exposed.
- [x] Required tests and aggregate verification pass.
- [x] Scenario-to-invariant evidence is recorded in the handoff.
- [x] Only allowed paths changed and the task is marked done.
- [x] The task is committed with a clean worktree.

## Stop conditions

- A required scenario needs a schema migration or new authority decision not already represented by M1 contracts.
- Failure injection cannot be deterministic without changing production transaction semantics or using unsafe process termination.
- A test reveals a real correctness defect whose minimal fix crosses into M2–M8 or an open governance question.
