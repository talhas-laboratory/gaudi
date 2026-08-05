---
id: CTX-DEFINITION
title: System Definition
status: canonical
type: conceptual-model
updated: 2026-08-05
tags: [definition, station, transformation, cognition, ontology]
---

# System definition

## Canonical definition

**DEF-001:** GAUDI is a tool-embedded semantic control plane that coordinates station-conditioned transformations over a shared, evidence-backed world model and records how resulting representations were derived.

The shortest accurate formulation is:

`source reality -> station-local perception -> justified transformation -> evaluated representation -> typed handoff -> updated shared reality`

## Underlying nature

GAUDI is a runtime for situated cognition and semantic transformation.

- **Situated cognition:** every transformation occurs from a bounded purpose, perceptual repertoire, authority scope, and epistemic standard.
- **Semantic transformation:** a source representation is converted into another representation with explicit rules, intermediate claims, and preserved meaning.
- **Control plane:** GAUDI governs context, authority, lineage, evaluation, and handoffs while native tools continue to perform domain work.
- **Runtime:** definitions become task-specific station instances with state, actors, evidence, operations, evaluation, and lifecycle.

## Fundamental object

**DEF-002:** The fundamental object is the station-conditioned representation transformation, not the agent, prompt, workflow node, or knowledge graph.

A useful abstract function is:

`output = station_implementation(input | compiled_context, purpose, authority, epistemic_policy)`

The output is incomplete without its derivation, evaluation result, and handoff metadata.

## The station

**DEF-003:** A station is a self-describing, bounded cognitive environment that determines:

- what an inhabiting actor is trying to produce;
- which dimensions it can natively perceive;
- which dimensions may be conditionally activated;
- which missing dimensions require escalation;
- what source information may serve as transformation substrate;
- which operators and tools it may invoke;
- which conclusions it may propose or decide;
- how its output must be justified, evaluated, and handed onward.

The station is stable relative to the actor. A human, model, team, deterministic program, or hybrid may execute it.

## What GAUDI contains

GAUDI contains aspects of an ontology, knowledge graph, workflow runtime, retrieval system, agent framework, provenance system, policy engine, and evaluation system. None of those alone defines it.

- The ontology/world model represents the shared world.
- Stations represent bounded transformational functions acting on that world.
- Operators implement transformations inside stations.
- The station graph coordinates those functions.
- The derivation graph justifies particular outputs.
- The control runtime manages execution mechanics.
- Governance constrains what may become authoritative or actionable.

## Representational movement

Information does not travel through an organization unchanged. A feature request may successively become a problem hypothesis, decision, feature intent, system-change model, implementation context, code change, test result, and observed outcome. GAUDI treats these as distinct, linked representations rather than one ticket acquiring more text.

Each transition must answer:

1. What was received?
2. Which station interpreted it?
3. What evidence and context were used?
4. Which assumptions were introduced?
5. What meaning or invariant had to survive?
6. What representation was produced?
7. How determined is it by the evidence?
8. Who or what may approve it?
9. Which downstream artifacts depend on it?

## Neutrality about metaphysical sources

GAUDI may preserve a source as an intuition, revelation, observation, dream, cultural inheritance, customer need, or generated possibility. It must not decide an unverifiable metaphysical claim merely because the claim influenced a project. The technical primitive is an emergence or source event with provenance and claimed meaning.
