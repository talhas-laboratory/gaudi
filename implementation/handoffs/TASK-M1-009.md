# Implementation handoff

## Identity

- Task ID: `TASK-M1-009`
- Candidate revision/commit: local M1-009 implementation commit in the stacked draft PR
- Base revision: `83bf4b9` (M1-008 transactional events/outbox; published as draft PR #16)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: a JSON-Schema-first, versioned evaluator result; runtime result/context validation; typed evaluator failures; deterministic `all`, `any`, and `atLeast` composition; and pure `StartRunEvaluator`/`AcceptMissionEvaluator` seed predicates for workspace state, authority, target revision, and exact current approvals.
- Behavior deliberately not implemented: persisted evaluation/gate rows, API/CLI handlers, asynchronous worker orchestration, evaluator selection from policy configuration, provider/model adapters, domain semantics beyond the M1 seed, or independent verification selection.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/contracts/src/schema/evaluation.ts` | Adds `EvaluationDecisionSchema` and `EvaluationResultSchema` version 1 | JSON-Schema-first `PASS`/`FAIL`/`UNKNOWN`/`BLOCKED` result with explicit metadata |
| `packages/contracts/src/index.ts` | Exports evaluator schemas and static types | consumers use the public contract boundary |
| `packages/contracts/src/schema/registry.ts` | Registers `evaluation-result` | generated schema catalog includes the new contract |
| `packages/contracts/schemas/evaluation-result.schema.json` | Generated result schema artifact | checked-in wire/schema evidence |
| `packages/contracts/schemas/schema-hash-fixture.json` | Adds deterministic schema hash entry | generated artifacts remain reproducible |
| `packages/contracts/test/contracts.test.mjs` | Valid/invalid result schema coverage | unknown fields and empty rule IDs are rejected |
| `packages/kernel/src/evaluator.ts` | Evaluator port, immutable result construction, validation, typed failures, composition, and seed evaluators | code-defined/versioned evaluators; visible conflicts and failures; no authority substitution |
| `packages/kernel/src/index.ts` | Public evaluator exports | kernel consumers use a stable modular port |
| `tests/evaluator.test.ts` | Composition truth tables, provenance aggregation, errors, scope, approval/revision, and seed behavior | executable evidence for M1-009 invariants |
| `docs/adr/0009-versioned-composable-kernel-evaluators.md` | Records bounded evaluator/composition semantics | prevents hidden policy or independence assumptions |
| `docs/adr/README.md` | Indexes ADR-0009 | decision discoverability |
| `context/decisions/decision-log.md` | Adds accepted DEC-020 | canonical intent matches implementation |
| `context/catalog.yaml` | Adds DEC-020 to accepted decisions | machine-readable grounding index |
| `implementation/reference/traceability-matrix.md` | Maps DEC-020/ADR-0009 to M1-009 and later gate tasks | invariant routing to tests |
| `implementation/task-packets/TASK-M1-009.md` | Bounded worker instructions and stop conditions | one-task scope and open-question boundary |
| `implementation/handoffs/TASK-M1-009.md` | This handoff | review and continuation context |
| `implementation/taskboard.yaml` | Marks only M1-009 `done` | ordered execution accounting |

## Data/API/event impact

- Migrations: none.
- Schema changes: adds the `evaluation-result` contract and generated artifact; no existing wire schema changes.
- Commands/events: none; later `AcceptMission`, `StartRun`, and gate commands can consume the kernel port without changing this result shape.
- Compatibility consequence: evaluator decisions are intentionally not authorization decisions. Callers must still enforce the authority result and exact policy snapshot context.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm exec vitest run --config vitest.config.mjs tests/evaluator.test.ts` | passed (1 file, 7 tests) | result validation, composition, errors, scope, and seed predicates |
| `pnpm test:contracts` | passed (5 tests) | generated result schema and contract fixture |
| `pnpm verify` | passed (14 files, 60 tests) | formatting, lint, typecheck, architecture, fixture, generated, docs, taskboard, and aggregate tests |

## Invariant evidence

- Versioned result shape -> evaluator tests validate schema version, required metadata, unknown-field rejection, evaluator version matching, immutable arrays, duplicate rule/evidence rejection, and context timestamp/snapshot conflicts.
- Conservative composition -> `all`, `any`, and `atLeast` truth-table tests cover pass/fail/unknown/blocked outcomes, thresholds, empty compositions, duplicate child IDs, and stable first-seen provenance aggregation.
- Fail visibly -> thrown child errors become `EVALUATION_FAILED` without exposing the raw error; snapshot conflicts become `CONFLICTED`.
- Authority separation -> seed tests map `ALLOW` to `PASS`, `DENY` to `FAIL`, and `REQUIRE_APPROVAL` to `BLOCKED`; no evaluator grants permission.
- Exact scope -> seed tests reject mismatched tenant/workspace input with `TENANT_SCOPE_VIOLATION`; mismatched approval records cannot satisfy the exact target.
- Exact revision/approval -> stale, missing, pending, expired, revoked, and wrong-revision approvals block or fail; only active/current/exact approved evidence passes.
- Epistemic visibility -> unavailable current revision returns `UNKNOWN` at the predicate level; composition does not silently promote it to pass.
- Purity -> seed input is deep-compared before and after evaluation.

## Decisions and assumptions

- New architectural decision: `DEC-020` / `ADR-0009` establishes the versioned result envelope and deterministic composition semantics.
- Assumptions: composition requires at least one uniquely identified child; blocked dominates unknown when a result cannot be safely established; an approved approval is current only strictly before expiry/revocation; rule and evidence references are first-seen de-duplicated while reasons are first-seen de-duplicated for stable output.
- Open questions encountered: `OQ-005` evaluator independence remains open; this task does not select a second evaluator, human reviewer, or independence threshold. `OQ-006`, `OQ-007`, `OQ-012`, and `OQ-013` remain deferred.

## Known limitations and risks

- The kernel evaluator port is synchronous and in-process. Async provider adapters and persisted evaluation projections belong to later bounded tasks.
- Seed evaluators consume caller-supplied, already-scoped records; they do not query repositories or materialize approval expiry.
- `StartRunEvaluator` and `AcceptMissionEvaluator` intentionally share the M1 governance predicates. Later domain-specific predicates can be composed without changing the result envelope.
- Result evidence references are compact strings; structured provenance/artifact links belong to M2–M6 records.

## Review guidance

- Highest-risk code paths: result validation/context matching, `atLeast` threshold semantics, and exact approval applicability at timestamp boundaries.
- Suggested reviewer jurisdiction: governance semantics and typed-contract review.
- Exact scenarios to challenge: policy snapshot `null` versus non-null conflicts, expiry/revocation at equality with `evaluatedAt`, cross-tenant approval lists mixed with valid evidence, blocked versus unknown precedence, duplicate child evaluator identity, and custom evaluator exceptions containing sensitive text.

## Interruption details

Not applicable; task completed.
