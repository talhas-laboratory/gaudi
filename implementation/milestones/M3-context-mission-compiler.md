---
id: IMP-M3
title: M3 Task Understanding, Context, and Mission Compilation
status: planned
type: milestone
updated: 2026-08-05
depends_on: [IMP-M2]
---

# M3 — Task understanding, context, and mission compilation

## Boundary

M3 converts a request plus an accepted workspace model and exact repository graph into:

- typed task intake;
- versioned Task Position;
- station instances and information needs;
- bounded Context Plans and probes;
- immutable role packets;
- a non-executable Mission Proposal.

M3 interprets and proposes. It does not approve requirements, create executable authority, run code, or accept completion.

## Separation from adjacent milestones

- M2 owns facts and accepted workspace model.
- M3 owns task-local interpretation, relevance, ambiguity, context, and mission proposal.
- M4 owns requirements, tests, gates, and conversion into an executable Mission.
- M5 executes.
- M6 evaluates completion claims/evidence.

## Task intake schema

Required fields:

- original request artifact/reference;
- request source and actor;
- workspace/model/repository revision;
- requested outcome if stated;
- requested action if stated;
- explicit constraints;
- supplied examples/evidence;
- deadline/priority only when authoritative;
- permissions and source scope.

Missing fields remain missing. Intake normalization cannot invent intent.

## Task Position

An immutable revision describing:

- current task phase;
- interpreted problem and candidate intent;
- known facts and accepted claims;
- assumptions and determination;
- relevant entities/relations;
- unresolved questions/conflicts;
- active station(s);
- source/model/repository revisions;
- readiness: `DISCOVERY_READY`, `READY`, or `BLOCKED`;
- reasons and next permitted operations.

## Initial station definitions

1. `request_interpretation`
2. `feature_intent_definition`
3. `codebase_impact_analysis`
4. `implementation_context_compilation`

Test derivation is defined in M4.

Each definition is a versioned constitution matching `ARC-STATION`.

## Context compiler outputs

`ContextPlan` separates:

- instantiated context: task/station/model/repository/policy snapshots;
- retrieved context: selected source/entity/claim/code refs;
- derived context: explicit derivation nodes and determination;
- exclusions: permission, relevance, budget, or duplication reason;
- gaps/conflicts;
- token/attention budget by role;
- probes allowed before the next readiness decision.

## Context selection v1

Use deterministic rules first:

1. Include task anchors and explicitly referenced entities.
2. Traverse typed repository/world relations within configured hop/type limits.
3. Include applicable invariants, policies, and accepted decisions.
4. Include direct contradictions and stale warnings.
5. Rank by role, authority, causal distance, and uncertainty reduction.
6. Enforce permission and byte/token budgets.
7. Record every inclusion/exclusion reason.

Semantic/model ranking may reorder candidates only behind a provider-neutral interface and may not bypass filters.

## Transformation substrate v1

Implement an explicit mapping registry for the software slice:

```text
policy -> invariant | permission_constraint | required_gate
approved_decision -> architectural_constraint | scope_constraint
customer_evidence -> problem_evidence | acceptance_condition_candidate
incident -> failure_scenario | regression_test_candidate | risk
code_relation -> impact_path | implementation_context
existing_test -> behavior_evidence | regression_anchor
unresolved_conflict -> blocker | required_question
```

Model-generated novel mappings remain `proposed` and require evaluator/human acceptance before inclusion as binding context.

## Mission Proposal

Contains:

- task and current position revision;
- proposed outcome and boundaries;
- candidate affected entities/components;
- proposed station/work sequence;
- role packets;
- assumptions and open questions;
- expected artifacts;
- proposed capabilities, permissions, and budgets;
- proposed requirement/test/gate derivation needs;
- context/derivation references;
- explicit `nonExecutable: true`.

## Tasks

### TASK-M3-001 — Task intake and position records

Implement task creation, immutable Task Position revisions, readiness enum/reasons, stale-input detection, and query API.

### TASK-M3-002 — Station registry

