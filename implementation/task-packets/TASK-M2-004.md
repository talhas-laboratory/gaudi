# Task packet: `TASK-M2-004`

## Identity

- Milestone: M2 — Workspace genesis and evidence model
- Objective: implement governed `ProposeClaim`, `ValidateClaim`, `DisputeClaim`, and `SupersedeClaim` commands with immutable successor revisions and atomic event/outbox/receipt publication.
- Repository revision: `c59ede1` (M2-003 verification handoff)
- Assigned role: claim-command implementer
- Status: `COMPLETED`

## Prerequisites

- Required task IDs: `TASK-M1-001` through `TASK-M1-012`, `TASK-M2-001`, `TASK-M2-002`, `TASK-M2-003`
- Required contracts: `IMP-CROSS-CONTRACTS` command/revision/provenance/epistemic/transaction contracts, `IMP-DATA-MODEL` claim and claim-relation rows, `IMP-API-EVENTS` command/event/idempotency boundary, `DEC-006` typed relational storage, `DEC-007` epistemic separation, `DEC-010` incremental ontology, `DEC-011` server-side acceptance, and `ARC-GOVERNANCE` knowledge-promotion boundary
- Required commands that must already pass: `pnpm verify` on the M2-003 base

## Canonical grounding

- Context IDs: `CTX-PRINCIPLES`, `CTX-VOCABULARY`, `ARC-GOVERNANCE`, `ARC-RUNTIME`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-API-EVENTS`, `IMP-QUALITY`
- Decision IDs: `DEC-005`, `DEC-006`, `DEC-007`, `DEC-010`, `DEC-011`, `DEC-017`
- Invariant IDs: candidates retain epistemic type and provenance; only an injected authorized policy may validate/dispute/supersede; accepted semantic content is immutable; revisions increment exactly once; old and new versions remain reconstructable; disagreement and supersession relations remain visible; command state, event, outbox, and receipt commit atomically; tenant/workspace scope fails closed.
- Open questions that must remain open: `OQ-006`, `OQ-007`, `OQ-012`, `OQ-013`, `OQ-014`, and `OQ-016`. This task does not choose promotion thresholds, graph-wide invalidation, privacy projection, reproducibility retention, uncertainty UX, or benchmark semantics.

## Scope

### Allowed paths

- `packages/workspace/src/claim-commands.ts` and `packages/workspace/src/index.ts`
- `packages/adapters/persistence-sqlite/src/world-model-repository.ts`, `claim-command-repository.ts`, and `index.ts`
- New tests under `tests/claim-commands.test.ts`
- `docs/operations/sqlite-migrations.md` and invariant traceability/evaluation docs when command behavior changes a prior statement
- `implementation/task-packets/TASK-M2-004.md`, `implementation/handoffs/TASK-M2-004.md`, and `implementation/taskboard.yaml`

### Forbidden paths

- New HTTP/API routes, source connectors, Git/TypeScript indexers, model assembly, M3–M8 behavior, or a new generic policy language
- Mutating an existing claim/provenance/relation row, deleting history, bypassing the injected authorizer, or treating a model response as authority
- Selecting knowledge-promotion thresholds, graph-wide staleness rules, privacy projection, uncertainty presentation, or evaluator independence
- Adding a new claim table when existing immutable claim rows plus successor IDs and explicit relations satisfy the command boundary

## Non-goals

- This task does not decide whether a claim is true or define who is authoritative; callers provide an authorizer implementation and policy snapshot metadata.
- This task does not expose API routes or integrate the generic command bus transport. It provides a provider-neutral command port and a SQLite implementation that honors the same envelope, idempotency, event, outbox, and receipt contracts.
- A semantic revision is represented by a new immutable claim row with `revision = prior.revision + 1`; a `supersedes` relation preserves logical lineage because the M2-003 schema intentionally has immutable version IDs rather than an in-place aggregate update.

## Contracts involved

- Records/state: command unions, authorization decision, command result, immutable successor `ClaimRecord`, copied/explicit provenance, and `ClaimRelationRecord`.
- Commands/events: `ProposeClaim`, `ValidateClaim`, `DisputeClaim`, `SupersedeClaim`; corresponding `ClaimProposed`, `ClaimValidated`, `ClaimDisputed`, and `ClaimSuperseded` events plus one outbox message per command.
- Authority: all commands call an injected authorizer; `DENY` and `REQUIRE_APPROVAL` fail before writes. No default allow path exists in the command service.
- Persistence: one SQLite transaction performs idempotency recheck, claim/relation writes, event/outbox writes, and command receipt persistence.

## Prescribed steps

1. Define provider-neutral claim command inputs, metadata, authorization decision, result, service port, and typed command errors. Keep successor content explicit and require IDs for relations/events/outbox.
2. Expose transaction-aware world-model mutation/read helpers without weakening the public scoped immutable registry boundary.
3. Implement SQLite command execution with injected authorization, expected-revision checks, semantic continuity checks for validation/dispute, successor revision numbering, visible relations, deterministic events/outbox, and idempotent receipts.
4. Ensure failed relation/event/outbox/receipt writes roll back every claim/provenance/relation row in the same transaction.
5. Add real SQLite tests for all four commands, authorization outcomes, stale revisions, semantic continuity, provenance, relation visibility, tenant isolation, idempotency, event/outbox/receipt atomicity, and immutable history.
6. Run the focused suite, then aggregate `pnpm verify`; update taskboard/handoff and commit this task.

## Required tests

- Proposal accepts a candidate only with lifecycle status `proposed`, preserves its supplied epistemic/determination/provenance envelope, and emits one event/outbox/receipt atomically.
- Validation requires authorizer `ALLOW`, expected target revision, validated status/epistemic type, exact semantic continuity, evidence provenance, a new claim ID at revision `prior + 1`, and a visible `supersedes` relation; old content remains unchanged.
- Dispute requires authorization and a distinct in-scope comparison claim, creates a disputed successor plus `supersedes` and `disputes` relations, and leaves both prior claims unchanged.
- Supersession creates a new explicit successor revision and `supersedes` relation without rewriting the target; conflicting duplicate relations fail atomically.
- `DENY` and `REQUIRE_APPROVAL` write no claim, relation, event, outbox, or receipt; stale expected revisions write nothing.
- Replaying an idempotency key returns the committed result; reusing it with a different command/payload returns `IDEMPOTENCY_CONFLICT`.
- Foreign target/comparison/entity/provenance references fail closed; all command-generated records and events remain tenant/workspace scoped.
- Injected event/outbox/receipt conflicts roll back successor claims and relations; direct update/delete of command-created history remains blocked.

## Definition of done

- [x] Claim command contracts and authorizer boundary are provider-neutral and exported publicly.
- [x] SQLite command implementation enforces authorization, revisions, provenance, scope, idempotency, immutable successor history, and atomic event/outbox/receipt writes.
- [x] Required tests and aggregate verification pass.
- [x] Scenario-to-invariant evidence is recorded in the handoff.
- [x] Only allowed paths changed and the task is marked done.
- [x] The task is committed with a clean worktree.

## Stop conditions

- Command behavior requires selecting a promotion threshold or authority taxonomy rather than consuming an injected authorizer.
- Existing immutable IDs cannot represent successor lineage without a schema decision beyond this task.
- Atomic receipt/event/outbox behavior would require changing the generic command-bus transaction contract outside the allowed paths.
