---
id: CTX-QUERY-GUIDE
title: Query Guide
status: canonical
type: retrieval-guide
updated: 2026-08-05
tags: [query, search, routing, agents]
---

# Query guide

## How to query the corpus

Prefer stable IDs and canonical terms. Use repository search such as:

```bash
rg -n "PRP-010|unsupported exactness" context
rg -n "OQ-010|Cursor integration" context
rg -n "substrate|derivability|affordance" context
rg -n "status: (accepted|binding)" context
```

For a decision, retrieve the relevant foundation, accepted decision, constraints, and open question. Do not read one isolated paragraph as total authority.

## Question routing

| Question | Start with | Also inspect |
|---|---|---|
| Why does GAUDI exist? | `00-purpose-and-vision.md` | `01-system-definition.md` |
| What exactly is a station? | `architecture/station-model.md` | `03-vocabulary.md`, DEC-002 |
| Is this an agent framework? | `01-system-definition.md` | `04-boundaries-and-non-goals.md` |
| How should context be selected? | `architecture/context-and-substrate.md` | OQ-004, DEC-004 |
| How can missing information be derived? | `architecture/context-and-substrate.md` | EX-FEATURE-001, OQ-003 |
| What prevents hallucinated company facts? | `architecture/epistemics-and-governance.md` | PRP-009 through PRP-012 |
| Which graph stores what? | `architecture/runtime-and-graphs.md` | DEC-005 |
| What should we build first? | `implementation/build-sequence.md` | `product/cursor-mvp.md` |
| How does a smaller model implement it? | `../implementation/README.md` | `../implementation/taskboard.yaml`, active milestone file |
| What is explicitly out of scope? | `04-boundaries-and-non-goals.md` | deferred section in build sequence |
| How should an implementation be tested? | `implementation/evaluation-strategy.md` | MVP success criteria |
| Which choices are settled? | `decisions/decision-log.md` | `catalog.yaml` |
| Which choices remain open? | `open-questions.md` | related architecture document |
| What should the Cursor workflow do? | `product/cursor-mvp.md` | `examples/feature-request-walkthrough.md` |
| How does this extend beyond software? | `product/experience-and-applications.md` | scope constraints |
| Where did these ideas come from? | `sources.md` | decision log corrections |

## Decision procedure for open questions

1. Identify relevant stable IDs.
2. Separate binding constraints from proposed implementation detail.
3. Locate the explicit open question.
4. State the minimum decision needed for the current milestone.
5. Generate alternatives that satisfy all binding constraints.
6. Evaluate alternatives against the named exit criteria and failure modes.
7. Prefer reversible choices when evidence is insufficient.
8. Add the accepted result to the decision log and update affected documents.

## Query vocabulary aliases

| Informal phrase | Canonical search terms |
|---|---|
| company meta-layer | semantic control plane, world model |
| local reality | local world, compiled context |
| station knows what to look for | constitutive context, information need, hybrid inquiry |
| information that can become an answer | transformation substrate, substrate affordance, derivability |
| reasoning flow | operator family, operator implementation |
| meaning getting lost | intent fidelity, invariant preservation, handoff |
| proof of why | derivation graph, provenance, evaluator |
| agent's role | actor binding, station constitution, authority |
| readiness template | readiness gate, target schema, context contract |
| ontology | world model, claim, entity, relation |
| plugin | embedded integration, thin adapter |

## Expected response discipline

When using this corpus to answer a design question:

- cite IDs, not only filenames;
- identify whether the answer is accepted, proposed, or open;
- state uncertainty when the corpus does not decide;
- do not use the long-term vision to override MVP boundaries;
- add rather than conceal a contradiction;
- propose an ADR when implementation requires a new choice.
