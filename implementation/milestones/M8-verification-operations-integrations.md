---
id: IMP-M8
title: M8 Independent Verification, Acceptance, Operations, and Integrations
status: planned
type: milestone
updated: 2026-08-05
depends_on: [IMP-M7]
---

# M8 — Independent verification, acceptance, operations, and integrations

## Boundary

M8 independently verifies the exact candidate revision, evaluates all gates under snapshotted policy, records the server-owned acceptance decision, and makes the vertical slice operational through thin Cursor and GitHub surfaces.

This milestone does not expand GAUDI into additional domains, federation, or a full meta-layer cockpit.

## Required behavior

- Verification uses an environment independent from execution where required.
- Verification binds exact candidate, Mission, source commit, lockfile, and environment fingerprint.
- Gate engine combines deterministic checks, evidence coverage, reviews, independent verification, policy, and required human approval.
- Outcomes include `ACCEPTED`, `REJECTED`, `BLOCKED`, `CONFLICTED`, and `UNRESOLVED`.
- Only the kernel records acceptance.
- Cursor/VS Code extension remains a thin client.
- GitHub integration reports evidence-backed status and links; it does not redefine domain state.
- Operations include observability, backup/restore, migration, retry/dead-letter, audit export, and incident runbooks.

## Verification independence levels

```text
same_process_recheck
fresh_environment_recheck
independent_adapter
independent_model_or_reviewer
human_specialist
```

Gate configuration selects the minimum level by requirement/risk. A test rerun in the same mutable environment cannot claim stronger independence.

## Verification checks

Initial checks:

- clean checkout applies patch;
- dependency install/build/typecheck/lint;
- mission test plan and repository tests;
- changed-file/impact consistency;
- requirement/invariant/test trace coverage;
- migration apply/rollback/upgrade where relevant;
- security/static checks configured by Mission;
- no unresolved blocking review finding;
- artifact and environment hashes match;
- source/context/Mission revisions remain current.

## Acceptance decision input

The gate engine receives immutable references to:

- Mission revision and gate instances;
- Candidate Revision;
- execution trace and Completion Candidate;
- review decisions/findings/responses;
- verification results;
- policy snapshot;
- approvals and expiry;
- evidence/coverage bundle;
- staleness/invalidation state;
- adapter capability manifests.

It emits one decision with reasons and failed/unknown gate IDs. It does not average away a blocking gate.

## Tasks

### TASK-M8-001 — VerificationAdapter contract

Define prepare immutable environment, run declared checks, stream normalized evidence, finalize signed/hashed report, interrupt, and clean up. Verification adapter cannot write Candidate files.

### TASK-M8-002 — Local independent verifier

Create a fresh worktree, apply exact patch artifact, verify resulting tree hash, install from lockfile according to policy, run declared checks, collect stdout/stderr/artifacts, and fingerprint environment.

### TASK-M8-003 — Verification run state

```text
created -> preparing -> running -> completed | failed | interrupted
```

Results are immutable and bind exact candidate.

### TASK-M8-004 — Verification result normalizer

Normalize check type, command/tool version, target requirement/gate, result, duration, evidence artifact, environment, and reliability.

### TASK-M8-005 — Gate evaluation engine

Evaluate versioned gates deterministically. Required result shape:

```ts
type GateResult = {
  gateId: string;
  result: 'PASS' | 'FAIL' | 'UNKNOWN' | 'BLOCKED';
  evaluatorVersion: string;
  policySnapshotId: string;
  reasons: string[];
  evidenceRefs: string[];
};
```

Unknown required gates block acceptance unless policy explicitly defines otherwise.

### TASK-M8-006 — Acceptance decision service

Implement server-owned decision. Required logic:

- all blocking gates pass;
- required reviews approve exact candidate;
- no unresolved blocking finding;
- required verification independence achieved;
- approvals current and exact;
- evidence bundle complete;
- no stale upstream input;
- actor authorized for decision when human approval required.

Decision creates immutable acceptance evidence bundle and event.

### TASK-M8-007 — Invalidation after acceptance

Accepted candidate remains historical fact. Later upstream changes mark it `stale_for_current_context` or trigger re-verification; they do not rewrite past decision.

### TASK-M8-008 — GitHub adapter

Implement:

