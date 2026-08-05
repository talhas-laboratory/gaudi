---
id: ARC-GOVERNANCE
title: Epistemics, Governance, and Data Integrity
status: accepted
type: architecture
updated: 2026-08-05
tags: [epistemics, governance, provenance, authority, data-model]
depends_on: [CTX-PRINCIPLES, ARC-RUNTIME]
---

# Epistemics, governance, and data integrity

## Epistemic envelope

Every material claim carries:

- claim type and representation type;
- subject, predicate, object/value;
- tenant/workspace and applicability scope;
- source references and exact source revisions;
- originating station and actor;
- epistemic status;
- confidence or support assessment;
- valid-from, valid-to, and observed-at times where relevant;
- assumptions and dependency claims;
- validation, dispute, and supersession state;
- authority responsible for acceptance;
- derivation reference.

The minimum epistemic statuses are:

- `observed`: directly present in inspected material or tool state;
- `reported`: asserted by an attributed source;
- `inferred`: concluded from evidence through an explicit derivation;
- `assumed`: introduced provisionally to proceed;
- `generated`: proposed possibility, candidate, or synthesis;
- `validated`: accepted within a named scope by an evaluator or authority;
- `disputed`: materially conflicting evidence or authority exists;
- `superseded`: replaced by a later accepted revision.

## Authority

Authority is scoped by action, object, station, workspace, risk, and time. A station constitution differentiates:

- what it may read;
- what it may propose;
- what it may execute reversibly;
- what it may decide;
- what requires approval;
- what must be escalated;
- what is forbidden.

Absence of an authorization grant means denial. Expired, revoked, or superseded grants cannot authorize new actions. A downstream implementation station cannot redefine product intent merely because a code change is easier.

## Governance kernel

The kernel owns legal state transitions and acceptance gates. Evaluators are code-defined or otherwise versioned, inspectable components. Configuration may select parameters, thresholds, roles, or required approvals; it must not silently rewrite evaluator logic.

Initial governance responsibilities:

- tenant and workspace isolation;
- role and delegation enforcement;
- station transition legality;
- expected-revision concurrency checks;
- immutable accepted revisions;
- provenance requirements;
- evaluator snapshots;
- policy precedence;
- approval expiry and revocation;
- atomic commit and durable outbox;
- explicit override records;
- fail-closed handling of missing policy or evaluator data.

## Policy precedence

Policies inherit from broader to narrower scopes, for example tenant to workspace to project. Narrower configuration may tighten constraints. Loosening requires an explicit delegated override with rationale, scope, approver, expiry, and audit record.

## Evaluator classes

**Schema evaluators** check representation validity and required fields.

**Evidence evaluators** check source coverage, authority, applicability, contradiction, and unsupported claims.

**Derivation evaluators** check that transformations are permitted, traceable, and do not claim stronger determination than their substrate permits.

**Intent evaluators** check preservation of purpose, outcomes, and declared invariants across representations.

**Domain evaluators** use code analysis, tests, solvers, security tools, or expert judgment.

**Governance evaluators** check authority, approvals, risk thresholds, and transition policy.

**Handoff evaluators** check compatibility with the receiving station and completeness of the envelope.

No single LLM self-review should be treated as independent verification.

## Storage stance

Use a typed relational canonical model initially:

- foreign keys for essential tenant, workspace, ownership, revision, and lifecycle relations;
- typed/versioned edge tables for cross-cutting semantic relations;
- append-oriented revision and event history;
- JSON only for bounded, versioned extensions;
- explicit correlation and causation IDs;
- content-addressed or revision-addressed source evidence;
- reconstructable derivation records.

The conceptual world graph is an API and semantic model, not a commitment to a graph database.

## Knowledge promotion

Run-local hypotheses remain local until promoted through a defined process:

1. Candidate claim is emitted with evidence and derivation.
2. Scope and temporal applicability are assigned.
3. Contradictions and existing claims are checked.
4. Required evaluator or human authority reviews it.
5. Accepted claim receives a new immutable revision.
6. Dependent context plans can retrieve it with its epistemic envelope.

Promotion never erases the source hypothesis or disagreement history.
