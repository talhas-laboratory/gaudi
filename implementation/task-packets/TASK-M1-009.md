# Task packet: `TASK-M1-009`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: provide a typed, versioned, inspectable evaluator contract; deterministic `all`, `any`, and `atLeast` composition; and seed evaluators for `StartRun` and `AcceptMission`.
- Repository revision: `83bf4b9` (M1-008 transactional events/outbox; published as draft PR #16)
- Assigned role: kernel evaluator contract and deterministic seed-evaluator implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M1-006`, `TASK-M1-007`
- Required contracts: `AuthorizationDecision`, exact-target `ApprovalRecord`, `WorkspaceRecord`, revision helper, and immutable policy snapshot identity
- Required fixtures: one active and one inactive workspace, one authorization decision for each authority outcome, current/stale target revisions, and approved/pending/expired/revoked/mismatched approvals
- Required commands that must already pass: `pnpm verify` on the M1-008 base

## Canonical grounding

- Context IDs: `ARC-GOVERNANCE`, `ARC-OVERVIEW`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-API-EVENTS`, `IMP-QUALITY`
- Decision IDs: `DEC-006`, `DEC-007`, `DEC-009`, `DEC-011`, `DEC-016`, `DEC-017`, `DEC-018`, `DEC-019`, `ADR-0003`, `ADR-0004`, `ADR-0005`, `ADR-0006`, `ADR-0007`, `ADR-0008`, proposed `DEC-020`/`ADR-0009`
- Invariant IDs: evaluators are code-defined/versioned/inspectable; result decisions are explicit and fail visibly; rule IDs, reasons, policy snapshot, and evidence references survive composition; authority remains `ALLOW`/`DENY`/`REQUIRE_APPROVAL`; tenant/workspace scope cannot cross; no model output is authority or hidden derivation.
- Open questions that must remain open: `OQ-005` evaluator independence, `OQ-006` knowledge promotion, `OQ-007` staleness propagation, `OQ-012` privacy/access projection, and `OQ-013` reproducibility details.

## Scope

### Allowed paths

- `packages/contracts/src/schema/evaluation.ts`, `packages/contracts/src/index.ts`, `packages/contracts/src/schema/registry.ts`, generated `packages/contracts/schemas/*` evaluation artifacts, and affected contract tests
- `packages/kernel/src/evaluator.ts` and `packages/kernel/src/index.ts`
- `tests/evaluator.test.ts`
- `docs/adr/0009-versioned-composable-kernel-evaluators.md`, ADR index, decision catalog, decision log, and traceability row
- `implementation/task-packets/TASK-M1-009.md`, `implementation/handoffs/TASK-M1-009.md`, and the taskboard status

### Forbidden paths

- API routes, CLI commands, persistence migrations/tables, worker orchestration, PostgreSQL, provider/model adapters, station/world-model modules, or M2–M8 domain records
- changing `AuthorizationDecision` values or treating an evaluator result as a replacement for authority
- embedding model text, hidden chain-of-thought, arbitrary policy expressions, or a general workflow language
- silently choosing an independent-verifier strategy or resolving `OQ-005`, `OQ-007`, `OQ-012`, `OQ-013`, or another open governance question

### Non-goals

- Persisting evaluation results. The versioned result is an in-process contract consumed by later command/API and gate tasks.
- Selecting evaluator implementations from untrusted configuration. Registry/selection semantics belong to later tasks; this task only defines code-owned contracts and composition.
- Domain-specific semantic checks beyond the four governance predicates needed by the seed path.

## Contracts involved

- Records/state: `EvaluationResult` (`schemaVersion`, decision, rule IDs, reasons, evidence refs, evaluator version, policy snapshot ID, timestamp), `EvaluationContext`, and typed evaluator ports
- Commands/events: no new command or event; seed evaluators are reusable by later `AcceptMission` and `StartRun` commands
- API/schema: JSON-Schema-first `EvaluationResultSchema`; decisions are `PASS`, `FAIL`, `UNKNOWN`, or `BLOCKED`, intentionally distinct from authorization `ALLOW`, `DENY`, and `REQUIRE_APPROVAL`
- Adapter capabilities: none; evaluators receive already-authorized, already-scoped evidence and remain pure
- Authority/policy: authorization outcomes map to `PASS`/`FAIL`/`BLOCKED`; policy snapshot IDs must match the evaluation context; no evaluator grants authority
- Provenance/evidence: composition preserves deterministic first-seen rule IDs, reasons, and evidence references without exposing hidden reasoning

## Prescribed steps

1. Inspect the governance evaluator classes, authorization/approval contracts, result examples, and open-question boundaries.
2. Record the bounded versioned-composition decision; explicitly preserve evaluator independence as open.
3. Add the JSON-Schema-first result contract and generated artifact.
4. Add provider-neutral evaluator interfaces, result construction/validation, typed failures, and deterministic composition primitives.
5. Add pure `StartRunEvaluator` and `AcceptMissionEvaluator` seed implementations for workspace activity, authority outcome, exact current target revision, and current exact-target approval.
6. Add negative and invariant tests for result validation, composition truth tables, scope/snapshot conflicts, evaluator exceptions, and seed predicates.
7. Run narrow checks, then the aggregate `pnpm verify` gate.
8. Self-review the diff, mark only this task done, and complete the handoff with deferred boundaries.

## Required tests

- Valid result objects pass the runtime validator and the generated JSON schema; unknown fields, malformed decisions, duplicate/empty IDs, bad timestamps, and mismatched evaluator versions fail with typed validation errors.
- `all`, `any`, and `atLeast` produce the documented conservative truth tables, preserve child evidence/rules/reasons in stable order, reject empty/invalid compositions, and reject conflicting policy snapshot IDs.
- A child evaluator exception becomes `EVALUATION_FAILED` with the child identity and no hidden error payload.
- Cross-tenant/workspace seed input fails with `TENANT_SCOPE_VIOLATION` rather than evaluating out of scope.
- `StartRunEvaluator` and `AcceptMissionEvaluator` fail visibly for inactive workspaces, denied or approval-required authority, stale target revisions, missing/pending/expired/revoked/mismatched approvals, and pass only for active/current/authorized/exact-approved inputs.
- Seed evaluators do not mutate input records or approval evidence.

## Definition of done

- [ ] Public evaluator behavior exists.
- [ ] Failure behavior is typed and fail-visible.
- [ ] Required tests pass.
- [ ] Invariant evidence is recorded.
- [ ] Documentation/generated contracts are current.
- [ ] Only allowed paths are changed.
- [ ] Handoff packet is complete.

## Stop conditions

- The implementation would require persistence, API/CLI, a general policy language, model/provider execution, or a changed authority wire contract.
- Composition semantics cannot remain deterministic and inspectable without inventing a future domain policy.
- A result or seed check would require selecting an independent evaluator or resolving `OQ-005`, `OQ-007`, `OQ-012`, or `OQ-013`.
