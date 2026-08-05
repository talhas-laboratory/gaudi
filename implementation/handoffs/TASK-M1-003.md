# Implementation handoff

## Identity

- Task ID: `TASK-M1-003`
- Candidate revision/commit: local M1-003 implementation commit in the stacked draft PR
- Base revision: `2de2e9d` (M1-002 tenant-scoped identity and scope schema)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: a public command registry and bus validate registered envelopes, authenticate and scope the principal, authorize fail-closed, look up scoped idempotency receipts, invoke expected-revision checks, execute handlers in an explicit transaction, route event/outbox drafts through explicit ports, and persist/replay typed command results.
- Behavior deliberately not implemented: domain-specific command handlers, delegation/approval/policy evaluators, durable domain-event/outbox tables, leasing/retry, API routes, and worker processing owned by later M1 tasks.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/contracts/src/schema/serialization.ts` | Canonical JSON serialization and SHA-256 value hashing | deterministic payload hashes for idempotency |
| `packages/kernel/src/command-bus.ts` | Registry, typed handler/result ports, fixed middleware bus, stable errors | `IMP-CROSS-CONTRACTS`, fixed middleware order, fail-closed authority |
| `migrations/sqlite/0003_command-receipts.sql` | Tenant/workspace-scoped receipt table and index | scoped uniqueness and composite FK enforcement |
| `packages/adapters/persistence-sqlite/src/command-receipts.ts` | Receipt reader/store and SQLite transaction manager | atomic receipt persistence; unsupported event/outbox writes fail visibly |
| `tests/command-bus.test.ts` | ordering, validation, authorization, replay/conflict, rollback, FK tests | real SQLite and deterministic command-bus evidence |
| `docs/operations/sqlite-migrations.md` | command pipeline and receipt operating behavior | operator-visible replay/conflict and capability boundary |
| `implementation/task-packets/TASK-M1-003.md` | bounded worker instructions | one-task scope and stop conditions |

## Data/API/event impact

- Migrations: adds `command_receipts` with unique `(tenant_id, workspace_id, idempotency_key)`, payload hash, canonical result JSON, and composite workspace FK.
- Schema changes: none to generated wire schemas; contracts now expose canonical JSON value helpers and `TSchema` as a type.
- Commands/events: generic registered command envelopes and typed handler results are available. Event and outbox drafts are accepted only through transaction ports; SQLite persistence for them is deferred to `TASK-M1-008`.
- Compatibility consequence: repeated authorized commands with the same scoped key and equivalent canonical payload replay the stored result; a changed payload returns `IDEMPOTENCY_CONFLICT`.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `biome format .` | passed | 78 files, no drift |
| `biome lint .` | passed | no findings |
| `pnpm typecheck` | passed | strict workspace build |
| `node scripts/check-architecture.mjs` | passed | dependency boundaries intact |
| `pnpm test:contracts` | passed (5 tests) | contract schemas and canonicalization fixture |
| `vitest run --config vitest.config.mjs tests/command-bus.test.ts tests/persistence-sqlite.test.ts` | passed (9 tests) | focused command/SQLite behavior |
| `pnpm verify` | passed (8 files, 27 tests) | aggregate repository gate |

## Invariant evidence

- Fixed middleware order -> `tests/command-bus.test.ts` records all ten stages and verifies exact order; malformed input stops at `parse`.
- Schema validation before authentication -> invalid payload test uses an authenticator that must not run.
- Default-deny authority -> denied authorization returns `UNAUTHORIZED` and leaves no receipt.
- Scoped idempotency -> replay returns the persisted result; canonical key ordering avoids false conflict; changed payload returns `IDEMPOTENCY_CONFLICT`.
- Atomic transaction boundary -> unsupported event write raises `CAPABILITY_UNAVAILABLE`; receipt lookup remains empty after rollback.
- Relational tenant/workspace isolation -> direct cross-workspace receipt insert fails at SQLite's composite foreign key.
- Explicit event/outbox boundary -> adapter does not silently discard drafts; unsupported capabilities are typed failures.

## Decisions and assumptions

- New decision introduced: none. The task applies `DEC-006`, `DEC-007`, `DEC-008`, `DEC-016`, `DEC-017`, and the cross-cutting command/transaction contracts.
- Assumptions: `command_id` is the durable receipt ID; the command envelope's `commandType` plus payload form the canonical idempotency hash; authorized replays still pass authentication, scope, and authorization before lookup.
- Open questions encountered: evaluator independence (`OQ-005`), correction semantics (`OQ-011`), and full reproducibility fields (`OQ-013`) remain open; no command-bus behavior depends on resolving them.

## Known limitations and risks

- SQLite receipt lookup followed by a later insert is not a distributed idempotency coordinator under concurrent writers; unique constraints surface the race as a typed conflict. A later kernel/recovery task must define retry/replay behavior for that race.
- Domain events and outbox messages have ports but are intentionally unsupported by this adapter until `TASK-M1-008`; any request fails and rolls back.
- Authentication, scope, authorization, and revision checks are dependency ports. This task does not invent policy or identity semantics.

## Review guidance

- Highest-risk code path: receipt lookup, transaction commit, and canonical result replay.
- Suggested reviewer jurisdiction: kernel transaction and persistence reviewer.
- Exact scenarios to challenge: authorization changes between retries, same idempotency key across tenants/workspaces, malformed payloads with unknown fields, unique-key races, canonical JSON values containing unsupported data, and event/outbox drafts requested before their owning migration.
