# Implementation handoff

## Identity

- Task ID: `TASK-M1-006`
- Candidate revision/commit: local M1-006 implementation commit in the stacked draft PR
- Base revision: `26f99ff` (M1-005 bounded role/delegation evaluator)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: exact tenant/workspace-scoped approvals with immutable target type/ID/revision, bound approver, pending-to-approved/rejected transitions, explicit expiry materialization, revocation, evidence references, and exact-target applicability checks.
- Behavior deliberately not implemented: approval policy selection, role-capability persistence, independent evaluator policy, artifact storage, domain events/outbox, API routes, workers, or PostgreSQL.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/kernel/src/approval.ts` | Approval records/targets, injected authorizer/clock/repository ports, service, typed failures | only `ALLOW`; exact target revision; fail-closed state transitions; expiry/revocation deny |
| `packages/kernel/src/index.ts` | Public approval exports | kernel consumers use the stable approval port |
| `migrations/sqlite/0005_approvals.sql` | Scoped approval table, decision constraint, exact-target/approver indexes, composite workspace/actor FKs | database-enforced tenant isolation and immutable target columns by repository contract |
| `packages/adapters/persistence-sqlite/src/database.ts` | `ApprovalTable` and database registration | typed Kysely table mapping |
| `packages/adapters/persistence-sqlite/src/approval-repository.ts` | SQLite create/read/applicability and atomic expire/decide/revoke predicates | no ambient scope; transitions cannot mutate target fields |
| `packages/adapters/persistence-sqlite/src/index.ts` | Public adapter exports | application layer can compose the SQLite approval service |
| `tests/approval-service.test.ts` | Real SQLite and deterministic fake-authorizer/clock tests | exact revision, evidence, authorization, illegal transitions, expiry, revocation, and cross-tenant FK evidence |
| `tests/persistence-sqlite.test.ts` | Clean migration history expectation | migration registry includes `0005_approvals` |
| `docs/operations/sqlite-migrations.md` | Approval schema, transition, and applicability operations guidance | documented actual enforcement and deferred artifact boundary |
| `implementation/task-packets/TASK-M1-006.md` | Bounded task instructions and completion checklist | one-task scope and open-question boundaries |

## Data/API/event impact

- Migrations: adds `approvals` with exact target columns, decision check constraint, composite workspace/approver foreign keys, and lookup indexes.
- Schema changes: no wire schema; kernel and adapter exports add typed approval contracts.
- Commands/events: service operations correspond to `RecordApproval`; no events are emitted or persisted until `TASK-M1-008`.
- Compatibility consequence: approval applicability is exact on tenant, workspace, target type, target ID, and target revision; prior revisions never satisfy later revisions.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm exec vitest run --config vitest.config.mjs tests/approval-service.test.ts tests/persistence-sqlite.test.ts` | passed (2 files, 10 tests) | real file-backed SQLite migration/repository and service boundary tests |
| `pnpm typecheck` | passed | strict workspace build |
| `pnpm test` | passed (11 files, 42 tests) | aggregate unit/contract suite |
| `pnpm verify` | passed | formatting, lint, typecheck, architecture, fixture, docs, taskboard, and tests |

## Invariant evidence

- Exact revision binding -> the service and repository query all target fields; tests show revision `1` approval does not satisfy revision `2` and target columns remain unchanged.
- Scoped ownership -> the migration uses composite workspace and approver-actor FKs; tests reject foreign workspace and actor references and scope reads by tenant.
- Fail-closed authority -> denied creation/decision creates no row or transition; a non-bound actor cannot decide even when the injected authorizer would allow.
- Explicit state machine -> one pending transition is accepted; a second decision, revoked approval, or expired approval fails with `ILLEGAL_TRANSITION`.
- Expiry/revocation -> expiry at the exact boundary is materialized as `expired`; applicability excludes expired and revoked approvals immediately.
- Evidence boundary -> evidence is stored as an explicit reference and cannot be replaced once present; artifact persistence remains deferred to M2.

## Decisions and assumptions

- New architectural decision: none. The task implements existing `DEC-006`, `DEC-007`, `DEC-011`, `DEC-016`, `ADR-0003`, `ADR-0004`, and `ADR-0005` boundaries.
- Assumptions: the command actor is the approver by default when creating a pending approval; an explicit non-persisted requester can be supplied for an authorized creation. Expiry is materialized lazily on service access, while applicability remains a pure exact-target query.
- Open questions encountered: evaluator independence (`OQ-005`), promotion thresholds (`OQ-006`), permission projection (`OQ-012`), and future policy snapshot/precedence remain open and were not inferred.

## Known limitations and risks

- Approval creation/decision/revocation is an application service port, not yet wired into the command bus or domain-event/outbox transaction.
- Expiry materialization is a durable write performed on access; an eventual expiry event is deferred to the event/outbox task.
- Evidence IDs are intentionally not foreign-keyed because artifact storage belongs to M2.

## Review guidance

- Highest-risk code path: the exact-target applicability query and the atomic transition predicates.
- Suggested reviewer jurisdiction: governance state-machine and persistence reviewer.
- Exact scenarios to challenge: equality at expiry, approved-to-revoked applicability, cross-tenant syntactically valid IDs, revision `N` versus `N+1`, evidence replacement, and races where a transition loses its predicate.
