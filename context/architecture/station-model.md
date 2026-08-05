---
id: ARC-STATION
title: Station Model
status: accepted
type: architecture
updated: 2026-08-05
tags: [station, constitution, perception, authority, lifecycle]
depends_on: [CTX-VOCABULARY, CTX-PRINCIPLES]
---

# Station model

## Three levels

### Station type

A reusable cognitive blueprint such as request interpretation, feature-intent definition, codebase-impact analysis, implementation planning, acceptance-test derivation, or change validation.

It defines a family of transformations independent of one project.

### Station configuration

Adapts a type to an organization, repository, project, regulatory setting, or methodology. Configuration may narrow authority, add dimensions, bind operator implementations, introduce organization-specific policies, or specialize output schemas. Configuration must not loosen inherited governance without delegated authority.

### Station instance

A live execution bound to a specific mission or task. It contains the active goal, actor, source scope, local state, retrieved and derived context, unresolved information needs, assumptions, intermediate representations, evaluator results, approvals, and handoff status.

## Station constitution

Every station must declare:

```yaml
identity:
  type: codebase_impact_analysis
  version: 1

purpose:
  goal: determine_system_change_required_by_feature_intent
  preserves: [feature_intent, declared_invariants]

target:
  representation: change_impact_model
  required_fields: [affected_elements, causal_paths, risks, unknowns]

perception:
  native_dimensions: [domain_entities, dependencies, data_flow, ownership]
  conditional_dimensions: [security, migration, regulation, performance]
  unsupported_dimensions: [legal_judgment]
  activation_rules: []

context_contract:
  required: []
  optional: []
  excluded: []
  retrieval_budget: {}

substrate_affordances: []

operators:
  allowed_families: [retrieve, align, decompose, constrain, verify]
  required_implementations: []

epistemic_policy:
  permitted_claim_types: [observed, inferred, assumed, generated]
  prohibited: [unsupported_exactness, silent_truth_promotion]

authority:
  may_propose: [candidate_change_architecture]
  may_decide: []
  must_escalate: [product_scope_change, unresolved_security_risk]

evaluation:
  required: [intent_preservation, evidence_adequacy, impact_coverage]

handoff:
  output_type: implementation_context
  receiving_station: implementation_planning
  required_metadata: [provenance, assumptions, unknowns, invariants]
```

This is a typed behavioral contract, not a prompt. Prompts are one implementation artifact generated from it.

## Perception model

**Native dimensions** are understood and normally active for the station type.

**Conditional dimensions** activate through task conditions, anomalies, risk signals, source content, cross-station conflicts, or explicit requests. A performance dimension may activate when latency is part of the request; migration may activate when persistence shape changes.

**Unsupported dimensions** cannot be responsibly judged by the station. The runtime routes them to a compatible station or human authority.

Effective perception is the stable repertoire filtered by the current purpose, task state, and discovered conflicts.

## Lifecycle

An initial lifecycle should distinguish:

1. `created` — instance exists but is not grounded.
2. `grounded` — constitution and task identity are fixed for the run.
3. `discovering` — information needs and substrate are being gathered.
4. `ready` — minimum evidence for transformation is satisfied.
5. `transforming` — operators are producing candidate representations.
6. `evaluating` — candidates and derivations are under review.
7. `blocked` — required evidence, authority, or competence is missing.
8. `escalated` — another station or human must intervene.
9. `handoff_ready` — accepted output has a complete handoff package.
10. `completed` — handoff committed and persistent state updated.
11. `stale` — an upstream dependency changed.
12. `superseded` — a newer accepted instance replaces this result.

State transitions are kernel-enforced and revision-checked.

## Readiness

Readiness is phase-specific rather than binary:

- `DISCOVERY_READY`: the station has enough grounding and access to investigate.
- `TRANSFORMATION_READY`: required input dimensions and minimum evidence are present.
- `HANDOFF_READY`: output, derivation, evaluation, and metadata satisfy the receiving contract.
- `BLOCKED`: a named missing condition prevents responsible progress.

Readiness rules should be deterministic where possible and evaluator-backed where semantic judgment is required.

## Station-local memory

Station instances may retain working hypotheses, rejected alternatives, retrieved evidence, intermediate representations, and evaluator feedback. Persistent organizational knowledge is promoted separately through governed claims. A run history is evidence of what happened, not automatic evidence that its conclusions remain true.
