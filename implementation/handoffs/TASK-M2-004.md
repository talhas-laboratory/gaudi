# Implementation handoff

## Identity

- Task ID: `TASK-M2-004`
- Candidate revision/commit: `0559ab5` (`Implement M2 claim commands`)
- Base revision: `c59ede1` (M2-003 verification handoff)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: provider-neutral `ProposeClaim`, `ValidateClaim`, `DisputeClaim`, and
  `SupersedeClaim` command contracts plus an injected authorizer boundary; SQLite execution creates
  immutable successor claim IDs, preserves revision lineage with explicit relations, and atomically
  publishes the claim event, outbox message, and generic command receipt.
- Behavior deliberately not implemented: HTTP/API routes, generic command-bus registration, source
  connectors/indexers, graph-wide invalidation, authority or promotion thresholds, policy-language
  interpretation, privacy projection, uncertainty UX, reproducibility retention, benchmark
  semantics, or any resolution of `OQ-006`, `OQ-007`, `OQ-012`, `OQ-013`, `OQ-014`, or `OQ-016`.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/workspace/src/claim-commands.ts`, `packages/workspace/src/index.ts` | Adds typed claim command unions, metadata, authorization decisions, result/service port, and validation/conflict/authorization errors | Provider-neutral command boundary; no default allow; command, actor, scope, event, outbox, and policy-snapshot linkage remain explicit |
| `packages/adapters/persistence-sqlite/src/world-model-repository.ts` | Exposes transaction-aware claim read/register/provenance/relation helpers while preserving public scoped repository methods | Claim/provenance/relation writes participate in the caller's transaction without weakening immutable or scoped persistence checks |
| `packages/adapters/persistence-sqlite/src/claim-command-repository.ts`, `packages/adapters/persistence-sqlite/src/index.ts` | Implements authorization, input validation, expected revisions, semantic continuity, successor numbering, relations, idempotency, events, outbox, and receipts | Only `ALLOW` proceeds; stale/foreign/conflicting commands fail closed; all command state and publication artifacts commit atomically |
| `tests/claim-commands.test.ts` | Adds real file-backed SQLite tests for proposal, validation, dispute, supersession, authorization outcomes, stale revisions, idempotency, scope isolation, immutable history, and rollback | Executable scenario-to-invariant evidence for the four command paths and atomicity boundary |
| `docs/operations/sqlite-migrations.md`, `implementation/reference/traceability-matrix.md` | Documents the command boundary and maps governed claim transitions to operational/invariant evidence | Operational grounding records successor lineage, injected authorization, atomic event/outbox/receipt behavior, and deferred open questions |
| `implementation/task-packets/TASK-M2-004.md`, `implementation/taskboard.yaml` | Marks the bounded task complete | One-task execution remains machine-checkable and the next task can consume a completed handoff |

## Data/API/event impact

- Migrations: none. M2-003's immutable `claims`, `claim_provenance`, and `claim_relations` tables
  represent command successors; no new claim table or migration is required.
- Schema changes: additive provider-neutral workspace exports and SQLite adapter service; no HTTP
  route or generated wire schema is introduced.
- Commands/events: the service accepts four claim commands and emits one corresponding past-tense
  event (`ClaimProposed`, `ClaimValidated`, `ClaimDisputed`, or `ClaimSuperseded`) plus one outbox
  message. A generic `command_receipts` row stores the committed result and canonical payload hash.
- Compatibility consequence: existing M1/M2 repositories and event/outbox contracts remain intact.
  Validation/dispute require semantic continuity; supersession explicitly permits a changed semantic
  successor. All successor transitions retain the original claim and expose a `supersedes` relation;
  disputes additionally expose `disputes`.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm exec vitest run --config vitest.config.mjs tests/claim-commands.test.ts` | passed (5 tests) | Proposal, validation, dispute, supersession, authorization, stale-revision, idempotency, scope, immutability, and rollback scenarios |
| `pnpm verify` | passed | Format, lint, typecheck, architecture, fixture, generated, docs, taskboard, 5 contract tests, and 22 Vitest files / 104 tests |

## Invariant evidence

- Authorization and epistemic boundary -> the service invokes the injected authorizer for every
  command and rejects `DENY`/`REQUIRE_APPROVAL` before any write; validation/dispute require explicit
  `validated`/`disputed` lifecycle and epistemic values while preserving caller-supplied provenance.
- Immutable revision lineage -> validation, dispute, and supersession insert a new claim ID at
  `target.revision + 1`, add a visible `supersedes` relation, and leave the target row unchanged;
  the tests also attempt direct history mutation.
- Disagreement preservation -> dispute inserts a distinct successor and `disputes` relation to an
  in-scope comparison claim; both original claims remain queryable and the relation IDs are returned.
- Provenance and semantic continuity -> the world-model repository enforces exact source-revision
  provenance for non-assumed claims; validation/dispute compare subject, predicate, value,
  determination, confidence, applicability, temporal bounds, and observation time before insertion.
- Scope and concurrency -> tenant/workspace-scoped reads reject foreign targets/comparison claims,
  expected-revision mismatches produce no writes, and composite world-model checks protect referenced
  entities/provenance.
- Transactional publication and idempotency -> event, outbox, receipt, claim, provenance, and
  relation writes share one SQLite transaction; an injected publication conflict rolls all rows back,
  exact replay returns the stored result, and a changed payload conflicts.
- Open questions remain open -> authorization is an injected decision with retained evaluator/policy
  metadata; no promotion threshold, authority taxonomy, invalidation breadth, privacy projection,
  uncertainty, reproducibility, or benchmark semantics are selected.

## Decisions and assumptions

- New architectural decision: none. This task applies the accepted incremental-ontology and
  server-side-acceptance boundaries using existing immutable claim IDs plus explicit relations.
- Assumption: a semantic revision must be represented as a new immutable row because M2-003's claim
  primary key is the version identity; `revision` is incremented once and the relation preserves
  logical lineage.
- Assumption: event/outbox/receipt IDs are supplied in command metadata so publication is deterministic
  and conflicts are visible instead of silently deduplicated.
- Open questions encountered: `OQ-006`, `OQ-007`, `OQ-012`, `OQ-013`, `OQ-014`, and `OQ-016` remain
  explicitly deferred.

## Known limitations and risks

- The adapter is a SQLite implementation of a provider-neutral service port; transport registration
  and HTTP command routes belong to later tasks.
- The service checks semantic continuity for validation/dispute but does not infer truth or select an
  authority policy; those decisions remain in the injected authorizer and later governance layers.
- SQLite event/outbox publication is at-least-once as defined by the kernel; consumers still need
  idempotency, and graph-wide staleness traversal is not included.

## Review guidance

- Highest-risk code paths: transaction-aware world-model helpers, successor revision/relation ordering,
  event/outbox/receipt publication, and replay/conflict handling.
- Suggested reviewer jurisdiction: expected-revision race behavior, semantic continuity comparison,
  composite scope/provenance enforcement, canonical payload hashing, event aggregate identity, and
  rollback behavior when relation/event/outbox/receipt IDs conflict.
- Exact scenarios to challenge: replay after an authorizer change, changed payload with the same scoped
  idempotency key, foreign comparison claim, validation semantic drift, duplicate relation ID, stale
  target after a prior successor, direct update/delete of history, and event/outbox conflict rollback.

## Interruption details

Not applicable; task completed.
