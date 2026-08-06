# Implementation handoff

## Identity

- Task ID: `TASK-M1-010`
- Candidate revision/commit: `390d419` (Implement kernel API and CLI)
- Base revision: `39617c8` (M1-009 versioned/composable kernel evaluators)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: a thin Fastify 5 HTTP surface and provider-neutral Node CLI over an injected `KernelApplication` port, with canonical command-envelope validation, explicit tenant/workspace query scope, route aliases for the existing M1 commands, typed correlated errors, and reproducible OpenAPI 3.1 generation.
- Behavior deliberately not implemented: authentication providers, concrete command handlers, repository/persistence access, worker orchestration, model/Git/GitHub/Cursor adapters, route-local policy evaluation, or any M2–M8 domain behavior.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/kernel/src/application.ts` | Adds the in-process command/query application port and explicit query scope | API and CLI depend on an application boundary, never repositories or ambient scope |
| `packages/kernel/src/index.ts` | Exports the application port | Consumers use the kernel public boundary |
| `apps/api/src/index.ts` | Adds versioned Fastify command, workspace, receipt, and event routes; request/response schemas; error mapping; correlation IDs; route workspace-scope enforcement; OpenAPI registration | Unknown fields and malformed envelopes fail before application dispatch; queries are scoped and non-mutating; failures are typed and stack-free |
| `apps/api/src/generate-openapi.ts` | Generates and formats `docs/api/openapi.json` from route schemas | OpenAPI is reproducible from the checked-in source command |
| `apps/api/package.json` / `apps/api/tsconfig.json` | Adds the API app and pinned Fastify/Swagger dependencies | API is a separate thin application surface in the modular monolith |
| `apps/cli/src/main.ts` | Adds JSON command dispatch and explicit scoped query commands using Node's built-in argument parser | CLI remains provider-neutral; usage and unavailable-composition failures are deterministic typed envelopes |
| `apps/cli/package.json` / `apps/cli/tsconfig.json` | Adds the CLI package and executable entrypoint | Operator surface uses public application ports |
| `docs/api/openapi.json` | Generated M1 route and schema document | API contract is inspectable and checked in |
| `tests/api.test.ts` | Covers valid dispatch, unknown/malformed fields, route alias mismatch, route/workspace mismatch, typed failures, query scope, and OpenAPI paths | M1 transport invariants are executable |
| `tests/cli.test.ts` | Covers command dispatch, usage errors, explicit query scope, and no command mutation on queries | CLI contract is executable |
| `scripts/check-generated-files.mjs` | Adds OpenAPI regeneration/drift verification | Generated API artifacts cannot silently become stale |
| `package.json` / `pnpm-lock.yaml` / `pnpm-workspace.yaml` / `tsconfig.json` | Registers the apps, scripts, pinned dependencies, build references, and approved native build | Workspace build/install and verification remain reproducible |
| `implementation/taskboard.yaml` | Marks only `TASK-M1-010` done | Ordered progress remains machine-readable |

## Data/API/event impact

- Migrations: none.
- Schema changes: no canonical contract schema changes; adds transport projections of existing command, result, workspace, receipt, event, and error contracts plus generated OpenAPI.
- Commands/events: generic command envelopes and existing M1 command aliases are dispatched through `KernelApplication`; transport code emits no events directly.
- Compatibility consequence: API route aliases require their documented command type and, for workspace path routes, require the command workspace to equal the path workspace. Authentication and authorization remain application/command-bus responsibilities.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm exec vitest run --config vitest.config.mjs tests/api.test.ts tests/cli.test.ts` | passed (2 files, 9 tests) | API/CLI transport behavior |
| `pnpm api:generate` | passed | `docs/api/openapi.json` generated from route schemas |
| `pnpm format:check` | passed | source and generated artifact format clean |
| `pnpm lint` | passed | no lint findings |
| `pnpm typecheck` | passed | root project references including both apps |
| `pnpm architecture:check` | passed | no forbidden adapter/SQL/deep imports |
| `pnpm docs:check` | passed | documentation links remain valid |
| `pnpm taskboard:check` | passed | 9 milestones, 111 tasks, 49 documentation IDs |
| `pnpm verify` | passed (16 Vitest files, 69 Vitest tests, 5 contract tests) | aggregate repository verification before commit |

## Invariant evidence

- Schema-first transport -> API tests show unknown fields and malformed command IDs are rejected before `KernelApplication.execute` is called; canonical TypeBox validation remains in the handler after Fastify's compatible route projection.
- Explicit scope -> workspace/receipt/event queries require tenant and workspace values; workspace command aliases reject a command whose workspace differs from the route path with `TENANT_SCOPE_VIOLATION`.
- Thin boundary -> architecture checks and imports show API/CLI depend only on `@gaudi/kernel` and `@gaudi/contracts`; no persistence adapter or SQL driver is imported.
- Error contract -> typed `CommandBusError` codes map to stable HTTP statuses and CLI envelopes retain correlation IDs without stack traces.
- Query purity -> fake application tests prove query routes do not call `execute`.
- Reproducibility -> OpenAPI generation formats its own output and generated-file verification compares the checked-in artifact.
- Open questions remain visible -> `OQ-005`, `OQ-007`, `OQ-012`, and `OQ-013` remain open; this task does not select authentication, evaluator independence, staleness propagation, privacy projection, or model reproducibility policy.

## Decisions and assumptions

- New architectural decision: none. The implementation follows `DEC-006`, `DEC-009`, `DEC-011`, `DEC-014`, `DEC-016`, and `ADR-0001`/`ADR-0002` as cited by the task packet.
- Assumptions: M1 command routes return `200` because the injected application port represents synchronously committed command results; the default CLI executable reports `CAPABILITY_UNAVAILABLE` until an application composition is supplied; Fastify receives metadata-free route projections because canonical schemas use draft/format metadata not understood by its AJV compiler.
- Open questions encountered: `OQ-005`, `OQ-007`, `OQ-012`, and `OQ-013` remain deferred.

## Known limitations and risks

- No default production `KernelApplication` composition is wired yet; transport behavior is fully injectable and tested with a deterministic fake.
- The initial API uses inline OpenAPI schemas rather than a shared generated component registry; route behavior and schema generation are deterministic, but later API consolidation may introduce reusable components.
- API query pagination and authentication middleware belong to later tasks and are not invented here.

## Review guidance

- Highest-risk code paths: canonical-versus-Fastify schema projection, error/status mapping, route workspace matching, and OpenAPI repository-root generation.
- Suggested reviewer jurisdiction: transport contract, modular-boundary, and reproducible-generation review.
- Exact scenarios to challenge: unknown request fields, malformed timestamps/IDs, command alias mismatch, path/body scope mismatch, application errors with details, missing query scope, CLI missing arguments, and regeneration from a clean build.

## Interruption details

Not applicable; task completed.
