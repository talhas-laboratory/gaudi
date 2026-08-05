---
id: IMP-M4
title: M4 Requirements, Tests, and Gates
status: planned
type: milestone
updated: 2026-08-05
depends_on: [IMP-M3]
---

# M4 — Requirements, tests, and gates

## Boundary

M4 transforms an approved Mission Proposal into explicit requirements, acceptance tests, gate instances, capability constraints, and an executable immutable Mission revision. It does not run the mission.

## Required behavior

- Every requirement traces to intent, evidence, policy, architecture, risk, or an explicitly authorized assumption.
- Test cases use independent upstream oracles where possible rather than mirror implementation.
- Gates are versioned code-defined evaluators with configured parameters.
- Mission acceptance checks authority, readiness, evidence coverage, capability availability, approvals, and stale inputs.
- An accepted mission cannot be mutated; changes create a new revision and invalidate prior approvals as configured.

## Requirement types

```text
behavioral
invariant
interface
data
migration
security
performance
operational
observability
non_goal
```

Each requirement contains:

- stable key within mission revision;
- normative statement;
- rationale;
- priority/criticality;
- scope and actors;
- determination and epistemic status;
- upstream links;
- verification method;
- owner/authority;
- unresolved condition if any.

## Test-case types

```text
acceptance
invariant
regression
failure
migration
security
contract
observability
```

Every case declares oracle type:

```text
source_specification
policy
independent_reference
deterministic_property
approved_example
human_judgment
```

`implementation_snapshot` cannot be the sole oracle for behavior acceptance.

## Gate types

Initial gates:

- `InputReadinessGate`
- `AuthorityGate`
- `RequirementCoverageGate`
- `TestPlanAdequacyGate`
- `CapabilityGate`
- `InvariantGate`
- `EvidencePolicyGate`
- `HumanApprovalGate`

Gate definitions are code/versioned; parameters include thresholds, required roles, severities, expiry, and scope.

## Tasks

### TASK-M4-001 — Requirement schemas and persistence

Implement requirement records, immutable sets per proposal revision, upstream links, determination, and requirement-set hash.

### TASK-M4-002 — Requirement derivation service

Consume only approved M3 representations and mapping registry. Deterministic stub derives fixture requirements. Generated candidates require evaluator/approval before mission acceptance.

### TASK-M4-003 — Requirement contradiction and coverage evaluator

Detect duplicate/inconsistent requirements, missing critical intent/invariant coverage, unsupported precision, and unresolved blockers.

### TASK-M4-004 — Test-plan schemas and persistence

Implement plan/case/preconditions/steps/expected/oracle/upstream links. Ensure test keys stable within a revision.

### TASK-M4-005 — Intent-to-test derivation

Map:

```text
intent outcome -> acceptance case
invariant/policy -> invariant/security case
incident/risk -> regression/failure case
architecture/data change -> contract/migration case
```

Record mapping implementation/version and determination.

### TASK-M4-006 — Test adequacy evaluator

Check requirement coverage, oracle independence, positive/negative/failure paths, critical invariant cases, and untestable requirement escalation.

### TASK-M4-007 — Gate registry/runtime

Implement code-defined evaluator registration, versioning, parameter schema validation, `all/any/atLeast` composition, stable result, and reason/evidence refs.

### TASK-M4-008 — Capability requirement compiler

Translate mission operations into required adapter capabilities, versions, resource limits, permissions, environment needs, and verification independence requirements.

### TASK-M4-009 — Mission revision assembler

Assemble immutable mission packet:

- approved outcome/scope;
- requirements and tests;
- gates;
- execution role packet;
- source/model/repository revisions;
- capabilities, permissions, budgets;
- required artifacts/evidence;
- escalation and interruption policy;
- policy/evaluator snapshots;
- content hash.

### TASK-M4-010 — AcceptMission command/evaluator

Require current source inputs, no blocking unresolved question, authorized actor, valid approvals, requirement/test coverage, valid gates, and available compatible adapters. Acceptance emits `MissionAccepted`.

### TASK-M4-011 — Revision and invalidation

Proposal/requirement/test/gate change creates a new mission revision. Prior run eligibility and approvals are re-evaluated; accepted past revisions remain auditable.

### TASK-M4-012 — Reference mission fixture

Create expected requirements and cases for optional categories, protected security messages, migration, cache invalidation, workspace isolation, and safe unknown-category behavior.

## Required tests

- Every accepted requirement has upstream trace.
- A policy-derived invariant cannot be downgraded by generated product text.
- Undertermined exact design blocks or remains parameterized.
- Every critical requirement has at least one valid test or explicit approved human verification.
- Test mirroring only generated implementation fails adequacy.
- Missing execution capability blocks mission acceptance.
- Approval for proposal revision N does not accept altered N+1.
- Gate result includes evaluator and policy snapshot versions.
- Accepted mission bytes/hash remain immutable.
- Reference mission can be navigated request -> requirement -> test -> gate.

## Non-goals

- Running tests or code.
- Generating production implementation.
- Letting model define gate logic at runtime.
- Perfect automatic test oracle generation.

## Exit gate

Convert the reference Mission Proposal into an accepted immutable Mission with traceable requirements, independent acceptance/failure tests, capability/permission budget, and gate plan. Demonstrate rejection for stale source, missing security test, and incompatible execution adapter.

## Handoff to M5

Provide exact Mission revision/hash, execution packet, repository commit, required capabilities, permissions, budgets, expected artifacts, tests/gates, interruption policy, and policy/evaluator snapshots.
