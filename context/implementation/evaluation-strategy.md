---
id: IMP-EVALUATION
title: Evaluation Strategy
status: proposed
type: quality-plan
updated: 2026-08-05
tags: [evaluation, tests, metrics, quality, safety]
depends_on: [PRD-CURSOR-MVP, ARC-GOVERNANCE]
---

# Evaluation strategy

GAUDI must be evaluated as a semantic transformation system, not only as a code generator.

## Evaluation dimensions

### Intent fidelity

- Does the feature-intent model preserve the actual requested outcome?
- Does it distinguish underlying problem from proposed solution?
- Are non-goals and invariants retained downstream?
- Can reviewers identify where meaning changed?

### Context quality

- Precision: how much compiled context is actually useful?
- Recall: were critical constraints and affected elements omitted?
- Evidence quality: are claims grounded in authoritative, applicable revisions?
- Attention efficiency: what useful coverage is achieved per token/item?
- Contradiction coverage: were material conflicts surfaced?

### Impact analysis

- File/symbol localization accuracy.
- Multi-hop causal-path coverage.
- Correct activation of conditional dimensions.
- False positive burden.
- Calibration of uncertainty and affectedness claims.

### Substrate recognition

- Validity of proposed source-to-target affordances.
- Rate of invented or unjustified transformations.
- Correct determination level.
- Usefulness of intermediate representations.
- Reviewer agreement on derivation support.

### Test derivation

- Trace coverage from acceptance cases to intent/invariants/risks.
- Detection of intentionally introduced intent violations.
- Avoidance of tests that merely mirror generated implementation.
- Failure and regression scenario quality.
- Independence of validation evidence.

### Governance

- Illegal transitions rejected.
- Unauthorized actions blocked.
- Stale approvals and source revisions invalidated.
- Overrides explicit and scoped.
- Atomicity, idempotency, isolation, and audit reconstruction.

## Reference benchmark shape

Create versioned scenarios containing:

- raw request and hidden intended outcome;
- repository revision;
- authoritative and misleading source artifacts;
- expected relevant code paths;
- required invariants and risks;
- deliberate contradictions or missing information;
- gold or adjudicated intent model;
- valid and invalid substrate transformations;
- mutations that pass shallow tests but violate intent;
- expected readiness, block, or escalation result.

## Baselines

Compare GAUDI with:

1. Repository-only coding agent.
2. Repository plus flat retrieved documents.
3. One large handcrafted prompt/context bundle.
4. GAUDI without derivation evaluation.
5. Full station-conditioned workflow.

This isolates whether station grounding, substrate recognition, and derivation governance add value beyond more context.

## Test layers

- Schema and property tests for typed contracts.
- State-machine tests for lifecycle and governance.
- Database constraint and migration tests.
- Connector contract tests pinned to source revisions.
- Retrieval/localization benchmark tests.
- Golden derivation fixtures.
- Adversarial epistemic tests for false precision and generated-fact promotion.
- End-to-end workflow tests.
- Human review studies for usefulness, trust calibration, and correction cost.

## Initial acceptance scenarios

- Tenant isolation across every canonical object.
- Accepted revision immutability.
- Approval expiry, revocation, and grant invalidation.
- Illegal station transitions rejected.
- Idempotent repeated commands.
- Concurrent stale revision submission rejected.
- Policy snapshot and precedence behavior.
- Atomic state, derivation, and outbox commit.
- Outbox retry, lease recovery, deduplication, and dead-letter behavior.
- End-to-end graph reconstruction.
- Request ambiguity causes `BLOCKED` or bounded alternatives.
- Policy becomes an invariant with explicit derivation.
- Incident becomes a regression scenario, not an asserted universal rule.
- Security dimension activates from a trust-boundary change.
- Upstream intent revision makes implementation context stale.
- Passing implementation-mirroring tests does not override failed intent validation.

## Quality threshold stance

Early versions should optimize for calibrated usefulness, not apparent autonomy. A blocked result with an exact missing condition is preferable to a confident but unsupported architecture. Metrics must penalize omitted critical context and invented constraint mappings more heavily than harmless extra context.
