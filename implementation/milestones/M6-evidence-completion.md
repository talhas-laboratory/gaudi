---
id: IMP-M6
title: M6 Evidence and Completion Candidates
status: planned
type: milestone
updated: 2026-08-05
depends_on: [IMP-M5]
---

# M6 — Evidence and completion candidates

## Boundary

M6 converts an `execution_finished` run into a structured, evidence-backed Completion Candidate or an explicit incomplete/interrupted result. It checks trace consistency and coverage but does not perform code review, independent verification, or final acceptance.

## Required behavior

- Verify trace continuity and environment/source identity.
- Separate completion claims from supporting evidence.
- Link evidence to requirements, tests, gates, files, and invariants.
- Assess coverage and expose gaps.
- Produce immutable candidate revisions.
- Reject unsupported completion claims even if agent says work is done.

## Completion Candidate

Contains:

- exact run and Mission revision;
- source/base commit and patch artifact;
- execution summary as a generated statement;
- list of completion claims;
- changed elements/files;
- decisions and assumptions introduced during execution;
- test/check results;
- evidence links;
- requirement/invariant/test/impact coverage;
- trace consistency result;
- unresolved gaps and interruptions;
- determination/status;
- immutable content hash.

## Evidence reliability

Initial evidence kinds and default strength:

1. Deterministic tool result tied to exact candidate/environment.
2. Repository diff/content hash.
3. Independent source/policy/requirement reference.
4. Normalized execution trace with artifact.
5. Agent report with cited artifact.
6. Uncited agent assertion.

Lower-ranked evidence can explain but may not satisfy critical gates alone.

## Coverage dimensions

- requirement coverage;
- acceptance-test coverage;
- invariant coverage;
- predicted impact coverage;
- changed-file explanation coverage;
- trace completeness;
- evidence reliability;
- unresolved assumption coverage.

Coverage is relational, not merely a percentage. Critical uncovered items block candidate readiness even if numeric coverage is high.

## Tasks

### TASK-M6-001 — Evidence schemas/store

Implement evidence items, immutable artifacts, evidence links, reliability, exact revision/environment binding, and query API.

### TASK-M6-002 — Trace consistency evaluator

Check contiguous sequence, start/finish events, command result pairing, file-change/patch agreement, test start/finish pairing, artifact hashes, base commit, and no post-finish activity.

### TASK-M6-003 — Patch/change inventory

Parse patch into changed files/hunks; map to M2 code elements where possible; record additions/deletions/renames and elements outside predicted impact.

### TASK-M6-004 — Completion claim schema

Define typed claims such as:

```text
requirement_implemented
test_added
test_passed
invariant_preserved
risk_mitigated
migration_provided
documentation_updated
```

Claims cite target and evidence; uncited claims remain unsupported.

### TASK-M6-005 — Evidence collector

Normalize run trace artifacts, test outputs, patch, generated files, and executor worklog into evidence items. Raw outputs remain immutable.

### TASK-M6-006 — Requirement/test coverage mapper

Map completion claims/evidence to M4 requirements and cases. Deterministic keys first; model-proposed semantic mappings remain generated until evaluated.

### TASK-M6-007 — Impact/diff consistency evaluator

Compare predicted affected elements with actual changes:

- predicted and changed;
- predicted but unchanged;
- changed but unpredicted;
- indirectly affected/test-only;
- unexplained.

Unexpected changes require explanation, not automatic rejection.

### TASK-M6-008 — Candidate assembler

Create immutable Completion Candidate only after trace consistency passes or explicitly record a failed candidate with reasons. Candidate status:

```text
draft -> evidence_ready | incomplete | conflicted -> submitted
```

Submission freezes the candidate revision for review.

### TASK-M6-009 — Completion readiness evaluator

Check critical evidence coverage, unsupported claims, unresolved run interruption, stale inputs, trace gaps, and required artifact presence. Result is `READY_FOR_REVIEW`, `INCOMPLETE`, `CONFLICTED`, or `BLOCKED`.

### TASK-M6-010 — Candidate API/CLI

Expose assemble, inspect evidence/coverage, submit, and export Review Position Packet seed. No final acceptance command.

### TASK-M6-011 — Adversarial candidate fixtures

Variants:

- exit zero with no patch;
- passing tests for wrong behavior;
- patch differs from trace;
- changed unexpected security file;
- one critical invariant untested;
- fabricated evidence ID;
- test output from wrong candidate revision.

## Required tests

- Fabricated/nonexistent evidence rejected.
- Evidence from different candidate/environment cannot satisfy claim.
- Missing trace sequence blocks readiness.
- Patch inventory matches artifact hash.
- Critical uncovered requirement blocks despite high aggregate coverage.
- Unpredicted changed file becomes explicit finding input.
- Agent report alone cannot establish deterministic test pass.
- Submitted candidate revision is immutable.
- Reference candidate traces every requirement/test/invariant to evidence or explicit gap.

## Non-goals

- Code-quality review.
- Adjudicating reviewer disagreement.
- Independently re-running tests.
- Acceptance or merge.

## Exit gate

Transform the reference execution into a submitted immutable Completion Candidate with trace-consistent patch, requirement/test/invariant coverage, and evidence bundle. Demonstrate rejection or incomplete status for all adversarial fixtures.

## Handoff to M7

Provide candidate revision/hash, Review Position Packet, mission/context summaries, patch/change inventory, coverage report, evidence bundle, unknowns, and predicted-versus-actual impact comparison.
