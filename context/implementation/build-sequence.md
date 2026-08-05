---
id: IMP-SEQUENCE
title: Build Sequence
status: proposed
type: implementation-plan
updated: 2026-08-05
tags: [implementation, milestones, kernel, cursor]
depends_on: [ARC-OVERVIEW, PRD-CURSOR-MVP]
---

# Build sequence

The implementation should prove one semantic loop end to end before expanding the module surface.

## Milestone 0: Canonical contracts

Deliverables:

- representation schemas for source evidence, claims, feature intent, impact model, implementation context, acceptance cases, evaluation findings, and handoffs;
- station type/configuration/instance schemas;
- epistemic and provenance envelopes;
- lifecycle and command transition definitions;
- stable IDs and versioning conventions;
- example fixture representing the reference workflow.

Exit condition: the feature-request walkthrough can be represented without free-form fields carrying core semantics.

## Milestone 1: Trusted kernel and persistence

Deliverables:

- tenant and workspace primitives;
- source, artifact, claim, relation, revision, and event persistence;
- station registry and immutable definition versions;
- station instance lifecycle;
- command idempotency and expected-revision checks;
- derivation records and causal links;
- atomic state/event/outbox commit;
- minimum governance evaluators for starting and accepting runs.

Exit condition: deterministic tests cover isolation, immutability, legal transitions, stale revisions, and reconstruction of one derivation chain.

## Milestone 2: Repository source profile

Deliverables:

- Git repository adapter pinned to commit revision;
- code entity inventory for files, symbols, imports, calls, tests, configuration, and ownership evidence where available;
- repository-native document ingestion;
- source excerpts and locations with content identity;
- incremental refresh and staleness detection.

This is a constrained software modeling profile, not a universal code ontology.

Exit condition: queries can retrieve evidence-backed relevant code elements and explain source revision and relation type.

## Milestone 3: Request and intent stations

Deliverables:

- raw request capture;
- interpretation station;
- feature-intent schema;
- readiness rules;
- ambiguity, assumption, and non-goal handling;
- human correction/approval path;
- derivation from request to intent.

Exit condition: ambiguous requests produce explicit questions or bounded alternatives, not invented scope.

## Milestone 4: Impact and context stations

Deliverables:

- codebase-impact station;
- multi-hop repository localization;
- causal path and affected-element evidence;
- conditional security/migration/performance activation;
- context-plan representation and attention roles;
- implementation-context compiler;
- handoff to a native coding agent.

Exit condition: the compiled packet has measurable relevance and covers declared impact paths without dumping the repository.

## Milestone 5: Test derivation and validation

Deliverables:

- acceptance-test derivation station;
- trace links from cases to intent, invariants, risks, incidents, and code elements;
- diff ingestion;
- test and check result ingestion;
- change-validation station;
- stale-context and mismatch detection;
- repository-side acceptance report.

Exit condition: the system can distinguish code that passes locally generated tests from code that preserves the declared intent.

## Milestone 6: Embedded Cursor experience

Deliverables:

- thin extension or integration boundary;
- active repository/task detection;
- readiness and context request UI;
- assumption/evidence inspection;
- correction and escalation interactions;
- transfer to native coding agent;
- result synchronization.

Exit condition: a developer completes the reference workflow primarily inside Cursor while lineage remains durable in the control plane.

## Milestone 7: GitHub gate and second source

Deliverables:

- pull-request analysis and status reporting;
- server-side validation gate;
- one issue/document connector with authority metadata;
- cross-source contradiction and invalidation behavior.

Exit condition: an upstream intent or policy change can invalidate a PR assessment and explain why.

## Deferred until evidence

- general-purpose station SDK;
- visual station graph builder;
- graph database migration;
- model marketplace;
- federation;
- domain libraries outside software;
- self-modifying station constitutions;
- deep persistent user-semantic model.

## Implementation decision rule

Prefer the smallest component that produces durable semantic evidence for the vertical slice. A module is justified when it owns a distinct invariant, persistence boundary, or testable responsibility—not because it appears in the long-term conceptual diagram.
