---
id: CTX-PRINCIPLES
title: First Principles
status: binding
type: invariants
updated: 2026-08-05
tags: [principles, invariants, design-rules]
---

# First principles

These principles constrain product, architecture, and implementation choices.

## Meaning and transformation

**PRP-001 — Representations change:** Intention, requirement, architecture, code, and tests are not interchangeable views of one artifact. They are distinct representations created through transformations.

**PRP-002 — Preserve semantic identity, not literal form:** A station may change form radically while preserving the purpose, constraints, and invariants that define continuity.

**PRP-003 — Derivation is product data:** Significant outputs must retain inspectable lineage. Hidden model reasoning is not a derivation record; the system stores claims, evidence, transformations, assumptions, and evaluator decisions.

**PRP-004 — Transformation may create information:** A needed output may not exist explicitly in any source. It can be derived from valid substrate, but the derivation must state what was inferred and how strongly it is determined.

## Situated intelligence

**PRP-005 — Ground before retrieval:** An actor must receive the station constitution before forming information needs or retrieving situational evidence.

**PRP-006 — Relevance is purpose-relative:** The active goal and target representation determine which dimensions and evidence are relevant.

**PRP-007 — Perspective is bounded but not closed:** A station declares native dimensions, conditionally activated dimensions, and unsupported dimensions. Boundary conflicts must be surfaced and escalated.

**PRP-008 — Agent and station are distinct:** Models and humans are replaceable executors. Purpose, authority, contracts, and state belong to the station/runtime.

## Evidence and uncertainty

**PRP-009 — Preserve epistemic type:** Observed, reported, inferred, assumed, generated, and validated information must not be silently merged.

**PRP-010 — No unsupported exactness:** The system must distinguish full determination, bounded range, multiple permissible alternatives, weak preference, and absence of support.

**PRP-011 — Generated summaries are not authority:** An LLM's fluent interpretation cannot silently become a company fact, requirement, policy, or decision.

**PRP-012 — Contradiction is information:** Conflicting sources or claims remain visible until a station with the necessary authority resolves them.

## Architecture and product

**PRP-013 — Stable kernel, configurable station graphs:** Reuse universal contracts and runtime machinery; express domain differences through typed station libraries and implementations.

**PRP-014 — Thin integrations:** Cursor, GitHub, Jira, Figma, and Docs integrations expose tool state and actions. Semantic reasoning and persistent lineage remain in the control plane.

**PRP-015 — Local world, not global dump:** Give each station the smallest adequate context with provenance and uncertainty, not the entire organizational model.

**PRP-016 — Ontology grows through work:** Deliver value before completeness. New structures enter the world model as scoped, evidence-backed claims and mature through validation.

**PRP-017 — Server-side acceptance:** Interactive agents may receive guidance, but repository-level gates and durable evaluators decide whether governed conditions are satisfied.

**PRP-018 — Narrow proof before domain expansion:** The Cursor-first software workflow must validate the kernel before general station libraries are built for other domains.

## Operators and evaluation

**PRP-019 — Operator families are not universal implementations:** `compare`, `simulate`, or `verify` may be abstract families, but each execution requires typed inputs, tools, preconditions, validity limits, and domain-specific evaluation.

**PRP-020 — Evaluation covers derivation:** Evaluators inspect output quality, evidence adequacy, assumptions, constraint satisfaction, uncertainty, authority, and preserved intent—not only syntactic correctness.

**PRP-021 — Fail visibly:** Missing evidence, inadequate authority, invalid derivation, or unresolved high-impact ambiguity produces a blocked or escalated state rather than fabricated completion.
