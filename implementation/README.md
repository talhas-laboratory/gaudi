---
id: IMP-MANUAL-INDEX
title: GAUDI Implementation Manual
status: accepted
type: implementation-index
updated: 2026-08-05
depends_on: [CTX-INDEX, IMP-SEQUENCE]
---

# GAUDI implementation manual

This manual converts the canonical `context/` corpus into bounded implementation increments that a lighter coding model can execute safely. It is an execution specification, not a substitute for the product and architecture context.

## Outcome

After M8, the repository should contain a governed modular monolith, a worker process, a command-line/operator interface, a thin Cursor/VS Code extension, and GitHub integration capable of running this path:

`feature request -> task position -> intent -> impact model -> mission proposal -> requirements/tests/gates -> isolated execution -> evidence-backed completion -> review/revision -> independent verification -> acceptance`

Every state change must remain tenant-bound, revisioned, provenance-linked, authority-checked, and reconstructable.

## Milestone map

| Milestone | Capability | Exit artifact |
|---|---|---|
| M0 | Context and repository foundation | Canonical corpus, manual, toolchain decision |
| M1 | Durable governance kernel | Legal, auditable command/state/event runtime |
| M2 | Workspace genesis and source evidence | Versioned workspace/repository model |
| M3 | Task understanding, context, and mission compilation | Immutable role packets and non-executable Mission Proposal |
| M4 | Requirements, tests, and gates | Approved executable Mission with traceable acceptance contract |
| M5 | Controlled execution | Isolated adapter-driven run with normalized trace |
| M6 | Evidence and completion | Structured Completion Candidate with coverage evidence |
| M7 | Review and revision | Immutable review rounds, findings, responses, candidate revisions |
| M8 | Independent verification, acceptance, operations, and tool surfaces | Server-owned decision plus Cursor/GitHub operational slice |

M2–M6 must first be implemented as one thin end-to-end path using deterministic intelligence stubs. Only then broaden each milestone.

## Required reading for every implementation task

1. [`../AGENTS.md`](../AGENTS.md)
2. [`../context/README.md`](../context/README.md)
3. [`00-lighter-model-execution-protocol.md`](00-lighter-model-execution-protocol.md)
4. [`01-target-architecture-and-stack.md`](01-target-architecture-and-stack.md)
5. [`02-repository-layout.md`](02-repository-layout.md)
6. [`03-cross-cutting-contracts.md`](03-cross-cutting-contracts.md)
7. [`04-data-model.md`](04-data-model.md)
8. [`05-api-command-event-contracts.md`](05-api-command-event-contracts.md)
9. [`06-testing-quality-and-evidence.md`](06-testing-quality-and-evidence.md)
10. The active milestone file and one assigned task from [`taskboard.yaml`](taskboard.yaml)

## Execution rule

Never instruct a lighter model to “build M3” or “implement the context compiler.” Assign exactly one task ID. Each task must fit one reviewable change, name its permitted files, state prerequisites, list invariants, prescribe tests, and end with a structured handoff.

## Milestone playbooks

- [`milestones/M0-foundation.md`](milestones/M0-foundation.md)
- [`milestones/M1-governance-kernel.md`](milestones/M1-governance-kernel.md)
- [`milestones/M2-workspace-genesis.md`](milestones/M2-workspace-genesis.md)
- [`milestones/M3-context-mission-compiler.md`](milestones/M3-context-mission-compiler.md)
- [`milestones/M4-requirements-tests-gates.md`](milestones/M4-requirements-tests-gates.md)
- [`milestones/M5-controlled-execution.md`](milestones/M5-controlled-execution.md)
- [`milestones/M6-evidence-completion.md`](milestones/M6-evidence-completion.md)
- [`milestones/M7-review-revision.md`](milestones/M7-review-revision.md)
- [`milestones/M8-verification-operations-integrations.md`](milestones/M8-verification-operations-integrations.md)

## Reference material

- [`reference/vertical-slice.md`](reference/vertical-slice.md): exact first end-to-end slice
- [`reference/traceability-matrix.md`](reference/traceability-matrix.md): context invariant to milestone/test mapping
- [`templates/task-packet.md`](templates/task-packet.md): prompt/input contract for a worker model
- [`templates/handoff-packet.md`](templates/handoff-packet.md): required worker output
- [`templates/review-packet.md`](templates/review-packet.md): reviewer input and finding contract

## Progress accounting

`taskboard.yaml` is the machine-readable execution order. A task becomes `done` only when:

- its code and migrations exist;
- prescribed tests pass;
- its invariant evidence is recorded;
- documentation and API schemas are updated;
- a reviewer confirms scope and correctness;
- no unresolved finding of blocking severity remains.

Milestone completion is a separate gate. Completing all tasks does not automatically satisfy the milestone exit criteria.
