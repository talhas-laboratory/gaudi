---
id: ARC-CONTEXT
title: Context Compiler and Transformation Substrate
status: accepted
type: architecture
updated: 2026-08-05
tags: [context, retrieval, substrate, derivation, attention]
depends_on: [ARC-STATION, CTX-PRINCIPLES]
---

# Context compiler and transformation substrate

## Context is compiled, not dumped

The context compiler builds a role- and phase-specific local world for a station instance. Its unit of work is a `ContextPlan`, not a giant prompt.

A plan should state:

- the active station and target representation;
- required dimensions and current coverage;
- selected entities, relations, claims, artifacts, and source excerpts;
- why each item is included;
- authority and revision of each source;
- epistemic status, confidence, and applicability;
- token or attention priority;
- exclusions and permission filters;
- unresolved contradictions;
- candidate substrate affordances;
- derived context and its supporting chain;
- missing information and stopping conditions.

## Three context classes

**Retrieved context** is directly obtained from a source or persistent model.

**Instantiated context** binds stable definitions to the current task: the active station constitution, mission, repository revision, actor, authority, and output schema.

**Derived context** is newly constructed through an explicit transformation, such as turning a policy into an invariant or an incident into a regression scenario.

These classes must remain distinguishable in storage and presentation.

## Hybrid inquiry loop

The compiler does not fully predict all context before reasoning, and the actor does not retrieve without governance.

1. Runtime grounds the actor with constitutive context and initial task state.
2. Station compares the target schema with available local knowledge.
3. Station issues structured information needs by dimension and intended use.
4. Compiler resolves needs against permitted sources and world-model claims.
5. Substrate recognizer proposes direct evidence and transformable material.
6. Station or operator builds intermediate representations.
7. Evaluators assess coverage and derivation adequacy.
8. Loop continues until ready, blocked, escalated, or budget-exhausted.

## Attention budgeting

Context selection must optimize useful attention, not retrieval volume. Each context item should have an explicit role:

- `target_anchor`: defines the requested output or active entity;
- `invariant`: must be preserved;
- `causal_context`: explains impact or dependency;
- `decision_context`: constrains available choices;
- `evidence`: supports or contradicts a claim;
- `operator_input`: required by a tool or transformation;
- `evaluation_criterion`: determines acceptance;
- `risk_signal`: activates a conditional dimension;
- `example_or_prior`: informs but does not determine;
- `open_question`: prevents false certainty.

Priority should combine requirement criticality, source authority, causal distance, recency/applicability, uncertainty reduction, and token cost. Exact ranking remains an open design question; the role taxonomy is accepted.

## Transformation substrate

A station often needs information that has not been explicitly manifested. Transformation substrate is information that can legitimately become a component of the needed representation.

Examples:

| Source form | Possible transformation | Target role |
|---|---|---|
| Product principle | operationalize | invariant or evaluation criterion |
| Customer interview | interpret | problem evidence or acceptance condition |
| Policy | constrain | permission or behavioral invariant |
| Prior incident | generalize | risk, failure scenario, regression test |
| Architecture decision | project | implementation constraint |
| Code dependency | trace | change-impact path |
| Symmetry principle | formalize | equality constraints or axis |
| Negative evidence | bound | rejected hypothesis or uncertainty |

## Substrate hypothesis lifecycle

1. `proposed` — a model, rule, or human suggests that source information has a target affordance.
2. `typed` — source and target representation types are compatible.
3. `grounded` — the hypothesis cites source evidence and an explicit transformation rule or rationale.
4. `executed` — an operator produces an intermediate representation.
5. `evaluated` — validity, sufficiency, and limits are assessed.
6. `accepted`, `rejected`, or `disputed` — governance records the outcome.

The hypothesis is never a fact merely because it was generated.

## Determination levels

Every derived output should report one of:

- `determined`: available evidence and valid operations uniquely support the output within declared scope.
- `bounded`: evidence constrains a range or set.
- `underdetermined`: multiple materially different outputs remain valid.
- `suggestive`: substrate supports a preference but not a constraint.
- `unsupported`: the derivation lacks adequate evidence or valid transformation.
- `contradicted`: evidence conflicts with the proposed output.

## Safe recognition mechanism

Use a hybrid mechanism:

1. Explicit mappings for established transformations.
2. Representation and ontology compatibility rules.
3. Model-generated hypotheses for novel connections.
4. Deterministic domain tools for calculation and trace analysis.
5. Independent evaluators for evidence and validity.
6. Provenance and determination reporting.
7. Human review at material ambiguity or consequence thresholds.

The hardest research problem in GAUDI is reliable recognition of latent transformability without inventing connections. MVP claims must be modest and measured against this failure mode.
