---
id: IMP-M7
title: M7 Review and Revision
status: planned
type: milestone
updated: 2026-08-05
depends_on: [IMP-M6]
---

# M7 — Review and revision

## Boundary

M7 provides first-class, revision-oriented review. Reviewers inspect immutable candidate revisions through role-specific packets, issue structured findings, receive per-finding responses, and re-review new revisions. Review approval remains distinct from final acceptance.

## Required behavior

- Every review targets an immutable Candidate Revision.
- Reviewers receive task grand-scheme context plus jurisdiction-specific detail.
- Findings have semantic and evidence/code anchors.
- Worker responds to every actionable finding.
- Fixes create a new Candidate Revision; findings retain original anchors and resolution link.
- Independent review occurs before adversarial synthesis where configured.
- Scope correction is separate from ordinary code correction.
- Unresolved disagreement escalates through bounded policy.

## Review jurisdictions

Initial jurisdictions:

```text
intent_fidelity
architecture_impact
implementation_quality
test_adequacy
security
data_migration
governance_evidence
```

A reviewer may return `OUTSIDE_JURISDICTION` with a routing suggestion rather than invent expertise.

## Review Position Packet

Contains:

- immutable candidate/mission/source revisions;
- task purpose and feature intent;
- relevant requirements/invariants/non-goals;
- predicted and actual impact;
- patch and changed-element views;
- tests/evidence/coverage;
- assumptions, unknowns, prior findings/responses;
- reviewer jurisdiction and requested output schema;
- permissions and prohibited actions.

Packets differ by jurisdiction but share a common packet identity/hash.

## Finding schema

```ts
type ReviewFinding = {
  findingKey: string;
  severity: 'blocking' | 'major' | 'minor' | 'note';
  jurisdiction: string;
  title: string;
  violatedInvariantIds: string[];
  semanticAnchor: { type: string; id: string; revision: number };
  evidenceAnchor: { artifactId: string; locator: string } | null;
  explanation: string;
  requestedOutcome: string;
  evidenceRefs: string[];
};
```

Vague “please improve” findings without anchor/outcome fail schema validation.

## Tasks

### TASK-M7-001 — Candidate revision model

Implement parent-linked immutable revisions and patch/artifact hashes. Revision creation requires an execution or review-response derivation.

### TASK-M7-002 — Review round state machine

```text
open -> awaiting_responses -> rereview -> approved | changes_required | escalated | closed
```

One candidate can have parallel assignments; round closure waits for policy-required jurisdictions, not all possible reviewers.

### TASK-M7-003 — Reviewer assignment/authority

Validate reviewer role, independence constraints, conflicts of interest where configured, jurisdiction, target revision, and packet permissions.

### TASK-M7-004 — Review packet compiler

Use M3 context machinery with a review station constitution. Always include grand-scheme purpose, critical invariants, and candidate identity; budget jurisdiction-specific detail.

### TASK-M7-005 — Finding service

Validate finding anchors, severity, jurisdiction, requested outcome, evidence, and deduplicate exact repeated findings without collapsing materially different rationale.

### TASK-M7-006 — Finding response service

Implement response types:

```text
fixed
accepted_not_fixed
disagreed
escalated
```

`fixed` references new candidate revision and evidence. `accepted_not_fixed` requires authorized scope decision. `disagreed` requires counter-evidence. `escalated` names required authority.

### TASK-M7-007 — Revision execution path

Compile a bounded fix packet from selected findings, run through M5, assemble through M6, and create child Candidate Revision. Do not modify original candidate.

### TASK-M7-008 — Re-review mapping

For each prior finding, classify on the new revision:

```text
resolved
partially_resolved
still_present
superseded_by_scope_change
cannot_reproduce
```

Retain previous reviewer identity and original evidence.

### TASK-M7-009 — Independent-first review

Support multiple reviewers receiving packets without seeing each other's findings until initial submission. Afterward, optional adversarial synthesis detects conflicts/omissions.

### TASK-M7-010 — Review decision service

Reviewers approve jurisdiction or request changes. Decision binds exact candidate revision and cannot transfer to child revision automatically.

### TASK-M7-011 — Escalation policy

Bound cycles by maximum rounds/time/severity rules. Product-scope conflicts route to product authority; security uncertainty to security authority; unresolved worker/reviewer disagreement remains visible.

### TASK-M7-012 — Review API/CLI and GitHub-ready model

Expose review round, assignments, findings, responses, revision comparison, and decisions. Keep provider-neutral; GitHub comments arrive M8 adapter.

### TASK-M7-013 — Adversarial review fixtures

Include vague finding, stale candidate review, invalid code anchor, unauthorized scope waiver, reviewer conflict, repeated cycles, conflicting reviewers, and fix that resolves code but violates intent.

## Required tests

- Finding cannot target mutable/latest alias; exact revision required.
- New revision does not inherit approval automatically.
- Reviewer outside jurisdiction cannot approve required jurisdiction.
- Every blocking/major finding requires response before round approval.
- `fixed` without new revision/evidence rejects.
- Unauthorized `accepted_not_fixed` rejects.
- Independent reviewers cannot see peer initial findings.
- Review cycle limit escalates without discarding findings.
- Scope change invalidates relevant upstream mission approval rather than being treated as ordinary fix.
- Full history reconstructs candidate -> finding -> response -> revision -> re-review.

## Non-goals

- Final gate decision.
- Trusting one reviewer as universal authority.
- Provider-specific comment formatting in domain model.
- Automatic silent conflict resolution.

## Exit gate

Open independent reviews for the reference Candidate, record anchored findings, execute a bounded fix into a child revision, respond and re-review each finding, and produce jurisdiction decisions. Demonstrate that review approval alone cannot accept the candidate.

## Handoff to M8

Provide exact candidate revision, complete review graph, jurisdiction decisions, unresolved/escalated findings, evidence bundle, policy/approval state, and independent-verification requirements.
