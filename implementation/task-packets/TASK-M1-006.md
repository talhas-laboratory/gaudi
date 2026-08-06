# Task packet: `TASK-M1-006`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: persist and evaluate approvals bound to an exact target revision, approver, scope, expiry, revocation, and evidence reference.
- Repository revision: `26f99ff` (M1-005 role/delegation evaluator; published as draft PR #13)
- Assigned role: governance approval-service implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M1-004`, `TASK-M1-005`
- Required migrations/schemas: identity/workspace, revision helper, and bounded authorization contracts
- Required fixtures: a scoped workspace, approver actor, target IDs at revisions 1 and 2, and approval evidence IDs
- Required commands that must already pass: `pnpm verify` on the M1-005 base

## Canonical grounding

- Context IDs: `ARC-GOVERNANCE`, `ARC-RUNTIME`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-API-EVENTS`, `IMP-QUALITY`
- Decision IDs: `DEC-006`, `DEC-007`, `DEC-011`, `DEC-016`, `ADR-0003`, `ADR-0004`, `ADR-0005`
- Invariant IDs: approval target revision is immutable; approvals are tenant/workspace scoped; pending → approved/rejected/expired/revoked is explicit; expiry and revocation deny immediately; approval for revision N cannot authorize N+1; evidence is referenced, not silently invented.
- Open questions that must remain open: `OQ-005` evaluator independence, `OQ-006` promotion thresholds, `OQ-012` permission projection, and policy snapshot/precedence decisions owned by later tasks.

## Scope

### Allowed paths

- `packages/kernel/src/approval.ts` and public exports
- `packages/adapters/persistence-sqlite/src/approval-repository.ts`, database table types, and public exports
- `migrations/sqlite/0005_approvals.sql`
- `tests/approval-service.test.ts` and affected SQLite migration expectations
- `docs/operations/sqlite-migrations.md`
- `implementation/task-packets/TASK-M1-006.md`, `implementation/handoffs/TASK-M1-006.md`

### Forbidden paths

- policy registry/snapshots, domain events/outbox, API routes, workers, PostgreSQL, or semantic/world-model modules
- changing an approval's target ID/revision in place
- treating an approval as a generic boolean independent of scope, target, revision, approver, or expiry
- silently resolving evaluator independence or policy precedence

### Non-goals

- Defining which roles may approve; authorization is an injected port.
- Persisting evidence artifacts; this task stores only an immutable evidence artifact reference.
- Emitting approval events; `TASK-M1-008` owns durable event/outbox behavior.

## Contracts involved

- Records/state: `ApprovalRecord`, `ApprovalTarget`, `ApprovalDecision`, effective expiry/revocation state
- Commands/events: service operations correspond to `RecordApproval`; no event persistence in this task
- API/schema: stable `APPROVAL_REQUIRED`, `UNAUTHORIZED`, `NOT_FOUND`, and `ILLEGAL_TRANSITION` failures
- Adapter capabilities: SQLite typed approval table with composite workspace/approver FKs and exact target columns
- Authority/policy: injected `ApprovalAuthorizer`; only `ALLOW` can create/decide/revoke
- Provenance/evidence: `evidenceArtifactId` is an explicit immutable reference; target revision remains queryable

## Prescribed steps

1. Inspect ADR-0005, the command-bus authorization decision, identity schema, and revision helper.
2. Restate behavior/data/files/tests/stop conditions before editing production code.
3. Add approval record/target/state contracts and an injected authorizer/clock port.
4. Add the scoped SQLite approval table and repository with explicit transition predicates.
5. Implement pending creation, approved/rejected decision, revocation, effective expiry, and exact-target applicability checks.
6. Add tests for revision binding, expiry/revocation, unauthorized actors, illegal transitions, wrong scope, evidence reference, and no partial writes.
7. Run narrow checks, then the aggregate `pnpm verify` gate.
8. Self-review the diff and complete the handoff with deferred policy/evidence boundaries.

## Required tests

- Creating a pending approval stores exact target type/ID/revision, approver, scope, expiry, and evidence reference.
- Only an authorized approver can decide; denied authorization creates no approval/transition.
- Pending approval can become approved or rejected exactly once; illegal transitions fail visibly.
- Approval at or after `expires_at` is not applicable; revocation is immediately not applicable.
- An approved approval for target revision N does not satisfy revision N+1 or another tenant/workspace.
- `findApplicable` returns only an approved, current, unexpired, unrevoked exact-target approval.
- Composite FKs prevent foreign workspace/approver references; target IDs remain generic without ambient scope.

## Definition of done

- [x] Public approval service and persistence behavior exist.
- [x] Failure/state behavior is typed, deterministic, and fail-closed.
- [x] Required tests pass against real SQLite and deterministic authorizer/clock fakes.
- [x] Invariant evidence is recorded in the handoff and operations guide.
- [x] Documentation is current.
- [x] Only allowed paths are changed.
- [x] Handoff packet is complete.

## Stop conditions

- Approval applicability requires an unresolved policy precedence or independent-evaluator decision.
- A transition would need to mutate the immutable target scope/revision.
- Evidence artifact persistence would require implementing M2 artifact storage early.
- SQLite cannot atomically enforce the scoped transition predicate.
