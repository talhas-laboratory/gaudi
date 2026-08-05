---
id: CTX-BOUNDARIES
title: Boundaries and Non-Goals
status: binding
type: scope
updated: 2026-08-05
tags: [scope, constraints, non-goals, mvp]
---

# Boundaries and non-goals

## Product boundary

**BND-001:** GAUDI is an independent meta-layer integrated with existing tools. It is not initially a replacement for Cursor, GitHub, Jira, Figma, Docs, or company databases.

**BND-002:** The first product boundary is software change work. Other domains are architectural validation targets, not initial deliverables.

**BND-003:** The first high-value workflow begins with a feature request and ends with validated code change context and evidence. It does not attempt to model every company activity.

**BND-004:** A native cockpit is limited to inspection, governance, configuration, lineage, conflicts, and cross-tool workflow state.

## Knowledge boundary

**BND-005:** GAUDI does not claim to reconstruct a complete, objectively correct company ontology from fragmented artifacts.

**BND-006:** The system stores scoped claims with provenance and uncertainty. It must preserve disagreement and temporal applicability.

**BND-007:** Source access is permission-bounded. The semantic control plane cannot use a need for context to bypass source authorization.

**BND-008:** Internal model traces are not exposed or treated as formal derivation. Only explicitly externalized evidence, claims, operations, and evaluation results enter the derivation graph.

## Cognitive boundary

**BND-009:** A station does not become omniscient by declaring its own context needs. The runtime and other stations can surface blind spots, conflicts, and unsupported dimensions.

**BND-010:** An LLM may propose novel substrate mappings but cannot validate its own proposal solely through fluency or self-consistency.

**BND-011:** Context conditioning cannot substitute for domain tools, models, or competence.

**BND-012:** GAUDI does not establish metaphysical claims such as divine origin or distributed consciousness. It can preserve such claims as attributed source material.

## Initial technical non-goals

- A universal ontology covering all organizations and domains.
- A universal list or fixed sequence of station types.
- A marketplace of third-party station packages.
- A generic browser or all-purpose personal assistant.
- A full visual ontology editor before the Cursor vertical slice works.
- Native federation across multiple Holodecks or sovereign organizations.
- Replacing Git, CI, code search, test runners, or native agent execution.
- Fully autonomous approval of high-impact product, security, legal, or architectural changes.
- Inferring stable user psychology or taste as a prerequisite for software work.
- Selecting a graph database merely because the conceptual model contains graphs.

## Avoided failure modes

**FAL-001 — Ontology-first paralysis:** months of schema design before any useful workflow.

**FAL-002 — Prompt wrapper:** station definitions become long prompts without typed state, authority, validation, or persistence.

**FAL-003 — Generated-fact contamination:** summaries and plausible inferences become organizational truth.

**FAL-004 — Context maximalism:** the system sends every related artifact to every agent.

**FAL-005 — Semantic theater:** lineage is displayed but cannot invalidate, block, or constrain execution.

**FAL-006 — Workflow relabeling:** ordinary nodes are renamed stations without perceptual, epistemic, and authority contracts.

**FAL-007 — Premature universality:** abstractions for film, music, or architecture dictate the software MVP before evidence.

**FAL-008 — Stale certainty:** a persistent model hides that its source revision, applicability, or supporting decision has changed.
