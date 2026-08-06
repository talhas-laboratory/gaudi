# Task packet: `TASK-M1-004`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: provide shared compare-and-increment revision behavior and an explicit revisioned repository implementation.
- Repository revision: `f972509` (M1-003 command bus; published as draft PR #11)
- Assigned role: kernel/persistence implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M1-003`
- Required migrations/schemas: identity/workspace schema from `0002_identity-scope.sql`
- Required fixtures: a file-backed SQLite workspace at revision `1`
- Required commands that must already pass: `pnpm verify` on the M1-003 base

## Canonical grounding

- Context IDs: `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-QUALITY`, `ARC-OVERVIEW`
- Decision IDs: `DEC-006`, `DEC-016`, `DEC-017`, `ADR-0003`, `ADR-0004`, `ADR-0005`, `ADR-0006`
- Invariant IDs: aggregate creation starts at revision `1`; accepted mutation increments exactly once; expected-revision mismatch returns `STALE_REVISION` with no writes; tenant/workspace scope is explicit; semantic revisions are not rewritten in place.
- Open questions that must remain open: `OQ-005` evaluator independence, `OQ-007` staleness propagation, and future workspace/delegation transition policy.

## Scope

### Allowed paths

- `packages/kernel/src/revision.ts` and the kernel public export
- `packages/adapters/persistence-sqlite/src/workspace-revision-repository.ts` and adapter exports
- `tests/revisioned-aggregate.test.ts` and affected SQLite migration expectations
- `implementation/task-packets/TASK-M1-004.md`, `implementation/handoffs/TASK-M1-004.md`
- revision/SQLite operating documentation required to describe actual behavior

### Forbidden paths

- generic ORM/repository base classes that conceal SQL or scope predicates
- workspace lifecycle transition policy, delegation, approvals, policies, events, outbox, or API routes
- semantic revision tables owned by later domain milestones
- changes to accepted decisions without a decision record

### Non-goals

- Choosing a policy for which actors may mutate a workspace
- Replacing the command bus or its expected-revision port
- Claiming event-sourced or append-only storage for mutable identity rows
- Inferring tenant/workspace scope from an aggregate ID

## Contracts involved

- Records/state: `RevisionedRecord`, `WorkspaceRecord`, explicit `WorkspaceScope`, stale/not-found errors
- Commands/events: repository update is a kernel port used by later command handlers; no new command or event is owned here
- API/schema: stable `STALE_REVISION` and `NOT_FOUND` codes with expected/actual revision details
- Adapter capabilities: one atomic SQLite `UPDATE ... WHERE revision = expected` with real temporary-file tests
- Authority/policy: repository does not authorize; caller supplies explicit scope and later command middleware supplies authority
- Provenance/evidence: returned revision and deterministic timestamp remain part of the typed record; no hidden mutation history is invented

## Prescribed steps

1. Inspect the command-bus expected-revision port, workspace table, ADR-0005, and revision contract.
2. Restate behavior/data/files/tests/stop conditions before editing production code.
3. Add pure revision validation, overflow, stale-error, and immutable next-record helpers.
4. Add a typed revisioned aggregate repository port with explicit scope and no ORM inheritance.
5. Implement workspace rename through an atomic SQLite compare-and-increment update; preserve workspace lifecycle status and do not add transition policy.
6. Add stale, successful increment, not-found, scope, and rollback/no-write tests against real SQLite.
7. Run narrow checks, then the aggregate `pnpm verify` gate.
8. Self-review the diff and complete the handoff with exact evidence and deferred policy questions.

## Required tests

- `advanceRevision` returns a new revision without mutating the previous record and increments exactly once.
- Invalid/zero/overflow revisions fail with typed errors.
- A workspace rename with expected revision `1` commits as revision `2`.
- A second update using stale revision `1` returns `STALE_REVISION` with expected/actual details and leaves the row unchanged.
- A missing or cross-tenant workspace returns `NOT_FOUND` without an update.
- The SQLite update cannot change workspace status or bypass the composite tenant/workspace predicate.
- A failed mutation does not partially update the aggregate.

## Definition of done

- [x] Public revision primitives and repository behavior exist.
- [x] Failure behavior is typed and fail-closed.
- [x] Required tests pass against real SQLite and deterministic pure helpers.
- [x] Invariant evidence is recorded in the handoff and operations guide.
- [x] Documentation is current.
- [x] Only allowed paths are changed.
- [x] Handoff packet is complete.

## Stop conditions

- Atomic compare-and-increment cannot be expressed on the supported SQLite dialect.
- Implementing the helper would require a workspace status transition not specified by the corpus.
- A proposed immutable revision table would overlap a later domain milestone.
- The repository would need ambient scope or an ORM abstraction that hides the SQL predicate.
