# Implementation handoff

## Identity

- Task ID: `TASK-M1-011`
- Candidate revision/commit: `d97f2b3`
- Base revision: `6f78681` (M1-010 kernel API and CLI)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: a provider-neutral, read-only audit reconstruction service and SQLite adapter that return scoped target command receipts, revision groupings, immutable events, exact-target approvals, referenced immutable policy snapshots, deterministic causal chains, and explicit integrity/missing-evidence findings. The application port, HTTP API, and CLI expose the reconstruction without repository access in transport code.
- Behavior deliberately not implemented: command replay, re-authorization, current-policy substitution, mutable state rebuilds, private reasoning, retention/pagination, independent verification, default production composition, or any M2–M8 domain capability.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/kernel/src/audit.ts` | Adds scoped audit value objects, repository port, typed validation/not-found errors, deterministic revision/policy/approval ordering, causal traversal, cycle/out-of-scope detection, and explicit findings | Audit is reconstructable, deterministic, scoped, read-only, and fail-visible; missing evidence is not synthesized |
| `packages/kernel/src/command-bus.ts` | Persists the authorizer's additive nullable `policySnapshotId` on new committed results | Exact immutable policy input remains addressable without re-running authority |
| `packages/kernel/src/application.ts`, `packages/kernel/src/index.ts` | Exposes `reconstructAudit` and audit public exports | API/CLI use a kernel application boundary rather than repositories |
| `packages/adapters/persistence-sqlite/src/audit-repository.ts` | Adds SQLite audit source over receipts, events, approvals, policy snapshots, and scoped causation lookup | Relational canonical storage and tenant/workspace isolation remain enforced |
| `packages/adapters/persistence-sqlite/src/command-receipts.ts`, `event-outbox-repository.ts`, `approval-repository.ts`, `index.ts` | Reuses/exports canonical mappers and adds deterministic receipt listing | No duplicate semantic mapping or mutation path is introduced |
| `apps/api/src/index.ts`, `apps/cli/src/main.ts` | Adds read-only aggregate audit route/command and policy reference response field | Thin versioned transports, explicit scope, typed errors, no direct SQL |
| `docs/api/openapi.json` | Regenerated API contract | Generated surface is reproducible |
| `tests/audit-reconstruction.test.ts` | Real SQLite tests for revisions, equal timestamps, exact approvals, policy evidence, missing evidence, scope, read-only behavior, cycles, and out-of-scope parents | M1 audit reconstruction and isolation evidence |
| `tests/command-bus.test.ts`, `tests/api.test.ts`, `tests/cli.test.ts` | Covers policy reference persistence and transport query paths | Additive result/API/CLI behavior is executable |
| `docs/adr/0010-auditable-command-policy-inputs.md`, decision/catalog/traceability docs | Records `DEC-021` implementation choice | Context corpus explicitly records why exact policy linkage is durable |
| `implementation/taskboard.yaml`, task packet/handoff | Marks M1-011 done and records execution contract | Ordered implementation and handoff remain queryable |

## Data/API/event impact

- Migrations: none; receipt JSON is extended compatibly and old rows remain readable.
- Schema changes: `CommandExecutionResult.policySnapshotId?: GaudiId | null`; API response and OpenAPI add the same optional field; audit response is a new read-only shape.
- Commands/events: no new command or event; existing command receipts/events are only read. New command results retain the authorizer snapshot ID.
- Compatibility consequence: new results always contain the field (including `null`); old receipts omit it and are reported as `POLICY_SNAPSHOT_NOT_RECORDED`. Audit never selects a current policy or re-runs authorization.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm exec vitest run --config vitest.config.mjs tests/audit-reconstruction.test.ts tests/command-bus.test.ts tests/api.test.ts tests/cli.test.ts` | passed (21 tests at focused checkpoint) | SQLite audit, policy-link, API, CLI, and command-bus behavior |
| `pnpm api:generate` | passed | `docs/api/openapi.json` regenerated from route source |
| `pnpm format:check` | passed | Biome clean |
| `pnpm lint` | passed | no lint findings |
| `pnpm typecheck` | passed | all project references compile |
| `pnpm verify` | passed (17 Vitest files, 75 tests, 5 contract tests) | Full aggregate repository verification |

## Invariant evidence

- Explicit scope -> every adapter list/read receives tenant/workspace scope; causation parents outside the scope are represented only as `CAUSATION_OUT_OF_SCOPE` findings.
- Deterministic history -> receipts sort by creation time/ID, events by aggregate revision/time/ID, approvals by exact target revision/time/ID, snapshots by assembly time/ID, and findings/chains have stable ordering.
- Exact approvals -> adapter filters target type/ID and returns all exact revisions; reconstruction does not treat another revision as applicable.
- Policy provenance -> `DEC-021`/ADR-0010 and command-bus test prove the authorizer snapshot reference is persisted; audit classifies absent/null/missing references distinctly.
- Causation integrity -> tests cover root-to-seed chains, missing parents, cycles, and out-of-scope parents; traversal terminates without writes.
- Query purity -> real SQLite row snapshots remain unchanged after reconstruction; API/CLI call only `KernelApplication.reconstructAudit`.
- Fail-visible behavior -> unknown aggregate returns typed `NOT_FOUND`; malformed scope/aggregate IDs return typed validation errors; no stack traces/private reasoning are emitted.
- Open questions remain open -> `OQ-005`, `OQ-007`, `OQ-012`, and `OQ-013` are not selected or inferred.

## Decisions and assumptions

- New architectural decision: `DEC-021` / `ADR-0010` makes the policy snapshot reference an additive committed-result field so M1 audit can identify exact authorization inputs.
- Assumptions: receipt result JSON is trusted only after top-level tenant/workspace scoping; a missing causal parent is reported rather than queried from another control plane; M1's “revision history” is the durable receipt/event revision evidence, not a new generic event-sourcing framework.
- Open questions encountered: `OQ-005`, `OQ-007`, `OQ-012`, and `OQ-013` remain deferred.

## Known limitations and risks

- No default `KernelApplication` composition is wired, matching M1-010; API/CLI behavior remains injectable.
- Policy snapshots and approvals use `Type.Unknown` response items in the first API schema because their canonical JSON schemas are not yet defined; kernel/adapter types remain strict.
- Existing receipts with no policy reference cannot be repaired retroactively without historical evidence; the finding is intentional.
- Causal lookup reports only `missing` or `out_of_scope` and does not expose cross-tenant record details.

## Review guidance

- Highest-risk code paths: policy-reference compatibility, `SqliteAuditRepository.resolveCausation`, receipt target filtering, deterministic chain ordering, and Fastify response projection.
- Suggested reviewer jurisdiction: persistence isolation, audit/provenance semantics, API contract, and backward compatibility.
- Exact scenarios to challenge: equal timestamps, revision gaps, receipt/event mismatch, null versus absent policy IDs, missing policy rows, cross-scope causation, cycles, unknown aggregate, and a query that attempts to mutate immutable rows.

## Interruption details

Not applicable; task completed.
