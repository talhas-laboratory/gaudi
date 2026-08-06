# Implementation handoff

## Identity

- Task ID: `TASK-M1-001`
- Candidate revision/commit: local M1-001 implementation commit in the stacked draft PR
- Base revision: `f2961fc` (M0-008 taskboard validator)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: file-backed SQLite connection factory, explicit SQL migration discovery/execution, schema-version history, CLI operations, and real-database lifecycle tests.
- Behavior deliberately not implemented: domain tables, repositories, command processing, outbox, PostgreSQL, and in-memory SQLite support.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/adapters/persistence-sqlite/src/database.ts` | Kysely/better-sqlite3 connection factory | foreign keys, WAL, busy timeout |
| `packages/adapters/persistence-sqlite/src/migration-runner.ts` | SQL loader and transactional up/down runner | monotonic immutable migration history |
| `packages/adapters/persistence-sqlite/src/cli.ts` | `migrate`, `verify`, `status`, `down` commands | operator-visible migration state |
| `migrations/sqlite/0001_schema-version-index.sql` | first adapter-owned migration | task ownership and reversible SQL |
| `tests/persistence-sqlite.test.ts` | clean/upgrade/rollback/failure integration tests | real temporary SQLite evidence |
| `docs/operations/sqlite-migrations.md` | runtime and migration operating guide | ADR-0003/ADR-0004 alignment |

## Data/API/event impact

- Migrations: creates `schema_versions`; adds `schema_versions_applied_at_idx`.
- Schema changes: no domain tables; M1-002 owns identity/scope tables.
- Commands/events: none.
- Compatibility consequence: PostgreSQL is not advertised or simulated.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm typecheck` | passed | strict workspace build |
| `pnpm architecture:check` | passed | adapter-only SQL imports |
| `pnpm test` | passed (6 files, 18 tests) | clean/upgrade/rollback/failure integration suite |
| `pnpm db:migrate -- --database /tmp/...` | passed | disposable CLI database |
| `pnpm db:verify -- --database /tmp/...` | passed | no pending migrations |
| `pnpm verify` | passed | aggregate repository gate |

## Invariant evidence

- `ADR-0003` / `ADR-0004` -> connection pragma test and operations guide.
- `DEC-006` -> adapter-owned schema history and explicit SQL migration boundary.
- Transaction atomicity -> failed multi-statement migration test proves no table or version row remains.
- Migration immutability/order -> description, unknown-version, and contiguous-prefix checks in the runner.

## Decisions and assumptions

- New decision introduced: none. Exact Kysely and better-sqlite3 versions follow accepted ADRs.
- Assumptions: `.gaudi/gaudi.sqlite` is a local operator default and is Git-ignored; migration files are loaded from the repository root in this monorepo.
- Open questions encountered: PostgreSQL support and production backup policy remain deferred to later tasks.

## Known limitations and risks

- The SQL statement splitter intentionally covers SQLite quoting/comments but is not a full SQL parser; migration files remain explicit and should use ordinary SQLite statements.
- Only SQLite is implemented. PostgreSQL conformance is a later milestone and must not be inferred from the shared interfaces.

## Review guidance

- Highest-risk code path: transactional migration application and schema-version recording.
- Suggested reviewer jurisdiction: persistence/database reviewer.
- Exact scenarios to challenge: failed DDL rollback, edited migration descriptions, missing/unknown migration IDs, WAL initialization on an existing file.
