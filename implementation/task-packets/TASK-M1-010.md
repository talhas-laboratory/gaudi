# Task packet: `TASK-M1-010`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: expose the existing kernel through thin, schema-validated M1 HTTP routes and a provider-neutral CLI without allowing transport code to reach repositories or make domain decisions.
- Repository revision: `39617c8` (M1-009 versioned/composable kernel evaluators; remote publication is pending connector recovery)
- Assigned role: API/CLI transport and OpenAPI contract implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M1-008`, `TASK-M1-009`
- Required contracts: `CommandEnvelope`, `CommandExecutionResult`, `CommandReceipt`, `EventEnvelope`, `WorkspaceRecord`, `ErrorEnvelope`, and the kernel evaluator/authority ports
- Required fixtures: a deterministic in-process `KernelApplication` fake that records commands and answers scoped workspace/receipt/event queries
- Required commands that must already pass: `pnpm verify` on the M1-009 base

## Canonical grounding

- Context IDs: `ARC-OVERVIEW`, `IMP-REPO-LAYOUT`, `IMP-CROSS-CONTRACTS`, `IMP-API-EVENTS`, `IMP-QUALITY`
- Decision IDs: `DEC-006`, `DEC-009`, `DEC-011`, `DEC-014`, `DEC-016`, `DEC-020`, `ADR-0001`, `ADR-0002`, `ADR-0003`, `ADR-0004`, `ADR-0005`, `ADR-0009`
- Invariant IDs: HTTP routes are versioned and thin; schemas reject unknown fields before command/authority evaluation; API and CLI use in-process command/query interfaces; queries never mutate or emit events; every query carries explicit tenant/workspace scope; error envelopes retain correlation IDs; OpenAPI is reproducibly generated; transport code never imports persistence adapters.
- Open questions that must remain open: `OQ-005` evaluator independence, `OQ-007` staleness propagation, `OQ-012` privacy/access projection, and `OQ-013` reproducibility details beyond checked-in schema generation.

## Scope

### Allowed paths

- `packages/kernel/src/application.ts` and public exports
- `apps/api/**` (Fastify app, route schemas, in-process application port wiring, OpenAPI generation entrypoint, and package manifest)
- `apps/cli/**` (Node built-in argument parser, provider-neutral command/query client port, and package manifest)
- `docs/api/openapi.json` generated artifact and API operations notes
- `scripts/check-generated-files.mjs`, root `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, and package/app project references required to build the new surfaces
- `tests/api.test.ts`, `tests/cli.test.ts`, and affected architecture/documentation tests
- `implementation/task-packets/TASK-M1-010.md`, `implementation/handoffs/TASK-M1-010.md`, and the taskboard status

### Forbidden paths

- persistence migrations, direct SQLite/Kysely imports from apps, worker orchestration, PostgreSQL, model/Git/GitHub adapters, Cursor extension, or M2–M8 domain modules
- implementing concrete domain command handlers or bypassing `CommandBus`/application ports
- route-local authorization, policy evaluation, evaluator selection, repository queries, or hidden ambient tenant/workspace state
- accepting arbitrary unknown API fields, exposing stack traces/secrets, or silently inventing authentication/identity behavior
- resolving `OQ-005`, `OQ-007`, `OQ-012`, `OQ-013`, or changing an accepted command/event/result contract without a new decision

### Non-goals

- A production authentication provider. The API receives already-authenticated command envelopes/application ports; an adapter can be injected later.
- A full command catalog. M1 transport routes dispatch the existing command envelope and enforce expected command types for the documented route aliases.
- A network service split. API and CLI remain thin clients over the modular-monolith application port.

## Contracts involved

- Records/state: scoped `WorkspaceRecord`, `CommandReceipt`, and ordered `EventEnvelope` query results
- Commands/events: `POST /v1/tenants`, `/v1/workspaces/:workspaceId`, `/v1/workspaces/:workspaceId/grants`, `/v1/workspaces/:workspaceId/approvals`, plus generic command dispatch; no route emits events directly
- API/schema: complete TypeBox request/response/error schemas, OpenAPI 3.1 output, deterministic status/error mapping, and correlation IDs
- Adapter capabilities: none in route code; `KernelApplication` is the injected in-process port
- Authority/policy: all authority remains in the application/command bus; routes only validate envelopes and dispatch
- Provenance/evidence: command correlation/causation and event ordering are returned without exposing hidden model traces

## Prescribed steps

1. Inspect the command bus, contract schemas, existing adapter exports, API route contract, and architecture import rules.
2. Add the minimal public `KernelApplication` command/query port; do not implement domain handlers or persistence inside it.
3. Add a Fastify API app with schema-first M1 routes, generic command dispatch, scoped workspace/receipt/event queries, typed error envelopes, and injected correlation ID generation.
4. Add a Node built-in CLI that dispatches commands and scoped queries through the same application port; keep stdout JSON and stderr diagnostics deterministic.
5. Generate a checked-in OpenAPI document from the route schemas and add the root reproducibility check.
6. Add in-process API injection tests for valid/invalid envelopes, route command mismatch, error mapping, scope/query behavior, and no direct repository imports; add CLI tests for dispatch and usage errors.
7. Run narrow checks, regenerate OpenAPI, then run aggregate `pnpm verify`.
8. Self-review the diff, mark only this task done, and complete the handoff with transport/deployment boundaries.

## Required tests

- API rejects unknown fields, malformed IDs/timestamps, and missing required envelope fields before invoking the application port.
- Documented route aliases reject the wrong `commandType`; generic command dispatch forwards a validated command unchanged.
- Successful command responses preserve command/correlation/target/revision data; application `CommandBusError` values map to stable HTTP status and `ErrorEnvelope` without stack traces.
- Workspace, command-receipt, and event queries require explicit tenant/workspace scope, return deterministic ordering, and never call `execute` or mutate the fake application.
- CLI dispatches a JSON command and scoped queries through the same port, emits deterministic JSON, and returns non-zero typed usage errors for missing/invalid arguments.
- Generated OpenAPI contains the M1 paths, request/response schemas, operation IDs, and error responses; rerunning generation produces no diff.
- Architecture check proves API/CLI do not import persistence adapters or SQL drivers.

## Definition of done

- [ ] Public API and CLI behavior exists through injected application ports.
- [ ] Failure behavior is typed, correlated, and stack-free.
- [ ] Required tests pass.
- [ ] OpenAPI and docs are reproducible/current.
- [ ] Only allowed paths are changed.
- [ ] Handoff packet is complete.

## Stop conditions

- Fastify/OpenAPI dependencies cannot be installed or generated reproducibly in the pinned toolchain.
- Implementing a route requires inventing authentication, policy, persistence, or command semantics not owned by an existing port.
- A route would need direct repository access, a migration, a worker, or a new authority decision.
- OpenAPI generation or API error behavior would require resolving an open governance question.