- repository/PR identity mapping;
- webhook signature and delivery dedupe;
- exact head/base revision capture;
- PR diff/source ingestion;
- status/check report containing GAUDI decision, failed gates, and links;
- optional review-comment synchronization using provider IDs mapped to internal finding IDs.

GitHub state is an integration projection. Internal IDs and decision records remain canonical.

### TASK-M8-009 — Cursor/VS Code extension scaffold

Build a desktop extension using stable VS Code Extension API surfaces compatible with Cursor:

- authenticate/configure GAUDI endpoint;
- detect workspace/repository/commit;
- select or create task;
- show readiness and current station;
- request compiled context;
- show intent, invariants, assumptions, unknowns, and relevant code refs;
- open evidence/lineage links;
- submit correction/escalation;
- export/copy role packet to the native coding workflow;
- show run/review/verification status.

Use commands, Tree View, status bar, and ordinary webview only where necessary. Do not depend on undocumented Cursor internals.

### TASK-M8-010 — Extension trust and safety

Respect workspace trust, do not run commands automatically, avoid storing long-lived tokens in settings/plaintext, validate server responses, and keep semantic state server-side. Test multi-root and detached/no-Git states.

### TASK-M8-011 — End-to-end operator workflow

CLI/API/extension can:

1. create task from reference request;
2. inspect/block/approve intent assumption;
3. compile impact/context/Mission;
4. execute in isolation;
5. inspect candidate/evidence;
6. review/fix/re-review;
7. independently verify;
8. decide acceptance;
9. publish GitHub status.

### TASK-M8-012 — Observability

Implement metrics/logs/traces for command latency/failure, outbox lag/dead letters, station status, context size/exclusions, model/tool usage, run budgets, evidence gaps, review cycles, verification results, and gate outcomes.

Never use unbounded/high-cardinality source content as metric labels.

### TASK-M8-013 — Backup, restore, and audit export

Document and test SQLite backup/restore, artifact consistency check, event/audit export, and recovery to a clean environment. Restoration verifies hashes and foreign keys.

### TASK-M8-014 — Operational runbooks

Create runbooks for:

- database unavailable/corrupt;
- outbox backlog/poison message;
- source connector authorization revoked;
- stale workspace model;
- execution worker loss;
- leaked or misconfigured credential;
- verification disagreement;
- incorrect accepted decision requiring supersession.

### TASK-M8-015 — Security and privacy review

Threat-model source ingestion, prompt injection, tool authorization, tenant isolation, artifact access, webhooks, extension auth, secret handling, log retention, and deletion/export requirements. Blocking findings return through M7.

### TASK-M8-016 — Production readiness test

From clean restore, run the full vertical slice, simulate worker crash and webhook duplicate, restore backup, reconstruct acceptance evidence, and verify GitHub/extension projections match canonical state.

## Required tests

- Verification environment is fresh and candidate hash exact.
- Evidence from execution cannot masquerade as independent verification.
- Unknown required gate blocks.
- Review approval for prior revision does not satisfy current candidate.
- Expired human approval blocks acceptance.
- Server rejects client attempt to set accepted status.
- GitHub duplicate webhook produces one internal event.
- PR head change marks assessment stale.
- Extension never runs unapproved shell command.
- Workspace trust denial degrades safely.
- Backup restore reconstructs exact decision/evidence hashes.
- Dead-letter and retry retain correlation/causation.
- Full reference workflow navigates from source request to acceptance and backward.

## Non-goals

- Automatic merge or deployment by default.
- Full browser-based cockpit.
- Marketplace, generic station SDK, or external domain libraries.
- Cross-Holodeck federation.
- Multi-tenant hosted commercial hardening beyond documented baseline.
- Claim that one accepted candidate proves general semantic quality.

## Exit gate

Run the reference request end to end through Cursor/CLI and GitHub-backed repository state. Produce an accepted or correctly blocked decision from exact immutable evidence. Reconstruct the decision after backup restore and show that neither editor, executor, reviewer, nor GitHub status can independently create acceptance.

## Post-M8 expansion gates

Only after measured results:

1. Replace deterministic intelligence stubs with evaluated provider implementations.
2. Add another real repository/language profile.
3. Add Jira/Docs source adapter.
4. Add minimal cockpit for claims, lineage, conflicts, and governance.
5. Evaluate PostgreSQL dialect and hosted deployment.
6. Generalize station SDK from at least two validated station libraries.

Each expansion needs its own ADR and benchmark; none is implied by M8 completion.
