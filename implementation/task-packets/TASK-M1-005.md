# Task packet: `TASK-M1-005`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: evaluate role and one-hop delegation evidence with explicit scope, expiry/revocation, action/object matching, and risk ceilings.
- Repository revision: `904ef7c` (M1-004 revision helper; published as draft PR #12)
- Assigned role: governance evaluator/persistence implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M1-002`, `TASK-M1-003`, `TASK-M1-004`
- Required migrations/schemas: identity/workspace tables and revision helper
- Required fixtures: two tenants, one workspace, actors, roles, active/expired/revoked assignments, and delegation grants
- Required commands that must already pass: `pnpm verify` on the M1-004 base

## Canonical grounding

- Context IDs: `ARC-GOVERNANCE`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-API-EVENTS`, `IMP-QUALITY`
- Decision IDs: `DEC-006`, `DEC-007`, `DEC-016`, `DEC-017`, `DEC-018`, `ADR-0003`, `ADR-0004`, `ADR-0005`, `ADR-0006`, `ADR-0007`
- Invariant IDs: absence of a grant denies; expired/revoked grants deny immediately; action/object scope and risk ceiling are enforced; tenant/workspace boundaries are fail-closed; evaluator is deterministic and inspectable.
- Open questions that must remain open: `OQ-005` evaluator independence, `OQ-006` knowledge-promotion thresholds, `OQ-008` station scheduling, and future policy registry precedence.

## Scope

### Allowed paths

- `packages/kernel/src/authorization.ts`, `packages/kernel/src/delegation.ts`, and public exports
- `packages/adapters/persistence-sqlite/src/delegation-repository.ts`, database table types, and public exports
- `packages/adapters/persistence-sqlite/src/identity-repository.ts` only for explicit workspace role-assignment reads
- `migrations/sqlite/0004-delegation-grants.sql`
- `tests/authorization-evaluator.test.ts`, `tests/identity-scope.test.ts`, and affected migration expectations
- `docs/adr/0007-bounded-role-delegation-evaluator.md`, ADR index/decision catalog/traceability updates
- `implementation/task-packets/TASK-M1-005.md`, `implementation/handoffs/TASK-M1-005.md`
- governance/SQLite operating documentation required to describe actual behavior

### Forbidden paths

- policy registry/snapshots, approvals, domain events/outbox, API routes, workers, or PostgreSQL
- transitive delegation chains or an embedded policy programming language
- changing the open tenant/actor/role status taxonomy into a universal ontology
- authorization decisions from model output or ambient tenant/workspace state

### Non-goals

- Persisting role capabilities as a general policy registry; capabilities are explicit evaluator input until `TASK-M1-007`.
- Implementing grant/revoke commands; the repository may persist/read grant records, while lifecycle commands remain later work.
- Replacing the command bus authorizer port; the evaluator supplies a deterministic implementation of that port.

## Contracts involved

- Records/state: `DelegationGrantRecord`, role assignment evidence, role capability bindings, `AuthorizationRequest`, `AuthorizationDecision`
- Commands/events: no new command/event; evaluator is an injected authorization port
- API/schema: stable `ALLOW`, `DENY`, `REQUIRE_APPROVAL` decision value with rule IDs/reasons/evaluator version
- Adapter capabilities: SQLite composite FKs for grantor/grantee/workspace and revision-one grant records
- Authority/policy: default deny; direct role capability or one-hop grantor-authorized delegation; request risk must not exceed either ceiling
- Provenance/evidence: deterministic rule IDs and reasons; no hidden reasoning or self-validating model output

## Prescribed steps

1. Inspect governance authority rules, identity schema, command-bus authorizer port, and open status-taxonomy constraints.
2. Restate behavior/data/files/tests/stop conditions before editing production code.
3. Record the bounded evaluator decision explicitly; keep capability configuration separate from role persistence.
4. Add delegation grant schema/repository with composite tenant/workspace/actor FKs and revision-one creation.
5. Add a pure deterministic evaluator for direct roles and one-hop delegations, using exact-or-`*` action/object scopes and numeric risk ceilings.
6. Add explicit role-assignment reads needed to assemble evaluator evidence; never infer scope from IDs.
7. Add adversarial tests for missing, expired, revoked, wrong-scope, excessive-risk, and transitive/escalating grants.
8. Run narrow checks, then the aggregate `pnpm verify` gate.
9. Self-review the diff and complete the handoff with evidence and deferred policy boundaries.

## Required tests

- No matching role or delegation returns `DENY`.
- Active direct role capability returns `ALLOW`.
- Assignment before `valid_from`, at/after expiry, or at/after revocation returns `DENY`.
- Delegation requires matching tenant/workspace, grantee, action/object scope, and request risk within the grant and grantor ceilings.
- Expired/revoked/wrong-scope grants deny immediately, including when IDs are syntactically valid.
- A delegation cannot escalate beyond the grantor's role capability and cannot chain through another delegation.
- SQLite grant creation enforces composite foreign keys and revision starts at `1`.
- Role-assignment reads are explicitly tenant/workspace scoped and cannot enumerate a foreign tenant.

## Definition of done

- [x] Public role/delegation evaluator and persistence behavior exist.
- [x] Failure/deny behavior is typed, deterministic, and fail-closed.
- [x] Required tests pass against real SQLite and pure evaluator fixtures.
- [x] Invariant evidence and bounded-policy decision are recorded.
- [x] Documentation and decision indexes are current.
- [x] Only allowed paths are changed.
- [x] Handoff packet is complete.

## Stop conditions

- Evaluator behavior would require resolving policy precedence or role taxonomy not captured in `ADR-0007`.
- Composite grant foreign keys cannot enforce tenant/workspace/actor scope.
- Implementing transitive delegation or policy inheritance would overlap `TASK-M1-007`.
- A caller can make a model-generated proposal authoritative without an explicit evaluator decision.
