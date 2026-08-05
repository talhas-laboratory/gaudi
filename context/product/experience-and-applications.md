---
id: PRD-EXPERIENCE
title: Experience Architecture and Applications
status: proposed
type: product
updated: 2026-08-05
tags: [ux, plugins, cockpit, applications, adoption]
depends_on: [PRD-CURSOR-MVP]
---

# Experience architecture and applications

## UX principle

Deliver the right local world at the point of action. Do not make users operate a knowledge graph to receive value.

The default presentation is layered:

1. Actionable local summary: goal, readiness, critical constraints, next decision.
2. Expandable evidence: why the system believes each claim.
3. Derivation view: intermediate transformations and assumptions.
4. System view: dependencies, downstream effects, governance, and history.

## Embedded surfaces

### Cursor

Shows intent, relevant code, constraints, unknowns, impact model, implementation packet, and test lineage.

### GitHub

Shows whether a change covers intended behavior, violates invariants, diverges from the predicted impact surface, or relies on unresolved assumptions.

### Jira or issue systems

Shows readiness, missing decisions, derived downstream artifacts, stale links, and why work is blocked.

### Figma

Could later show behavior requirements, product principles, accessibility constraints, related domain objects, and implementation links.

### Docs

Could later expose source claims, decision lineage, governed requirements, and impact of edited intentions.

## Meta-layer cockpit

The cockpit is needed for:

- inspecting world entities and claims;
- managing station types and configurations;
- exploring station and derivation graphs;
- resolving contradictions;
- reviewing knowledge-promotion candidates;
- inspecting stale or blocked downstream artifacts;
- configuring policies, authority, and evaluators;
- auditing decisions and overrides;
- viewing cross-tool work without replacing native editing surfaces.

It should not become the mandatory place to write code, manage tickets, design interfaces, or author documents.

## Incremental ontology experience

When the system repeatedly encounters a concept or relationship, it proposes a scoped world-model claim. Users validate or correct it during relevant work. The UI should show evidence and consequence: accepting a claim changes which future contexts or evaluators use it.

The system should avoid interrupting users for every low-impact candidate. Review priority depends on consequence, reuse likelihood, confidence, contradiction, and authority.

## Later application domains

The kernel may later support:

- product and business decision lineage;
- architecture and design review;
- legal or policy constraint propagation;
- incident-to-regression derivation;
- research synthesis and evidence transformation;
- film, music, and physical architecture station libraries;
- personal cognitive or creative systems.

These applications should reuse the kernel only where representations, station contracts, evidence rules, and evaluators can be made explicit. Cross-domain analogy is a design inspiration, not proof that one implementation generalizes.

## Adoption path

1. Produce value from one repository and explicit user input.
2. Persist intent, impact, test, and validation lineage.
3. Add one organizational source with clear authority.
4. Let repeated work establish stable domain objects and decisions.
5. Add GitHub acceptance and change-invalidation behavior.
6. Expand to adjacent product/architecture stations.
7. Build the cockpit only when there is enough persistent state to inspect.

This avoids requiring an ontology program before the organization sees benefit.
