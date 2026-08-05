---
id: OQ-INDEX
title: Open Questions
status: open
type: questions
updated: 2026-08-05
tags: [open-questions, research, decisions]
---

# Open questions

Do not resolve these implicitly in code. Record the chosen answer, evidence, trade-offs, and affected invariants in the decision log.

## OQ-001 — Representation type system

How should representation types express inheritance, compatibility, refinement, partial fields, and semantic equivalence?

**Decision needed by:** Milestone 0.

**Evaluation:** Can every MVP handoff be validated without core meaning hiding in untyped text?

## OQ-002 — Station configuration inheritance

Which fields may configurations extend, narrow, or override? How are incompatible combinations rejected?

**Constraint:** A child configuration cannot silently loosen authority or epistemic policy.

## OQ-003 — Substrate taxonomy

What minimum categories of source affordance and transformation rules are needed for the software MVP?

**Risk:** Too rigid misses novel relations; too open invites hallucinated derivations.

## OQ-004 — Context attention scoring

How should authority, causal distance, task criticality, uncertainty reduction, recency, contradiction, and token cost be combined?

**Evaluation:** Compare context precision/recall and downstream outcome, not only retrieval similarity.

## OQ-005 — Evaluator independence

Which checks require deterministic tools, separate models, human review, or combinations? What counts as independent verification?

## OQ-006 — Knowledge promotion thresholds

When may a run-local inference become a reusable workspace claim? Which claim categories always require human authority?

## OQ-007 — Staleness propagation

How precisely should upstream changes invalidate downstream artifacts without causing unusable recomputation cascades?

## OQ-008 — Station scheduling

Which transitions are fixed for the MVP, which are policy-selected, and where may a model propose routing?

## OQ-009 — Repository world model granularity

Which code entities and relations provide enough impact accuracy without building an expensive universal program graph?

## OQ-010 — Cursor integration mechanism

What current extension, rules, hooks, or agent handoff surface provides adequate UX and reliable round-trip state?

**Constraint:** Acceptance must remain external to the interactive agent.

## OQ-011 — Human correction semantics

Does a user correction create a source statement, validated claim, decision, override, or station-local instruction? How are scope and authority captured without friction?

## OQ-012 — Privacy and access filtering

How are source permissions projected into derived claims, summaries, embeddings, and handoffs? What happens when authorization is later revoked?

## OQ-013 — Model and prompt reproducibility

Which model, prompt, tool, and context-plan details must be stored to audit a derivation without retaining private internal reasoning?

## OQ-014 — Uncertainty representation

Which combination of categorical determination, confidence, alternative sets, and evidence coverage is understandable and operationally useful?

## OQ-015 — Cockpit timing and scope

What minimum persistent state justifies a cockpit, and which inspection workflows deliver value before a general graph editor?

## OQ-016 — Benchmark corpus

Which real or synthetic repository scenarios can measure intent preservation, substrate validity, impact recall, and test quality without leaking evaluation answers into context?

## OQ-017 — Naming boundary with Holodeck and Thought Tube

Is GAUDI the implementation name for the semantic control plane, a software-specific product profile, or a subsystem within the broader Thought Tube/Holodeck architecture?

**Current working assumption:** GAUDI names this repository and its control-plane implementation; deeper brand/product boundaries remain undecided.

## Resolution template

For each answer, record:

- question ID;
- decision and status;
- evidence or experiment;
- alternatives considered;
- affected documents and stable IDs;
- migration consequence;
- what would cause reconsideration.
