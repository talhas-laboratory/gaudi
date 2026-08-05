---
id: CTX-INDEX
title: GAUDI Context Grounding Index
status: canonical
type: index
updated: 2026-08-05
tags: [context, navigation, source-of-truth]
---

# GAUDI contextual grounding

This folder is the living source of truth for GAUDI's purpose, conceptual model, product boundary, architecture, constraints, decisions, implementation direction, and unresolved questions. It exists so humans and agents can retrieve the smallest relevant piece of context without reconstructing the project from long conversations.

## Authority model

Documents use these statuses:

- `canonical`: navigation or definition that governs the corpus.
- `accepted`: a current architectural or product decision.
- `binding`: an invariant that implementations must satisfy.
- `proposed`: a concrete direction that still needs validation.
- `open`: unresolved; alternatives must not be collapsed into fact.
- `historical`: retained for provenance but superseded.

When statements conflict, use this precedence:

1. Binding invariants.
2. Accepted decisions.
3. Canonical definitions.
4. Proposed directions.
5. Historical source material.

New evidence can change any non-binding claim through an explicit decision record. Binding invariants can change only through a deliberate architectural decision that explains the consequence.

## Required reading order

For any material contribution, read:

1. [`00-purpose-and-vision.md`](00-purpose-and-vision.md)
2. [`01-system-definition.md`](01-system-definition.md)
3. [`02-first-principles.md`](02-first-principles.md)
4. [`04-boundaries-and-non-goals.md`](04-boundaries-and-non-goals.md)
5. [`architecture/overview.md`](architecture/overview.md)
6. [`product/cursor-mvp.md`](product/cursor-mvp.md)
7. [`decisions/decision-log.md`](decisions/decision-log.md)
8. [`open-questions.md`](open-questions.md)

Then retrieve topic-specific documents through [`query-guide.md`](query-guide.md).

## Corpus map

| Area | Document | Governs |
|---|---|---|
| Purpose | [`00-purpose-and-vision.md`](00-purpose-and-vision.md) | Why GAUDI exists and its desired long-term effect |
| Definition | [`01-system-definition.md`](01-system-definition.md) | What the system fundamentally is and is not |
| Principles | [`02-first-principles.md`](02-first-principles.md) | Reasoning that architecture must preserve |
| Language | [`03-vocabulary.md`](03-vocabulary.md) | Canonical terms and distinctions |
| Scope | [`04-boundaries-and-non-goals.md`](04-boundaries-and-non-goals.md) | Product and technical exclusions |
| Architecture | [`architecture/overview.md`](architecture/overview.md) | Layers, responsibilities, and system shape |
| Stations | [`architecture/station-model.md`](architecture/station-model.md) | Station types, configurations, instances, and contracts |
| Context | [`architecture/context-and-substrate.md`](architecture/context-and-substrate.md) | Context compilation and derivability |
| Runtime | [`architecture/runtime-and-graphs.md`](architecture/runtime-and-graphs.md) | Graphs, lifecycle, orchestration, and persistence |
| Trust | [`architecture/epistemics-and-governance.md`](architecture/epistemics-and-governance.md) | Evidence, authority, uncertainty, and validation |
| MVP | [`product/cursor-mvp.md`](product/cursor-mvp.md) | Initial vertical slice and acceptance boundary |
| Experience | [`product/experience-and-applications.md`](product/experience-and-applications.md) | Embedded UX, cockpit, and later domains |
| Build | [`implementation/build-sequence.md`](implementation/build-sequence.md) | Implementation order and milestones |
| Execution manual | [`../implementation/README.md`](../implementation/README.md) | M0-M8 task-by-task instructions for coding agents |
| Quality | [`implementation/evaluation-strategy.md`](implementation/evaluation-strategy.md) | Evaluation and test strategy |
| Decisions | [`decisions/decision-log.md`](decisions/decision-log.md) | Accepted and superseded decisions |
| Unknowns | [`open-questions.md`](open-questions.md) | Open architectural questions and resolution criteria |
| Example | [`examples/feature-request-walkthrough.md`](examples/feature-request-walkthrough.md) | End-to-end reference behavior |
| Retrieval | [`query-guide.md`](query-guide.md) | Question-to-document routing and search conventions |
| Machine index | [`catalog.yaml`](catalog.yaml) | IDs, concepts, relations, and query anchors |
| Provenance | [`sources.md`](sources.md) | Source hierarchy and interpretation notes |

## Maintenance protocol

Every material change must do at least one of the following:

- cite an existing stable ID that already authorizes it;
- add a decision to the decision log;
- add or update an open question;
- update a definition or invariant and state what it supersedes.

Do not turn implementation accidents into architecture silently. Do not promote model-generated interpretations to organizational truth without evidence and validation.
