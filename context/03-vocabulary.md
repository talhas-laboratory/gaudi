---
id: CTX-VOCABULARY
title: Canonical Vocabulary
status: canonical
type: glossary
updated: 2026-08-05
tags: [glossary, terms, definitions]
---

# Canonical vocabulary

## Core terms

**Actor** — A human, model, team, deterministic program, or hybrid executing a station instance. Actors do not own station semantics.

**Claim** — A typed assertion about the world. A claim has scope, provenance, epistemic status, confidence, applicability, lifecycle, and validation state.

**Compiled context** — The bounded, ordered, provenance-bearing local world assembled for a station instance. It includes constitutive context and selected or derived situational context.

**Constitutive context** — Stable grounding that makes a station what it is: purpose, target, perception, authority, operators, policies, evaluators, and handoff duties.

**Control graph** — Runtime mechanics such as scheduling, retries, approvals, timeouts, failure recovery, intervention, and termination. It is distinct from the semantic station graph.

**Derivation** — An explicit chain connecting sources through interpretations and operations to an output claim or artifact.

**Derivation graph** — The persistent graph of evidence, intermediate representations, assumptions, operations, evaluation decisions, and outputs for particular work.

**Dimension** — A characteristic along which a station can perceive, compare, constrain, or evaluate something, such as product intent, latency, trust boundary, ownership, rhythm, or load.

**Epistemic status** — The kind of support a statement has. Initial statuses include `observed`, `reported`, `inferred`, `assumed`, `generated`, `validated`, `disputed`, and `superseded`.

**Evaluator** — A typed mechanism that judges an output and its derivation against evidence, purpose, invariants, authority, uncertainty, and station-specific criteria.

**Handoff** — A typed semantic boundary that transfers a representation to another station with preserved invariants, assumptions, provenance, uncertainties, permissions, and modification limits.

**Invariant** — A condition that must remain true across one or more transformations unless explicitly changed by an authorized decision.

**Local world** — The station-relative projection of shared reality required to perform a specific transformation.

**Operator family** — An abstract transformation category such as retrieve, classify, align, decompose, constrain, simulate, generate, verify, integrate, or execute.

**Operator implementation** — A typed, station-compatible realization of an operator family with tools, preconditions, inputs, outputs, and validity limits.

**Representation** — A typed form in which meaning is expressed for a purpose, such as source signal, problem hypothesis, decision, intent model, impact model, implementation context, code patch, or test evidence.

**Source evidence** — Original or authoritative material retained independently of interpretations derived from it.

**Station** — A bounded cognitive environment governing a particular class of representation transformation.

**Station type** — A reusable blueprint describing a general station capability.

**Station configuration** — An adaptation of a station type for a domain, organization, project, or methodology.

**Station instance** — A live execution with a specific goal, actor, evidence set, local state, unresolved questions, derivation, evaluation, and lifecycle.

**Station constitution** — The executable contract defining purpose, target, perception, substrate affordances, operators, epistemic policy, authority, evaluators, and handoff.

**Station graph** — The semantic architecture of stations, dependencies, handoffs, branching, feedback, parallel work, and escalation.

**Substrate affordance** — A typed hypothesis that information in one representation may legitimately be transformed into a role needed by a station.

**Transformation substrate** — Evidence or structured information that is not itself the target answer but can constrain, generate, justify, or evaluate the target representation.

**World model** — The versioned, evidence-backed model of entities, relations, states, goals, constraints, decisions, artifacts, events, ownership, claims, conflicts, and uncertainty.

**World graph** — The graph view of the world model. It does not imply that storage must use a graph database.

## Important distinctions

| Do not collapse | Distinction |
|---|---|
| Source vs claim | A source contains material; a claim is an interpretation or assertion grounded in one or more sources. |
| Fact vs validated claim | Validation is scoped and revisable; it does not make a statement metaphysically timeless. |
| Station vs workflow step | A step sequences work; a station defines a local cognitive world, authority, target, and epistemic contract. |
| Station vs agent | The station persists as a contract; the actor can change. |
| Context compiler vs retriever | Retrieval finds material; compilation constructs a typed local world with attention priorities and provenance. |
| Similarity vs substrate | Similar text may be irrelevant; dissimilar evidence may be transformable into a required constraint or test. |
| Operator family vs implementation | A shared name does not imply shared models, tools, or validity. |
| Station graph vs derivation graph | One defines possible coordination; the other records how a particular output emerged. |
| Uncertainty vs error | A well-supported range or explicit ambiguity can be correct output. |
| Cockpit vs workspace | The cockpit inspects the meta-system; native tools remain primary work surfaces. |
