---
id: ADR-0008
title: Bounded policy registry and immutable snapshots
status: accepted
date: 2026-08-05
task: TASK-M1-007
context: [DEC-006, DEC-007, DEC-011, DEC-016, DEC-017, DEC-018, ARC-GOVERNANCE, IMP-DATA-MODEL, IMP-QUALITY]
---

# ADR-0008: Bounded policy registry and immutable snapshots

## Context

The governance kernel needs reproducible policy input for authorization and evaluator decisions. A
policy registry must preserve tenant isolation, definition versions, scope precedence, and the exact
inputs used by a snapshot without becoming an unbounded policy programming language. The architecture
requires broader tenant policy to flow into narrower workspace policy; narrower configuration may
tighten constraints, while loosening requires an explicit delegated override with rationale, scope,
approver, expiry, and audit evidence.

## Decision

- Store policy definitions as immutable, tenant-scoped records keyed by scope (`tenant` or
  `workspace`), policy type, and positive version. A new version is a new row; applied definitions are
  never updated in place.
- Assemble a workspace snapshot from the highest active version of each policy type at each scope.
  Tenant definitions have precedence `0`; workspace definitions have precedence `1`. Both selected
  records remain in the snapshot item list so the source and precedence are reconstructable.
- Do not interpret policy JSON in the kernel. A versioned, inspectable `PolicyTighteningEvaluator`
  compares a broader definition with a narrower definition and returns `equal`, `tightens`,
  `loosens`, or `incomparable`. Only `equal` and `tightens` are accepted without an override.
- A `loosens` or `incomparable` result is blocked unless a matching `PolicyOverrideRecord` names the
  exact tenant, workspace, policy type, broader and narrower definition IDs, rationale, approver,
  expiry, and evidence reference. An injected authorizer must return `ALLOW` at assembly time; the
  override is persisted and linked to the snapshot item.
- Snapshot and override rows are immutable. Snapshot content hashes include selected definition
  content hashes, scope/version metadata, precedence, and override records.

## Alternatives considered

### General policy expression language in M1

Rejected because it would silently decide syntax, inheritance, evaluation order, and evaluator
independence before evidence exists. Domain policy semantics remain behind the evaluator contract.

### Workspace replacement of tenant policy

Rejected because it would permit a narrower scope to weaken a broader constraint without an explicit,
auditable authority decision.

### Mutable current policy rows

Rejected because an authorization result must be reproducible against the exact policy versions used;
new definitions and snapshots provide immutable history instead.

### Override as an unlinked boolean flag

Rejected because a loosening needs rationale, scope, approver, expiry, and audit linkage, not an
uninspectable bypass.

## Consequences

- Policy assembly is deterministic and replayable without making the registry an evaluator.
- A policy type with domain-specific semantics must provide a compatible tightening evaluator.
- Missing, malformed, incomparable, expired, or unauthorized policy evidence blocks snapshot creation.
- Future policy commands and events can use the kernel ports without changing snapshot meaning.

## Reconsider when

- A measured use case establishes a shared policy representation and independent evaluator protocol.
- A later task resolves privacy projection, correction semantics, or broader policy inheritance.
- Policy volume or deployment scale requires a different canonical store while preserving exact snapshot
  and tenant-isolation guarantees.

## Verification

`TASK-M1-007` must prove deterministic active-version selection, tenant/workspace precedence,
tightening-only admission, authorized override expiry and scope, immutable records, content hashes, and
rollback of failed snapshot writes against real SQLite.
