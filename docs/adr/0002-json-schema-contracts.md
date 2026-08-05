---
id: ADR-0002
title: JSON-Schema-first boundary contracts
status: accepted
date: 2026-08-05
task: TASK-M0-001
context: [DEF-003, PRP-003, PRP-009, PRP-019, DEC-007, DEC-008]
---

# ADR-0002: JSON-Schema-first boundary contracts

## Context

GAUDI moves typed representations across HTTP, workers, artifacts, adapters, model providers, the Cursor extension, and stored derivations. TypeScript types disappear at runtime and cannot protect these boundaries alone. The same contract must support runtime rejection, static types, OpenAPI, artifact schema identity, and deterministic tests.

## Decision

Use JSON Schema as the canonical boundary-schema format and generate/infer TypeScript types from one schema definition.

- Initial schema construction library: `@sinclair/typebox` `0.34.52`.
- Every command, event, API body/response, immutable packet, adapter message, and stored versioned extension payload has a schema ID and integer schema version.
- Schemas reject unknown fields at command and canonical packet boundaries unless a specific external-payload wrapper explicitly permits them.
- Domain-only internal types may remain ordinary TypeScript when they never cross a process, persistence, or artifact boundary.
- Generated OpenAPI and exported JSON Schemas are reproducible build artifacts.
- Schema validation occurs before domain/authority evaluation; passing validation never implies authorization or semantic validity.

## Schema evolution rules

- Breaking changes create a new schema version.
- Adding an optional field is compatible only when absence has one documented meaning.
- Enum expansion is breaking for strict command consumers unless an explicit unknown strategy exists.
- Artifacts retain the exact schema ID/version used at creation.
- Adapters declare supported schema/capability versions.

## Alternatives considered

### TypeScript interfaces only

Rejected because they provide no runtime validation or portable artifact contract.

### Zod-first schemas

Viable, but JSON Schema generation can be secondary or lossy depending on constructs. GAUDI needs JSON Schema/OpenAPI and provider-neutral packet descriptions as first-class outputs.

### Protocol Buffers

Strong for service RPC, but adds compilation/tooling and is less natural for human-inspectable model/tool packets and early HTTP/JSON integration. It can be reconsidered for a proven high-throughput boundary.

### Free-form YAML/JSON packets

Rejected because core semantic fields would drift into unvalidated prose.

## Consequences

### Positive

- One boundary definition supports runtime and static validation.
- Smaller models receive explicit, machine-checkable output shapes.
- API, event, artifact, and adapter compatibility is auditable.

### Costs and risks

- TypeBox-specific patterns must not leak into domain behavior.
- Some advanced TypeScript types do not map cleanly to JSON Schema.
- Schema snapshots and generation drift need CI checks.

## Reconsider when

- The selected library cannot represent a required standard JSON Schema construct.
- Another library demonstrates materially better standards compliance without dual sources of truth.
- A non-JSON transport becomes an independently justified boundary.

## Verification

`TASK-M0-003` must prove invalid IDs, timestamps, enums, and unknown fields are rejected and generated schema snapshots are deterministic.