Implement schema validation, versioning, constitution hashing, activation, deprecation, type/configuration separation, and governance checks for station definitions.

### TASK-M3-003 — Station runtime seed

Implement station instance lifecycle through `created`, `grounded`, `discovering`, `ready`, `blocked`, `escalated`, `handoff_ready`, `completed`, `stale`.

Transitions require reason, actor, and revision. No model directly changes state.

### TASK-M3-004 — Information-needs engine

Compare target schema fields/dimensions with task-local knowledge and emit typed needs with priority, intended use, accepted source types, and stop condition.

### TASK-M3-005 — Context candidate retriever

Query M2 by explicit refs and typed graph traversal. Return candidate items with provenance and permission decision. No summaries yet.

### TASK-M3-006 — Context plan compiler

Apply deterministic inclusion roles, budgets, dedupe, contradiction inclusion, and stable ordering. Produce immutable hashed plan.

### TASK-M3-007 — Substrate mapping registry

Implement explicit mapping definitions with source type, target role, preconditions, transformation implementation, evaluator requirements, and version.

### TASK-M3-008 — Derivation graph writer

Persist source -> interpretation -> intermediate representation -> proposal nodes and relations. Do not store hidden reasoning. Validate acyclic derivation within one output unless an explicit revision edge handles feedback.

### TASK-M3-009 — IntelligenceRuntime interface and stub

Define provider-neutral request/response schemas:

- immutable input packet;
- allowed tool/probe requests;
- typed proposal;
- cited context item IDs;
- epistemic labels and uncertainty;
- usage/budget report;
- interruption.

Stub returns fixture-based deterministic outputs.

### TASK-M3-010 — Request interpretation station

Run fixture request through intake, needs, context, stub, derivation, evaluator, and Task Position update. Preserve literal requested solution separately from inferred problem.

### TASK-M3-011 — Feature intent station

Produce proposed outcome, actors, scope, non-goals, invariants, success conditions, assumptions, and questions. Authority evaluator prevents product decision from becoming validated without approval.

### TASK-M3-012 — Codebase impact station

Use M2 relations to propose affected elements and causal paths. Screen:

```text
potential relevance -> evidence of impact -> required action
```

Activate conditional security/migration/performance dimensions through explicit triggers.

### TASK-M3-013 — Role packet compiler

Create immutable role-specific packets containing only required local world, output schema, permissions, budget, invariants, evidence refs, and unanswered questions.

### TASK-M3-014 — Mission Proposal assembler

Combine accepted station outputs into versioned non-executable proposal. Ensure no execution token/authority exists.

### TASK-M3-015 — Readiness and adversarial suite

Test ambiguity, missing product authority, stale model, contradictory policy, permission exclusion, token pressure, model citation fabrication, and unsupported substrate mapping.

## Required tests

- Task Position references exact accepted model and repository revision.
- Changing either marks dependent position/context/proposal stale.
- Context item cannot lose source permission/provenance.
- Required contradiction survives attention trimming.
- Budget overflow produces exclusion report or blocker, not silent truncation.
- Stub cannot cite nonexistent context item.
- Unsupported substrate mapping remains generated/unsupported.
- Station cannot decide an unsupported dimension.
- Mission Proposal is rejected by any run-start command.
- Same inputs/config/providers produce same deterministic plan hash.
- Fixture request preserves “three toggles” as proposed solution, not validated intent.

## Non-goals

- Complete automated intent inference.
- Executable mission or run.
- Acceptance tests and gates.
- Self-modifying station definitions.
- Deep user-semantic profile.
- Agent framework lock-in.

## Exit gate

Given the notification request, accepted workspace model, and repository revision, produce a traceable Task Position, bounded context plan, intent/impact representations, immutable role packets, and non-executable Mission Proposal. Ambiguous category taxonomy remains an explicit question or authorized assumption. All items navigate back to evidence.

## Handoff to M4

Provide proposal revision/hash, role packets, proposed intent/invariants/impact, context plan, derivation graph, unresolved questions, capability requests, and readiness/evaluator results.
