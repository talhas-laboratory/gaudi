---
id: ADR-0009
title: Versioned composable kernel evaluators
status: accepted
date: 2026-08-05
task: TASK-M1-009
context: [DEC-006, DEC-007, DEC-009, DEC-011, DEC-016, DEC-017, DEC-018, DEC-019, ARC-GOVERNANCE, IMP-CROSS-CONTRACTS, IMP-QUALITY, OQ-005]
---

# ADR-0009: Versioned composable kernel evaluators

## Context

The governance kernel needs a small, inspectable way to judge whether a bounded transition or
output satisfies its current predicates. Evaluators will later be used by mission, gate, review,
and verification code, so their result must preserve the exact decision, rule IDs, reasons,
evidence references, implementation version, policy snapshot, and evaluation instant. The first
slice must remain independent of persistence, model providers, and a future policy language.

The evaluator result is not an authorization result. Authorization remains the authority boundary
with `ALLOW`, `DENY`, and `REQUIRE_APPROVAL`; an evaluator cannot grant authority by returning a
passing result.

## Decision

- Define a JSON-Schema-first result with schema version `1` and the explicit decisions `PASS`,
  `FAIL`, `UNKNOWN`, and `BLOCKED`. Every result carries non-empty rule IDs and reasons, ordered
  evidence references, an evaluator implementation version, a nullable policy snapshot ID, and a
  canonical UTC evaluation timestamp.
- Keep evaluator implementations code-defined and versioned behind a provider-neutral
  `KernelEvaluator<TInput>` port. Runtime validation rejects unknown fields, malformed metadata,
  duplicate rule/evidence IDs, evaluator-version mismatches, and results that do not match the
  evaluation context.
- Provide deterministic composition primitives `all`, `any`, and `atLeast`. Child evaluators are
  non-empty and uniquely identified. Composition preserves first-seen rule IDs, reasons, and
  evidence references. `all` and `any` use conservative precedence; `atLeast` counts only known
  passes, treats unknowns as possible passes, and never treats a blocked child as a pass.
- Require every child result in one composition to use the same policy snapshot and evaluation
  instant as the parent context. A mismatch is a visible conflict, not a silently merged result.
- Seed `StartRunEvaluator` and `AcceptMissionEvaluator` with the same four governance predicates:
  active workspace, mapped authority outcome, current target revision, and an approved,
  unexpired, unrevoked approval for the exact tenant/workspace/target/revision. These predicates
  are pure and consume already-scoped evidence.
- Preserve evaluator independence as open question `OQ-005`. This ADR does not select a second
  model, deterministic tool, human reviewer, or independence threshold.

### Composition truth table

For `all`, the result is `BLOCKED` if any child is blocked, otherwise `FAIL` if any child fails,
otherwise `UNKNOWN` if any child is unknown, otherwise `PASS`. For `any`, a known `PASS` wins;
without one, `BLOCKED` wins over `UNKNOWN`, and `FAIL` is returned only when every child fails.
For `atLeast(n)`, a known pass count reaching `n` returns `PASS`; if the threshold is impossible,
the result is `BLOCKED` when blocked evidence exists and otherwise `FAIL`; when the threshold is
still possible, the result is `BLOCKED` if a child is blocked and otherwise `UNKNOWN`.

## Alternatives considered

### Authorization values reused as evaluator values

Rejected because authority and predicate evaluation answer different questions. Reusing the values
would make a passing content check look like permission to mutate governed state.

### Empty or duplicate compositions allowed

Rejected because an empty `all` could accidentally allow a transition and duplicate child IDs would
make provenance and version inspection ambiguous. Composition construction fails validation instead.

### Model-generated evaluator result accepted directly

Rejected by `DEC-007`, `BND-008`, and the governance trust boundary. Model output may be an input or
candidate evidence, but the kernel accepts only the typed result contract from a registered,
versioned implementation.

### Snapshot conflicts silently resolved by the parent

Rejected because combining evidence evaluated under different policy snapshots is not replayable.
The parent fails visibly with a conflict.

## Consequences

- Later gate and acceptance tasks can compose deterministic kernel predicates without changing the
  result wire shape.
- Result provenance is compact and explicit; hidden reasoning is not persisted or exposed.
- Domain-specific semantic evaluators, asynchronous adapters, evaluator registries, and persisted
  evaluation records remain later work.
- The seed evaluators are conservative and may return `UNKNOWN` or `BLOCKED` when evidence is
  unavailable; later tasks may add predicates without changing composition semantics.

## Reconsider when

- `OQ-005` establishes an independent-verification protocol or evidence standard.
- A later task needs asynchronous evaluator execution, evaluator selection from policy snapshots,
  or domain-specific result dimensions that cannot fit this versioned envelope.
- Measured scale requires persisted evaluation projections while preserving immutable inputs and
  context matching.

## Verification

`TASK-M1-009` must prove schema validation, immutable result construction, conservative composition
truth tables, deterministic provenance aggregation, snapshot/timestamp conflict detection, typed
exception handling, exact seed approval/revision checks, and cross-tenant scope rejection.
