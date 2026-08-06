---
id: ADR-0010
title: Auditable command policy inputs
status: accepted
date: 2026-08-06
task: TASK-M1-011
context: [DEC-006, DEC-011, DEC-016, DEC-019, DEC-020, ARC-GOVERNANCE, ARC-RUNTIME, IMP-CROSS-CONTRACTS, IMP-DATA-MODEL, IMP-API-EVENTS, IMP-QUALITY]
---

# ADR-0010: Auditable command policy inputs

## Context

M1 stores immutable policy definitions and assembled workspace snapshots, and authorization returns
the snapshot ID used by its decision. A command receipt currently stores the committed result as
JSON, but the result did not yet retain that ID. Without the linkage, an audit query cannot tell
which policy snapshot authorized a historical command and must not guess from the workspace's
current policy.

## Decision

- Add an additive `policySnapshotId?: GaudiId | null` field to `CommandExecutionResult`.
- The command bus writes the authorizer's snapshot ID into every new committed result, including an
  explicit `null` when the authorizer did not bind one. Idempotent replays return the stored result
  unchanged.
- Keep the field optional at the TypeScript/API boundary so receipts written before this decision
  remain readable. Audit reconstruction classifies an absent field as
  `POLICY_SNAPSHOT_NOT_RECORDED`, a present `null` as `POLICY_SNAPSHOT_NOT_BOUND`, and a reference
  that cannot be loaded in scope as `POLICY_SNAPSHOT_NOT_FOUND`.
- Audit reconstruction loads only the referenced immutable snapshot; it never selects the latest
  snapshot, mutates policy rows, or re-runs authorization/evaluators.

## Alternatives considered

### Re-run authorization during audit

Rejected because policy, grants, clocks, and evaluator implementations may have changed; replay
would produce a current decision rather than reconstructing committed history.

### Infer the snapshot from the current workspace

Rejected because a current snapshot is not evidence of the historical policy input and would conceal
staleness or policy replacement.

### Add a separate mutable audit table

Rejected for M1 because the command result is already atomically persisted with the receipt. A JSON
reference is the smallest compatible extension and does not duplicate canonical state.

## Consequences

Historical commands created after this task are directly addressable to immutable policy evidence.
Older receipts remain queryable but visibly incomplete. The reference does not answer open questions
about evaluator independence, privacy projections, staleness propagation, or model/prompt
reproducibility.

## Reconsider when

- A versioned command-result schema requires a new API version rather than additive optional fields.
- Policy snapshots move to another canonical store while preserving immutable IDs and tenant scope.
- `OQ-005`, `OQ-007`, `OQ-012`, or `OQ-013` establishes additional audit dimensions.

## Verification

`TASK-M1-011` proves that new command results retain the authorizer's snapshot ID, old receipts are
classified without rewriting, exact snapshots load only within scope, and missing/unbound evidence
is returned as a deterministic finding.
