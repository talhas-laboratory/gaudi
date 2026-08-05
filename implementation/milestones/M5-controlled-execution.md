---
id: IMP-M5
title: M5 Controlled Execution
status: planned
type: milestone
updated: 2026-08-05
depends_on: [IMP-M4]
---

# M5 — Controlled execution

## Boundary

M5 executes an accepted Mission in an isolated environment through a capability-checked adapter and records a normalized trace. It does not decide whether the work is complete or acceptable.

## Required behavior

- Start only an accepted, current Mission revision.
- Create isolated repository worktree/environment pinned to source commit.
- Bind explicit permissions, budgets, tools, and output schema.
- Record environment fingerprint and adapter capability manifest.
- Normalize model/agent actions into an append-only trace.
- Enforce cancellation, timeout, budget, and prohibited capability policies.
- Return an interruption or execution result without converting process success into semantic success.

## Run state machine

```text
created
  -> preparing
  -> running
  -> interrupted | failed | execution_finished
```

Only M6 may move an execution result toward a completion candidate. M8 owns accepted/rejected.

## Environment fingerprint

Include:

- repository commit/tree hash;
- worktree identifier and cleanliness;
- runtime/OS/architecture;
- lockfile hash;
- installed dependency hash or reproducible install evidence;
- relevant tool versions;
- environment variable names/classifications, never secret values;
- adapter/version/capabilities;
- mission packet hash;
- start policy snapshot.

## Normalized trace entry types

```text
run_started
context_loaded
tool_requested
tool_authorized
tool_denied
command_started
command_finished
file_read
file_changed
test_started
test_finished
artifact_created
assumption_recorded
decision_proposed
budget_updated
interruption_requested
run_finished
```

Trace stores explicit worklog/evidence, not private hidden reasoning.

## Tasks

### TASK-M5-001 — ExecutionAdapter contract

Define capabilities for create environment, load immutable packet, execute, stream normalized events, interrupt, collect result, and clean up. Include failure/recovery semantics.

### TASK-M5-002 — Local isolated worktree adapter

Create a temporary Git worktree from exact commit, verify clean state, restrict paths, record base, collect patch, and clean up safely. Never operate directly on source checkout.

### TASK-M5-003 — Environment preparation

Implement dependency-install policy, allowlisted commands/tools, environment fingerprint, disk/time/process budgets, and no-secret logging.

Initial fixture may skip network install using vendored/minimal project but must record this as capability constraint.

### TASK-M5-004 — StartRun command/evaluator

Validate mission status/currentness, actor/adapter authority, capability match, approval validity, environment availability, and no active duplicate run unless policy permits.

### TASK-M5-005 — Run persistence/state transitions

Implement revisioned run aggregate and legal transitions. Starting environment is external side effect triggered after durable `RunStartRequested`; failure becomes explicit state/event.

### TASK-M5-006 — Trace ingestion

Validate ordered sequence, event type schema, artifact refs, timestamps, and content hashes. Duplicate sequence with same hash is idempotent; conflicting duplicate interrupts run.

### TASK-M5-007 — Budget enforcement

Implement wall time, command count, tool call, output bytes, disk, and optional model-token budgets. Exceeding budget records evidence and interrupts through adapter.

### TASK-M5-008 — Permission/tool broker

Check every capability request against snapshotted run permissions. High-risk or undeclared requests deny or require approval; actor cannot broaden its own permission.

### TASK-M5-009 — Deterministic execution stub

Apply a known patch to the reference fixture, emit trace, run known tests, and return execution result. Include variants: clean finish, failed command, budget exceeded, illegal tool request, and process crash.

### TASK-M5-010 — Agent process adapter

After stub contract passes, implement one local coding-agent/command adapter behind the same interface. The exact provider is replaceable; its native events are normalized.

### TASK-M5-011 — Interruption/recovery

Operator/user cancellation, heartbeat loss, worker crash, stale lease, and environment disappearance produce typed interruption. Recovery never resumes blindly; policy decides resume from immutable checkpoint or start new run.

### TASK-M5-012 — Execution API/CLI

Expose start, status, trace query, interrupt, artifact query, and cleanup diagnostics. No endpoint marks completion or acceptance.

## Required tests

- Mission Proposal cannot start a run.
- Changed/stale repository revision blocks start.
- Incompatible adapter capability blocks start.
- Worktree base exactly matches mission commit.
- Source checkout remains untouched.
- Illegal tool request is denied and traced.
- Budget overrun interrupts and prevents further authorized operations.
- Duplicate trace delivery is idempotent; conflict blocks.
- Process exit zero yields `execution_finished`, never `completed`/`accepted`.
- Crash after environment creation is recoverable/cleanable.
- Secret values do not appear in logs/artifacts.

## Non-goals

- Evaluating requirement coverage.
- Reviewing code quality.
- Accepting completion.
- Multi-agent collaboration in one run.
- Arbitrary container/cloud execution initially.

## Exit gate

Start the accepted reference Mission, create an isolated worktree, run deterministic executor, produce patch and normalized trace under permissions/budgets, finish execution, and demonstrate interruption/recovery. Kernel state remains authoritative throughout.

## Handoff to M6

Provide run revision/state, mission/base revision, environment fingerprint, complete trace range/hash, patch/artifacts, command/test raw results, interruptions, budget report, and adapter manifest.
