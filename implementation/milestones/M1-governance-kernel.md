---
id: IMP-M1
title: M1 Durable Governance Kernel
status: planned
type: milestone
updated: 2026-08-05
depends_on: [IMP-M0]
---

# M1 — Durable governance kernel

## Boundary

M1 creates the trusted deterministic core that owns scope, authority, revisions, command processing, events, persistence, and recovery. It does not perform semantic interpretation or agent execution.

## Required behavior

- Every record belongs to exactly one tenant and an explicit workspace scope.
- Commands are validated, authorized, idempotent, revision-checked, and transactional.
- State transitions are explicit and illegal transitions fail closed.
- Accepted revisions are immutable.
- Policy snapshots and approvals bind exact revisions.
- State, event, and outbox writes are atomic.
- Workers safely lease, retry, deduplicate, and dead-letter messages.

## Domain records

Implement M1 tables from `04-data-model.md` plus:

- `KernelCommandResult` read model;
- `AuthorizationDecision` value object;
- `PolicyRuleRef` and `PolicySnapshot`;
- `ApprovalTarget`;
- `OutboxLease`.

## State machines

### Workspace

```text
provisioning -> active -> suspended -> archived
```

No transition out of `archived` initially. Suspension blocks new work but preserves queries/audit.

### Delegation grant

```text
active -> expired | revoked
```

Time-based expiry is evaluated at command time; an expiry event may be emitted asynchronously but is not required for denial.

### Approval

```text
pending -> approved | rejected | expired | revoked
```

Approval target revision is immutable.

### Outbox

```text
pending -> leased -> delivered
                  -> pending (retry)
                  -> dead_letter
```

## Commands and events

Implement in this order:

1. `CreateTenant -> TenantCreated`
2. `CreateWorkspace -> WorkspaceCreated`
3. `AssignRole -> RoleAssigned`
4. `GrantDelegation -> DelegationGranted`
5. `RevokeDelegation -> DelegationRevoked`
6. `RecordApproval -> ApprovalRecorded`
7. `SuspendWorkspace -> WorkspaceSuspended`
8. `ArchiveWorkspace -> WorkspaceArchived`

## Evaluators

### StartRunEvaluator seed

Create the code-defined composition framework even though real runs arrive later. Primitives:

- `all(evaluators[])`
- `any(evaluators[])`
- `atLeast(count, evaluators[])`

Evaluation output contains decision, rule IDs, reasons, evidence refs, evaluator version, and policy snapshot.

### AcceptMissionEvaluator seed

Same framework, initially checking workspace active, actor authorized, target revision current, and required approvals current. Later milestones add semantic predicates without changing the composition contract.

## Tasks

### TASK-M1-001 — Database and migration runner

Create SQLite adapter, connection factory with foreign keys and WAL enabled, migration CLI, schema-version table, and clean/upgrade migration tests.

### TASK-M1-002 — Identity/scope schema

Add tenant, workspace, actor, role, assignment tables and repositories. Enforce tenant ownership in repository methods.

### TASK-M1-003 — Command bus

Implement command registry, schema validation, middleware order, typed handler result, and stored command receipt.

Middleware order is fixed:

```text
parse -> authenticate -> validate scope -> authorize -> idempotency lookup
-> expected revision -> transaction -> handler -> events/outbox -> result
```

### TASK-M1-004 — Revisioned aggregate helper

Implement shared compare-and-increment behavior and immutable revision repository pattern. Do not implement a generic ORM base class that hides SQL.

### TASK-M1-005 — Role and delegation evaluator

Implement default deny, expiry/revocation, action/object scope, risk ceiling, and workspace/tenant boundary.

### TASK-M1-006 — Approval service

Bind approval to target type, ID, revision, approver, decision, expiry, and evidence. Revisions after approval make the approval inapplicable.

### TASK-M1-007 — Policy registry and snapshots

Implement versioned policy definition loading, tenant-to-workspace precedence, tighten-only validation, and explicit override record contract.

### TASK-M1-008 — Domain events and outbox

Persist events and outbox messages in the command transaction. Implement leasing, heartbeat/expiry, exponential retry policy with deterministic test clock, dedupe, and dead-letter.

### TASK-M1-009 — Kernel evaluators

Implement evaluator interfaces, composition, versioned result schema, and StartRun/AcceptMission seed evaluators.

### TASK-M1-010 — Kernel API and CLI

Expose M1 routes and CLI commands. Generate OpenAPI. API uses in-process command/query interfaces, never direct repositories.

### TASK-M1-011 — Audit reconstruction

Given aggregate ID, reconstruct command receipts, revisions, events, policy snapshot, approvals, and causation chain in deterministic order.

### TASK-M1-012 — Recovery and adversarial suite

Add injected transaction failures, process loss during outbox lease, duplicate delivery, expired approval, revoked delegation, stale revision, and cross-tenant attack tests.

## Required tests

- Cross-tenant foreign key/reference rejected.
- Duplicate command with same key/payload returns identical result and creates no second event.
- Same key/different payload conflicts.
- Concurrent revision submissions allow exactly one success.
- Workspace policy can tighten tenant policy; attempted loosening fails.
- Explicit authorized override records rationale and expiry.
- Revoked/expired grant denies immediately.
- Approval for revision N cannot accept revision N+1.
- Failure after domain write but before outbox insert rolls back both.
- Expired lease is recovered by another worker.
- Duplicate event delivery invokes consumer behavior once.
- Dead-letter retains original correlation/causation and error.
- Audit reconstruction matches committed history.

## Operational checks

- Migration backup/restore documented.
- SQLite busy timeout and transaction strategy documented.
- Structured logs carry correlation and tenant/workspace IDs.
- Health check distinguishes process health, database readiness, and worker backlog.

## Non-goals

- Claims/world model.
- Context compilation.
- Model or Git adapters.
- Mission content.
- General policy programming language.

## Exit gate

From a clean database, create tenant/workspace/actor, grant bounded authority, record an approval, submit an idempotent revisioned command, observe atomic event/outbox delivery, then reconstruct the complete audit chain. All adversarial tests pass.

## Handoff to M2

Provide transaction API, repository conventions, command/event registration pattern, authorization interface, artifact metadata contract, outbox consumer template, and kernel invariant test helpers.
