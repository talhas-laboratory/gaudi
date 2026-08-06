---
id: ADR-0001
title: TypeScript modular monolith
status: accepted
date: 2026-08-05
task: TASK-M0-001
context: [DEC-003, DEC-009, DEC-016, PRP-013, PRP-014, PRP-018]
---

# ADR-0001: TypeScript modular monolith

## Context

GAUDI needs one trusted semantic and governance core, multiple bounded domain modules, separate API/worker/CLI/editor surfaces, and replaceable external adapters. The first vertical slice must be locally operable and auditable without introducing distributed-system failure modes before they are justified.

The Cursor extension and server benefit from shared boundary schemas, while commands, events, states, evaluator results, and packets benefit from discriminated unions and strict static checking.

## Decision

Implement GAUDI as a strict TypeScript pnpm workspace organized as a modular monolith.

- Node.js baseline: `24.18.0` LTS.
- pnpm baseline: `11.20.0`.
- TypeScript baseline: `7.0.2`.
- Module system: ESM.
- Compiler requirements: `strict`, `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes`.
- Deployment units may include API, worker, CLI, and Cursor/VS Code extension, but the API and worker share one versioned domain/application codebase.
- Domain packages expose public entry points and do not import infrastructure frameworks.
- External systems connect through capability-versioned adapters.
- Network service decomposition is deferred until measured scaling, isolation, ownership, or deployment requirements justify it.

Exact versions are the M0 implementation baseline and must be written to the root toolchain files and lockfile by `TASK-M0-002`. Patch/minor upgrades require the full verification suite. Major upgrades require an ADR review.

## Dependency direction

```text
apps -> application modules -> domain modules -> contracts
apps -> adapters -> external systems
application modules -> adapter ports
adapters -> ports + domain contracts
```

Domain modules must not import Fastify, SQL drivers, GitHub/model SDKs, or editor APIs.

## Alternatives considered

### Microservices from the beginning

Rejected because tenant/revision/transaction invariants and the vertical slice are easier to enforce and verify in one transactional boundary. It would add message/version/deployment failures before module responsibilities are proven.

### Python backend plus TypeScript extension

Viable, but rejected initially because it duplicates boundary models across languages and increases friction for a smaller implementation model. Python remains possible for isolated analysis tools behind adapters.

### One undifferentiated application package

Rejected because it would make the conceptual modules nominal rather than enforceable and make later extraction expensive.

### Agent framework as the application architecture

Rejected because providers and orchestration libraries are replaceable execution mechanisms; they cannot own authority, persistence, provenance, or acceptance.

## Consequences

### Positive

- Shared language and schemas across server and extension.
- Simple local development and atomic kernel transactions.
- Clear module seams without premature network boundaries.
- Provider and tool implementations remain replaceable.

### Costs and risks

- Package boundaries require architecture tests because the runtime does not enforce process isolation.
- Long-running or unsafe execution must still use isolated adapter environments.
- SQLite and Node-native dependencies require platform/CI compatibility checks.

## Reconsider when

- A module requires independent scaling or security isolation that cannot be provided by process/adapter boundaries.
- Team ownership requires separate deployment/release cycles.
- A non-TypeScript runtime demonstrates materially better verified capability for a bounded module.
- The shared process prevents required availability or failure containment.

## Verification

`TASK-M0-002` must pin the declared versions. `TASK-M0-005` must enforce dependency direction. M1 must demonstrate domain logic with deterministic ports rather than framework imports.
