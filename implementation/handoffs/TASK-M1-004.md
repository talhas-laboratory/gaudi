# Implementation handoff

## Identity

- Task ID: `TASK-M1-004`
- Candidate revision/commit: local M1-004 implementation commit in the stacked draft PR
- Base revision: `f972509` (M1-003 validated command bus and idempotent receipts)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: shared positive-revision validation, expected-revision comparison, overflow protection, immutable next-record construction, and a typed revisioned aggregate repository port. A SQLite workspace repository performs an atomic scoped rename compare-and-increment.
- Behavior deliberately not implemented: workspace lifecycle transitions, authorization, delegation, approvals, domain events/outbox, semantic revision tables, or generic ORM inheritance.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/kernel/src/revision.ts` | Revision primitives, errors, scope, repository port, immutable `advanceRevision` helper | `IMP-CROSS-CONTRACTS`, `ADR-0005`, stale writes fail closed |
| `packages/adapters/persistence-sqlite/src/workspace-revision-repository.ts` | Explicit scoped workspace rename repository using SQL compare-and-increment | composite scope predicate; revision increments exactly once |
| `tests/revisioned-aggregate.test.ts` | Pure helper, stale, overflow, not-found, scope, and no-write tests | real SQLite and deterministic helper evidence |
| `docs/operations/sqlite-migrations.md` | revisioned update operating behavior | operator-visible stale/not-found semantics |
| `implementation/task-packets/TASK-M1-004.md` | bounded worker instructions | one-task scope and stop conditions |

## Data/API/event impact

- Migrations: none; the existing `workspaces.revision` column is used.
- Schema changes: no wire-schema changes. The kernel exports typed revision errors and repository contracts.
- Commands/events: no new command or event. Later command handlers can inject the repository through the command transaction and revision-check ports.
- Compatibility consequence: workspace renames now have an explicit optimistic-concurrency implementation; lifecycle status remains unchanged by this repository.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `biome format .` | passed | no formatting drift |
| `biome lint .` | passed | no findings |
| `pnpm typecheck` | passed | strict workspace build |
| `vitest run --config vitest.config.mjs tests/revisioned-aggregate.test.ts` | passed (4 tests) | focused revision suite |
| `pnpm verify` | passed (9 files, 31 tests) | aggregate repository gate |

## Invariant evidence

- Creation/revision progression -> workspace fixture begins at revision `1`; successful rename returns revision `2`.
- Compare-and-increment -> SQL `UPDATE` includes explicit tenant, workspace, and expected revision predicates.
- Stale revision -> second update at expected revision `1` returns `STALE_REVISION` with actual `2` and leaves name/revision unchanged.
- Immutable helper -> `advanceRevision` leaves the input object unchanged and freezes the returned record.
- Scope isolation -> wrong tenant or workspace ID returns `NOT_FOUND` and cannot update the row.
- Fail-closed validation -> empty names, invalid timestamps, invalid revisions, and overflow are typed failures before SQL writes.

## Decisions and assumptions

- New decision introduced: none. The implementation follows `DEC-006`, `DEC-016`, `DEC-017`, `ADR-0003`, `ADR-0004`, `ADR-0005`, and `ADR-0006`.
- Assumptions: workspace rename is the smallest concrete mutation that exercises the helper without inventing lifecycle policy; current mutable workspace rows remain current-state storage, not an event-sourced history.
- Open questions encountered: staleness propagation (`OQ-007`) and future workspace transition authority remain open and are intentionally outside this repository.

## Known limitations and risks

- The repository exposes one safe workspace mutation shape (rename); later commands must add policy-aware transition handlers rather than broadening this adapter into CRUD.
- The SQLite statement is atomic for one writer, while higher-level transaction and event/outbox composition remains owned by the command bus and later outbox task.
- The immutable helper freezes only the returned record shallowly; nested value immutability belongs to the owning domain representation contract.

## Review guidance

- Highest-risk code path: failed compare-and-increment followed by scoped current-row inspection.
- Suggested reviewer jurisdiction: persistence/concurrency reviewer.
- Exact scenarios to challenge: stale expected revision, simultaneous writers, wrong tenant with a valid workspace ID, revision overflow, invalid timestamp/name, and accidental status mutation.
