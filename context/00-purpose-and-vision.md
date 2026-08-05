---
id: CTX-PURPOSE
title: Purpose and Vision
status: canonical
type: product-foundation
updated: 2026-08-05
tags: [purpose, vision, intent, ontology, semantic-control-plane]
---

# Purpose and vision

## Purpose

GAUDI exists to preserve and operationalize meaning as work passes through different people, agents, representations, tools, and stages of execution.

Organizations routinely transform signals into decisions, decisions into requirements, requirements into architectures, and architectures into code or other actions. Each transformation is locally reasonable but can lose the original purpose, omit a constraint, invent precision, or sever the result from its evidence. Existing tools store the artifacts but rarely model the semantic transformations between them.

GAUDI makes those transformations explicit, situated, inspectable, and governable.

**PUR-001 — Primary purpose:** Enable bounded intelligences to transform shared evidence into progressively more executable representations while preserving intent, provenance, uncertainty, authority, and coherence.

**PUR-002 — Immediate product purpose:** Give coding agents access to the company meaning surrounding software changes, not only to repository text.

**PUR-003 — Organizational purpose:** Make the implicit ontology and cognitive architecture of a company incrementally accessible through normal work.

## Vision

GAUDI should become a domain-independent runtime for situated semantic transformation. Different domains reuse a stable kernel while supplying different station libraries, representation types, operators, tools, evaluators, and governance policies.

The long-term experience is distributed across the tools where work already happens. A developer encounters GAUDI in Cursor or GitHub; a product manager may encounter it in Jira or Docs; a designer may encounter it in Figma. A separate cockpit exists to inspect the shared model and its lineage, not to replace every working surface.

The system should make the following experience normal:

> Wherever I work, the system understands what role this work plays in the larger whole, brings forward the intelligence required for this transformation, shows what is known and uncertain, and preserves how my output changes the shared reality.

## Desired consequences

- Feature implementation remains traceable to the problem, decision, and evidence that justified it.
- Agents can determine what information is missing before acting.
- Policies, incidents, customer evidence, and prior decisions can become operational constraints and tests through inspectable derivations.
- Specialists receive a local world appropriate to their task rather than an indiscriminate context dump.
- Changes to upstream intent invalidate or re-evaluate downstream artifacts.
- A company ontology grows through use instead of requiring a long modeling program before value appears.
- Humans can inspect, challenge, approve, or revise interpretations at the point where they matter.

## Deeper thesis

The project began from the observation that complex artifacts are produced through multiple bounded perspectives. The essential primitive is not the number of agents but the transformation between representations. Even a single highly capable model benefits from explicit stations because different transformations require different targets, evidence standards, tools, evaluators, authority, and preserved invariants.

GAUDI is therefore best understood as an architecture of controlled semantic manifestation: how possibility, evidence, and intention become justified structures and actions.

## Success at three horizons

### Near-term

A Cursor-oriented workflow produces materially better code-change context and intent-derived tests than repository retrieval alone, while making uncertainty and lineage visible.

### Mid-term

The same kernel coordinates product, architecture, implementation, testing, and pull-request validation across Cursor, GitHub, Jira, and document sources.

### Long-term

Organizations configure reusable station graphs for multiple domains without replacing their native tools or accepting one monolithic ontology.
