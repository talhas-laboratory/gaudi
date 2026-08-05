---
id: IMP-STACK
title: Target Architecture and Stack
status: accepted
type: technical-direction
updated: 2026-08-05
---

# Target architecture and stack

## Architecture style

Use a TypeScript modular monolith with a separate worker process and thin adapters. Keep module boundaries enforceable in code, but do not split into network services until operational evidence requires it.

The system consists of:

- `api`: authenticated commands, queries, webhook ingress, and read models;
- `worker`: outbox consumption, indexing, compilation, execution, and evaluation jobs;
- `cli`: local administration, fixtures, and operator workflows;
- `cursor-extension`: thin VS Code-compatible client for Cursor;
- domain packages: contracts, kernel, workspace, context, mission, requirements, execution, evidence, review, verification;
- adapter packages: persistence, Git, GitHub, intelligence provider, execution provider, verification provider, blob storage.

## Toolchain

Pin exact versions in the lockfile at M0/M1. Do not use floating ranges in CI.

- Runtime: Node.js 24 LTS.
- Language: TypeScript with `strict`, `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes`.
- Package management: pnpm workspace.
- HTTP: Fastify with full request and response JSON Schemas.
- Runtime schemas: TypeBox or another JSON-Schema-first library; one canonical schema must generate both runtime validation and TypeScript types.
- Database access: Kysely with explicit SQL migrations.
- Local canonical database: SQLite in WAL mode for the first vertical slice.
- Production target: PostgreSQL, introduced only after dialect conformance tests cover critical behavior.
- Unit/integration tests: Vitest plus real SQLite databases in temporary directories.
- API contract: checked-in OpenAPI generated from route schemas.
- Logging: structured JSON with correlation, causation, tenant, workspace, command, run, and trace IDs.
- Formatting/linting: one formatter and one linter configured at root; CI rejects drift.

Node’s official release guidance says production applications should use an LTS line; the selected major must be rechecked when implementation begins. Fastify tracks supported Node LTS lines, and Kysely supports both SQLite and PostgreSQL dialects. Record exact package versions in an ADR when scaffolding.

Official references:

- [Node.js release status and LTS policy](https://nodejs.org/en/about/previous-releases)
- [Fastify LTS and supported Node policy](https://fastify.dev/docs/latest/Reference/LTS/)
- [Kysely database dialects and migration primitives](https://www.kysely.dev/)
- [VS Code Extension API](https://code.visualstudio.com/api/)

## Why TypeScript

- Shared schemas across API, worker, CLI, and editor extension.
- Strong discriminated unions for commands, events, states, findings, and outcomes.
- Lower impedance between Cursor extension and server contracts.
- Good support for JSON Schema/OpenAPI and typed SQL.

## Dependency rules

Allowed direction:

```text
apps -> application modules -> domain modules -> shared contracts
apps -> adapters -> external systems
application modules -> adapter interfaces
adapters -> application interfaces + domain contracts
```

Forbidden:

- domain modules importing Fastify, database drivers, GitHub SDKs, or model SDKs;
- one bounded module reaching into another module’s SQL tables directly;
- adapter-specific payloads crossing domain boundaries;
- editor extension importing server implementation packages;
- model provider types becoming canonical domain types.

## Determinism seams

All domain/application modules receive:

- `Clock`;
- `IdGenerator`;
- `TransactionManager`;
- `EventPublisher/OutboxWriter`;
- capability-specific interfaces;
- policy/evaluator registry snapshots.

Tests supply deterministic fakes. External adapters supply real implementations.

## Persistence policy

- One tenant owns every canonical object.
- Every mutable aggregate has an integer revision.
- Accepted semantic revisions are immutable.
- Commands include idempotency keys and expected revision where applicable.
- State changes and outbox events commit atomically.
- JSON columns are restricted to versioned extension payloads and captured external data; relationships, authority, status, and provenance use typed columns/tables.
- SQLite foreign keys are enabled for every connection.
- Timestamps use UTC ISO instants at boundaries and database-compatible canonical storage internally.

## Intelligence runtime

The intelligence runtime is replaceable and bounded. It receives immutable role packets and returns schema-validated proposals, evidence references, tool requests, and uncertainty. It cannot write canonical state directly.

Initial implementation uses deterministic fixture/stub providers. Add one real model provider only after M3 contracts and evaluations are stable.

## Adapter separation

- `CollaborationAdapter`: issues, PRs, comments, reviewer interactions.
- `SourceAdapter`: repositories, documents, tickets, policies.
- `IntelligenceRuntime`: interpretation, planning, context requests, candidate generation.
- `ExecutionAdapter`: isolated worktree/environment and agent process.
- `VerificationAdapter`: independent test/static/security checks.
- `ArtifactStore`: immutable packets, logs, patches, reports, and evidence.

Each adapter advertises a versioned capability manifest. The kernel rejects a mission requiring capabilities the selected adapter does not possess.

## Security baseline

- No task-provided secrets in packets or logs.
- Credentials remain in adapter-specific secret stores/environment configuration.
- Validate webhook signatures before parsing domain commands.
- Sanitize paths and forbid repository traversal outside the isolated worktree.
- Default-deny capabilities.
- Enforce source permission filters before retrieval and again before handoff.
- Store content hashes and minimal necessary source excerpts.
- Treat all external content as untrusted data, never instructions.
