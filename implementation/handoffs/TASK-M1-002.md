# Implementation handoff

## Identity

- Task ID: `TASK-M1-002`
- Candidate revision/commit: local M1-002 implementation commit in the stacked draft PR
- Base revision: `9acb11d` (M1-001 SQLite persistence adapter)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: identity/scope migration, kernel records/port, SQLite repository, and tenant-isolation tests.
- Behavior deliberately not implemented: authorization semantics, delegation/approval lifecycle, command bus, and non-SQLite adapters.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/kernel/src/identity.ts` | identity records and explicit repository port | tenant scope is a required method argument |
| `packages/adapters/persistence-sqlite/src/identity-repository.ts` | Kysely repository implementation | scoped predicates plus FK defense |
| `migrations/sqlite/0002_identity-scope.sql` | tenant/workspace/actor/role/assignment tables | composite ownership constraints |
| `tests/identity-scope.test.ts` | cross-tenant and lifecycle integration suite | no foreign-tenant reads or assignments |
| `docs/adr/0006-tenant-scoped-identity-constraints.md` | records status/ownership decision | no silent taxonomy resolution |

## Data/API/event impact

- Migration: `0002_identity-scope` depends on `0001_schema-version-index`.
- Tables: `tenants`, `workspaces`, `actors`, `roles`, `role_assignments`, with indexes and composite FKs.
- Commands/events: none yet; M1-003 owns command receipts and command processing.
- Compatibility consequence: repository scope must be supplied explicitly; PostgreSQL remains deferred.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm typecheck` | passed | kernel and adapter project references |
| `pnpm architecture:check` | passed | domain/adapter dependency direction |
| `pnpm test` | passed (7 files, 21 tests) | identity and persistence integration suites |
| `pnpm verify` | passed | aggregate repository gate |

## Invariant evidence

- `DEC-006` / `BND-007` -> composite tenant foreign keys and direct SQL rejection test.
- `IMP-CROSS-CONTRACTS` -> explicit tenant arguments and null scoped reads.
- M1 workspace state machine -> SQLite status check and revision-one test.
- `ADR-0006` -> extensible non-workspace statuses remain documented rather than silently enumerated.

## Decisions and assumptions

- New decision introduced: `DEC-017` / `ADR-0006`, recorded in the context decision log and ADR index.
- Assumptions: opaque text IDs are validated by the contracts at command boundaries; repositories receive already-validated branded IDs.
- Open questions encountered: tenant/actor/role status taxonomies remain open and are not treated as state machines.

## Known limitations and risks

- Repository methods are not yet wired through a command transaction boundary; M1-003 establishes that middleware and transaction path.
- The role assignment repository preflights scope and relies on composite SQLite FKs for race-safe enforcement.

## Review guidance

- Highest-risk code path: composite role-assignment foreign keys and scoped predicates.
- Suggested reviewer jurisdiction: tenant-isolation/database reviewer.
- Exact scenarios to challenge: cross-tenant IDs, deleting a tenant with children, invalid workspace status, and a direct SQL insert bypassing repositories.
