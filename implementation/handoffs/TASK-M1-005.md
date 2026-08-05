# Implementation handoff

## Identity

- Task ID: `TASK-M1-005`
- Candidate revision/commit: local M1-005 implementation commit in the stacked draft PR
- Base revision: `904ef7c` (M1-004 revision helper)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: deterministic default-deny role/delegation evaluation, explicit capability bindings, temporal assignment/grant checks, exact-or-`*` action/object matching, numeric risk ceilings, one-hop delegation bounded by the grantor, tenant/workspace/actor-scoped grant persistence, and explicit role-assignment reads.
- Behavior deliberately not implemented: policy registry/snapshots, approval decisions, grant/revoke commands, policy inheritance, transitive delegation, role-capability persistence, API routes, workers, events/outbox, or PostgreSQL.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/kernel/src/authorization.ts` | `RoleDelegationEvaluator`, request/capability/evidence contracts | default deny, temporal checks, scope/risk ceilings, deterministic rule IDs |
| `packages/kernel/src/delegation.ts` | grant records, create input, scoped repository port | explicit tenant/workspace/actor ownership |
| `migrations/sqlite/0004_delegation-grants.sql` | delegation table, composite FKs, scope index | database-enforced tenant isolation and revision-one grants |
| `packages/adapters/persistence-sqlite/src/delegation-repository.ts` | scoped grant create/read/list adapter | FK preflight and typed validation |
| `packages/adapters/persistence-sqlite/src/identity-repository.ts` | deterministic tenant/workspace role-assignment listing | no ambient scope or foreign enumeration |
| `docs/adr/0007-bounded-role-delegation-evaluator.md` | bounded evaluator decision | records exact matching, one-hop, and configurable role status boundary |
| `context/decisions/decision-log.md`, `context/catalog.yaml`, `docs/adr/README.md` | decision/index maintenance | DEC-018/ADR-0007 discoverable in the corpus |
| `tests/authorization-evaluator.test.ts` | pure evaluator and real SQLite grant/assignment tests | adversarial authority evidence |
| `docs/operations/sqlite-migrations.md` | migration/evaluator operations guidance | actual enforcement and deferred boundaries |
| `implementation/task-packets/TASK-M1-005.md` | bounded worker instructions | one-task scope and stop conditions |

## Data/API/event impact

- Migrations: adds `delegation_grants` with composite workspace, grantor-actor, and grantee-actor foreign keys; adds an actor/scope lookup index.
- Schema changes: no generated wire schema. Kernel exports evaluator and grant contracts.
- Commands/events: none; the evaluator is an injected implementation of the command bus authorizer port. Grant lifecycle commands and events remain later work.
- Compatibility consequence: absence, expiry, revocation, wrong scope, excessive risk, and delegation escalation now produce deterministic `DENY` decisions.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `biome format .` | passed | no formatting drift |
| `biome lint .` | passed | no findings |
| `pnpm typecheck` | passed | strict workspace build |
| `vitest run --config vitest.config.mjs tests/authorization-evaluator.test.ts` | passed (4 tests) | pure evaluator and SQLite grant boundary |
| `pnpm verify` | passed (10 files, 35 tests) | aggregate repository gate |

## Invariant evidence

- Default deny -> empty evidence and every mismatch path return `DENY` with `role-delegation.default-deny`.
- Direct role authority -> active role assignment plus matching capability returns `ALLOW` with deterministic role rule ID.
- Temporal authority -> assignment valid-from/expiry/revocation boundaries and grant expiry/revocation at the evaluation instant deny.
- Scope isolation -> evaluator checks tenant/workspace/actor relationships; SQLite grant FKs and scoped repository queries reject cross-tenant references.
- Risk ceiling -> request risk must fit role and grant limits; a delegation cannot grant more than the grantor capability.
- One-hop boundary -> a grantee cannot authorize another actor without a direct active grantor role; no transitive chain is evaluated.
- Status taxonomy restraint -> only configured eligible role statuses (default `active`) are considered; the repository does not define other role lifecycle values.

## Decisions and assumptions

- New decision introduced: `DEC-018` / `ADR-0007` bounds exact-or-`*` scopes, one-hop delegation, and configurable eligible role statuses.
- Assumptions: role capabilities remain explicit evaluator input until `TASK-M1-007` owns policy definitions/snapshots; delegation grants become active at creation because the current table contract has no `valid_from` field.
- Open questions encountered: evaluator independence (`OQ-005`), policy/knowledge promotion (`OQ-006`), scheduling (`OQ-008`), and richer precedence remain open and are not inferred by this evaluator.

## Known limitations and risks

- `SqliteDelegationGrantRepository` intentionally exposes create/read/list only; revocation commands and immutable grant lifecycle transitions need the command/event path.
- Exact-or-`*` matching is deliberately narrower than a future object hierarchy or policy language.
- The evaluator is one deterministic implementation; independent verification requirements remain an open governance question.

## Review guidance

- Highest-risk code path: delegated authorization proving the grantor's direct ceiling before allowing the grantee.
- Suggested reviewer jurisdiction: authorization/governance reviewer.
- Exact scenarios to challenge: role/capability ID mismatch, expired or revoked timestamps at equality, wrong tenant/workspace IDs, risk-limit escalation, role status changes, and attempted multi-hop delegation.
