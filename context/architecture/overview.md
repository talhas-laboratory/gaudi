---
id: ARC-OVERVIEW
title: Architecture Overview
status: accepted
type: architecture
updated: 2026-08-05
tags: [architecture, layers, modules, control-plane]
depends_on: [CTX-DEFINITION, CTX-PRINCIPLES, CTX-BOUNDARIES]
---

# Architecture overview

## Architectural shape

GAUDI is centralized in semantics and distributed in interaction.

One logical control plane owns shared representation contracts, station definitions, derivation lineage, governance, and evaluation state. Thin adapters expose the system inside existing work surfaces and connect it to source systems and domain tools.

The architecture is a stable kernel plus configurable station graphs.

## Logical layers

### 1. Source and evidence layer

Connects code repositories, tickets, documents, policies, design files, analytics, conversations, databases, incidents, and operational events. It stores immutable source identity, revision, location, permissions, timestamps, and extraction metadata.

It must preserve original evidence separately from interpretations.

### 2. Typed shared world model

Represents entities, relationships, claims, states, goals, constraints, decisions, events, artifacts, ownership, conflicts, and provenance. It is persistent, versioned, tenant-bound, and reconstructable.

The world model is an interpreted layer; it is not a copy of every source.

### 3. Station registry

Stores versioned station types and configurations, their constitutions, compatible representations, operator implementations, evaluator requirements, authority policies, and handoff contracts.

### 4. Station runtime

Instantiates station definitions for specific tasks. It owns local state, actor binding, lifecycle, information needs, retrieved evidence, assumptions, intermediate representations, execution history, evaluation status, and handoff readiness.

### 5. Context compiler and substrate recognizer

Constructs the station-local world. It separates retrieved, instantiated, and derived context; allocates attention; recognizes possible transformation substrate; and produces a context plan with provenance and uncertainty.

### 6. Operator and tool-adapter layer

Executes typed transformations through model calls, deterministic code, code analysis, solvers, search, test runners, or external tools. The runtime selects implementations compatible with the station and input representation.

### 7. Evaluator and governance layer

Checks derivation validity, requirement and evidence coverage, authority, invariant preservation, uncertainty visibility, policy compliance, and station-specific quality. It controls approvals, escalations, and acceptance gates.

### 8. Derivation and handoff layer

Records the transformation chain and packages typed outputs for downstream stations. It tracks invalidation and staleness when upstream claims or source revisions change.

### 9. Event and orchestration layer

Coordinates station activation, branching, loops, parallel execution, human intervention, retries, timeouts, outbox delivery, and feedback events.

### 10. Interaction layer

Provides embedded integrations and the meta-layer cockpit. Integrations capture active tool state and display local context, evidence, assumptions, uncertainty, lineage, and governed actions.

## Core module responsibilities

| Module | Owns | Must not own |
|---|---|---|
| Source connectors | Source retrieval, revision identity, permissions | Semantic truth |
| World model | Typed claims and relations | Hidden reasoning traces |
| Station registry | Reusable constitutions | Task-specific execution state |
| Station runtime | Instance lifecycle and local state | Long-term source authority |
| Context compiler | Context plans and attention budgets | Final domain decisions |
| Substrate recognizer | Candidate derivability mappings | Automatic truth promotion |
| Operator runtime | Typed transformation execution | Unbounded autonomous scope |
| Evaluators | Acceptance evidence and findings | Silent policy changes |
| Governance kernel | Authority, invariants, transitions | Specialist domain reasoning |
| Derivation store | Explicit lineage | Raw chain-of-thought |
| Handoff service | Typed cross-station transfer | Reinterpreting outputs without record |
| Plugins | Tool-local state and UX | Core semantic intelligence |
| Cockpit | Inspection and configuration | Mandatory daily work surface |

## Deployment stance

The initial deployment may be a modular monolith backed by a typed relational database and job queue. Logical boundaries should be explicit without prematurely creating distributed services. Domain events and an outbox preserve later separability.

Graph semantics do not mandate graph-database storage. Essential ownership and tenant boundaries should use relational constraints; typed edges can represent cross-cutting semantic relations.

## Trust boundary

The kernel is the trusted governance core. Agents submit candidate representations and actions. The kernel enforces legal state transitions, authority, version checks, policy snapshots, evaluator requirements, and atomic persistence. Model output alone never advances governed state.
