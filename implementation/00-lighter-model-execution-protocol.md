---
id: IMP-EXECUTION-PROTOCOL
title: Lighter Model Execution Protocol
status: binding
type: agent-protocol
updated: 2026-08-05
---

# Lighter model execution protocol

## Purpose

This protocol reduces ambiguity, scope drift, and accidental architectural changes when implementation is performed by a model with limited context or planning ability.

## One-task rule

A worker receives one `TASK-*` from `taskboard.yaml`. It must not begin dependent or adjacent tasks. If the requested change cannot be completed within the assigned scope, the worker returns `INTERRUPTED` with a precise blocker.

Recommended task size:

- 1–6 production files;
- 1 migration at most;
- one primary behavior;
- one explicit rollback boundary;
- tests runnable in under five minutes locally;
- no more than one new architectural abstraction.

Split work when these limits are exceeded.

## Mandatory worker input

Every task packet contains:

- task ID and milestone;
- objective stated as observable behavior;
- exact prerequisite task IDs;
- allowed and forbidden file paths;
- canonical context IDs;
- current repository revision;
- records, commands, events, and API contracts involved;
- invariants and authority rules;
- prescribed implementation steps;
- required tests and fixtures;
- definition of done;
- explicit non-goals;
- expected handoff format.

Do not give a worker the entire conversation as its primary instruction. Retrieve only the required canonical documents and task packet.

## Worker procedure

### 1. Establish position

The worker must report:

- current branch/commit;
- files inspected;
- prerequisite artifacts found;
- relevant invariants;
- any mismatch between task packet and repository.

Stop immediately if a prerequisite is missing or the repository revision differs materially from the packet.

### 2. Restate the contract

Before editing, write a five-part mini-plan:

1. behavior to add;
2. data or API contract affected;
3. files to change;
4. tests to add;
5. conditions that cause refusal or interruption.

This is not a new design phase. It verifies task comprehension.

### 3. Implement smallest coherent change

- Define or update schemas before orchestration logic.
- Implement domain behavior before transport handlers.
- Keep deterministic policy separate from model judgment.
- Preserve immutable accepted revisions.
- Use repository clock/ID/transaction interfaces; do not call nondeterministic globals in domain code.
- Emit domain events in the same transaction as state changes.
- Keep external adapters behind capability interfaces.
- Add no dependency without task authorization and a recorded reason.

### 4. Test in layers

Run the narrow test first, then package tests, then workspace checks. Do not claim success if a broader required check was skipped. Record exact commands and exit results.

### 5. Self-review the diff

Check:

- only allowed paths changed;
- no unrelated formatting churn;
- no hidden authority or policy decision entered application code;
- failures are typed and visible;
- every new state transition has a test;
- every stored record is tenant-scoped and revisioned where required;
- APIs reject unknown fields and invalid enums;
- logs do not contain secrets or private source content;
- documentation matches actual enforcement.

### 6. Produce handoff

Use `templates/handoff-packet.md`. A process exit code, generated prose, or passing unit test does not itself establish semantic completion.

## Stop conditions

Return `INTERRUPTED` rather than improvising when:

- canonical documents conflict;
- an open question must be resolved to proceed;
- a database migration would destroy or reinterpret stored data;
- a new permission, authority, or policy category is required;
- an API contract would break an earlier milestone;
- the task requires access outside its declared capability;
- required tests cannot run;
- a source or repository revision is stale;
- the requested result would violate a binding invariant.

## Prohibited shortcuts

- Do not store core domain state in unversioned JSON blobs.
- Do not use an LLM response as an authorization decision.
- Do not mark a run complete because a process exited successfully.
- Do not mutate accepted revisions in place.
- Do not infer tenant/workspace from ambient state.
- Do not catch and discard domain errors.
- Do not create “temporary” bypasses around gate or evaluator checks.
- Do not expose raw chain-of-thought as derivation.
- Do not implement mock behavior in production code without an explicit adapter boundary.
- Do not broaden the ontology beyond the active software profile.

## Reviewer protocol

The reviewer receives an immutable candidate revision and a Review Position Packet. It reviews only within declared jurisdiction, but must understand the task’s role in the full system.

Findings contain:

- stable finding ID;
- severity: `blocking`, `major`, `minor`, or `note`;
- jurisdiction;
- semantic anchor and code/evidence anchor;
- violated invariant or expected outcome;
- requested correction;
- evidence.

The worker responds to each finding with one of:

- `fixed` plus revision and evidence;
- `accepted_not_fixed` plus authorized scope decision;
- `disagreed` plus counter-evidence;
- `escalated` plus required authority.

Review approval is not final acceptance. M8 gate evaluation owns acceptance.

## Context-budget guidance

For a lighter model, assemble context in this order:

1. Task packet.
2. Directly relevant schemas/interfaces.
3. One milestone section.
4. Cited canonical context IDs.
5. Relevant tests and neighboring implementation.
6. Only then additional source material.

Prefer exact excerpts and paths over narrative summaries. Remove completed or irrelevant material between tasks.
