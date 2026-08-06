---
id: ADR-0007
title: Bounded role and delegation evaluator
status: accepted
date: 2026-08-05
task: TASK-M1-005
context: [ARC-GOVERNANCE, IMP-CROSS-CONTRACTS, IMP-DATA-MODEL, OQ-005, OQ-008]
---

# ADR-0007: Bounded role and delegation evaluator

## Context

The first authorization evaluator must enforce the governance invariants without silently creating a
general policy language or freezing every role/status taxonomy. Role records currently identify a
versioned role and role assignments bind actors to workspaces; capability details are not yet owned
by the policy registry.

## Decision

- Default to `DENY`; only an explicit matching capability can return `ALLOW`.
- Keep role capabilities as explicit evaluator input (`roleId`, action scopes, object scopes, and a
  numeric risk ceiling) until the policy registry task defines their durable ownership.
- Match action and object scopes exactly, with `*` as the only universal scope. No prefix, regex, or
  transitive pattern language is introduced in this task.
- Treat a role assignment as active only when its timestamps contain the evaluation instant and its
  role status is in the evaluator's configured eligible-status list (default: `active`). This is a
  policy parameter, not a claim that all future role statuses are now defined.
- Treat a delegation grant as one-hop: the grantee must match the request, and the grantor must have
  a direct active role capability for the same action/object. The grant's risk ceiling must be no
  higher than the grantor's capability ceiling and the request risk must fit both ceilings.
- A grant is inactive at or after `expires_at` or `revoked_at`; missing, malformed, or cross-scope
  evidence fails closed.
- The evaluator returns deterministic rule IDs, reasons, and an implementation version. It does not
  issue approvals, inherit policies, or accept model output as authority.

## Alternatives considered

### Open-ended policy expressions

Rejected for M1 because a policy language would resolve precedence, inheritance, and evaluation
independence before `TASK-M1-007` owns those questions.

### Transitive delegation chains

Rejected because recursive authority expansion is difficult to bound and audit. A later decision can
add explicit chain depth and cycle rules if evidence requires it.

### Role names as implicit capabilities

Rejected because a role label is not an auditable action/object/risk contract. Capabilities remain an
explicit versioned input until policy snapshots exist.

## Consequences

- The evaluator is deterministic, small, and usable as the command-bus authorizer port.
- A role can be configured with multiple exact scopes without changing identity tables.
- The first implementation cannot express policy inheritance, approvals, or multi-hop delegation;
  those remain visible future work rather than hidden behavior.
- Eligible role statuses and scope matching can be changed through a later policy decision without
  rewriting historical evaluator results.

## Reconsider when

- `TASK-M1-007` establishes policy definitions/snapshots and precedence.
- A real use case requires bounded delegation chains, richer object hierarchies, or approval-aware
  decisions.
- Evaluator independence evidence (`OQ-005`) requires a second implementation or human review.

## Verification

`TASK-M1-005` must prove default deny, direct role allow, temporal assignment checks, one-hop
delegation ceilings, wrong-scope rejection, and composite SQLite grant ownership.
