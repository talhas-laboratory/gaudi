---
id: IMP-M0
title: M0 Repository and Specification Foundation
status: active
type: milestone
updated: 2026-08-05
---

# M0 — Repository and specification foundation

## Boundary

M0 establishes trusted instructions, toolchain, repository checks, and the reference fixture. It does not implement runtime domain behavior.

The canonical context corpus is complete. Remaining M0 work is technical scaffolding and conversion of open implementation assumptions into ADRs.

## Inputs

- `context/` corpus and original source material.
- This implementation manual.
- Empty application/package directories are not assumed.

## Outputs

- pinned Node/pnpm toolchain;
- strict TypeScript workspace;
- root verification commands;
- formatting, linting, and architecture rules;
- test runner and temporary-directory fixture utilities;
- ADRs for toolchain, modular monolith, schema library, SQL layer, and local database;
- checked-in vertical-slice fixture description;
- CI skeleton running root checks;
- machine-readable taskboard validation.

## Tasks

### TASK-M0-001 — Record technical ADRs

Create:

```text
docs/adr/0001-typescript-modular-monolith.md
docs/adr/0002-json-schema-contracts.md
docs/adr/0003-kysely-explicit-migrations.md
docs/adr/0004-sqlite-first-postgres-target.md
docs/adr/0005-command-event-outbox.md
```

Each ADR states context IDs, decision, alternatives, consequences, reconsideration triggers, and exact pinned version when applicable.

Tests: ADR index/link check.

### TASK-M0-002 — Scaffold workspace

Create root `package.json`, `pnpm-workspace.yaml`, `.npmrc`, Node version file, TypeScript base config, formatter, linter, ignore files, and workspace scripts.

Rules:

- ESM or CommonJS choice must be consistent; prefer ESM.
- TypeScript composite projects or workspace build graph must prevent implicit cross-package imports.
- No application package is created until its first behavior task.

Tests: clean install, typecheck on a minimal contracts package, lockfile reproducibility.

### TASK-M0-003 — Create contracts seed

Create `packages/contracts` with:

- branded ID string schemas;
- timestamp schema;
- `RecordMeta`, `CommandEnvelope`, `EventEnvelope`, `ErrorEnvelope`;
- epistemic and determination enums;
- schema serialization and hash fixture.

Tests: invalid IDs/timestamps/enums rejected; JSON Schema snapshots stable.

### TASK-M0-004 — Create test infrastructure

Create deterministic `FixedClock`, `SequenceIdGenerator`, temporary directory helper, SQLite database lifecycle helper placeholder, and fixture loader.

Tests: parallel tests do not share state; cleanup occurs on success/failure.

### TASK-M0-005 — Create architecture enforcement

Add a test or lint rule that rejects:

- domain imports from apps/adapters;
- deep package imports;
- cross-module SQL access;
- imports from `context/` or `implementation/` as runtime code.

Tests: deliberately invalid fixture is detected.

### TASK-M0-006 — Encode reference fixture

Create `fixtures/vertical-slice/notification-preferences/` containing:

- raw request;
- product evidence;
- security policy;
- prior workspace-scope decision;
- cache incident;
- tiny TypeScript sample repository with model/API/delivery/UI/test elements;
- expected intent, impact paths, requirements, tests, and deliberate ambiguity;
- manifest with source authority and revision hashes.

Do not implement an answer generator. This fixture becomes the benchmark used in every milestone.

### TASK-M0-007 — Create CI skeleton

CI runs install, generated-file check, lint, typecheck, architecture tests, unit tests, and documentation link validation.

Pin actions by immutable commit where practical. Use least privilege. No repository write permission in ordinary checks.

### TASK-M0-008 — Validate taskboard/manual

Add a script that parses `implementation/taskboard.yaml` and verifies:

- unique task IDs;
- known milestone IDs;
- all dependencies exist;
- acyclic task dependencies;
- required fields and context IDs;
- referenced documents and task packets exist.

## Acceptance tests

1. Fresh clone plus one documented bootstrap command installs successfully.
2. `pnpm verify` passes.
3. Altering a schema without regenerating checked-in artifacts fails CI.
4. An illegal import fixture fails the architecture test.
5. Taskboard validator reports a synthetic cycle.
6. Reference fixture hashes match its manifest.

## Non-goals

- Database domain schema.
- HTTP server.
- LLM integration.
- Repository indexer.
- Placeholder implementations for future modules.

## Exit gate

M0 completes when a lighter model can check out the repository, run one command, understand task routing, execute a seed contract test, and reproduce the reference fixture without unstated local setup.

## Handoff to M1

Provide pinned toolchain versions, ADR index, root command output, generated schema location, test helper API, and known environment limitations.
