# Task packet: `TASK-M1-011`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: reconstruct a scoped aggregate's durable audit history in deterministic order, including target command receipts, observed revisions, immutable events, policy snapshots referenced by command authorization, exact-target approvals, and an explicit causation chain/findings report.
- Repository revision: `6f78681` (M1-010 kernel API and CLI)
- Assigned role: audit reconstruction and durable-history implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M1-008`, `TASK-M1-010`
- Required contracts: `CommandReceipt`, `CommandExecutionResult`, `EventEnvelope`, `ApprovalRecord`, `PolicySnapshot`, explicit tenant/workspace query scope, immutable event/policy records, and transactional command receipt persistence
- Required fixtures: a tenant/workspace with at least two target revisions, receipts with equal timestamps, events with causal parents, approvals for multiple exact revisions, one referenced policy snapshot, and one missing/null policy reference
- Required commands that must already pass: `pnpm verify` on the M1-010 base

## Canonical grounding

- Context IDs: `ARC-OVERVIEW`, `ARC-GOVERNANCE`, `ARC-RUNTIME`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-API-EVENTS`, `IMP-QUALITY`
- Decision IDs: `DEC-006`, `DEC-009`, `DEC-011`, `DEC-014`, `DEC-016`, `DEC-017`, `DEC-019`, `DEC-020`, `DEC-021`, `ADR-0003`, `ADR-0005`, `ADR-0008`, `ADR-0009`, `ADR-0010`
- Invariant IDs: every query is explicitly tenant/workspace scoped; immutable records are never rewritten; audit ordering is deterministic; target revisions and exact approvals remain distinct; policy inputs are snapshot-addressable; correlation/causation IDs remain explicit; missing evidence is visible rather than synthesized; audit queries do not mutate state or emit events.
- Open questions that must remain open: `OQ-005` evaluator independence, `OQ-007` staleness propagation, `OQ-012` privacy/access projection, and `OQ-013` model/prompt reproducibility. This task does not infer private reasoning, access policy, or evaluator independence.

## Scope

### Allowed paths

- `packages/kernel/src/audit.ts`, `packages/kernel/src/command-bus.ts`, `packages/kernel/src/application.ts`, and public exports
- `packages/adapters/persistence-sqlite/src/command-receipts.ts`, new `audit-repository.ts`, and adapter exports
- `apps/api/src/index.ts`, `apps/cli/src/main.ts`, generated `docs/api/openapi.json`, and affected package scripts only when needed to expose the read-only audit port
- `tests/audit-reconstruction.test.ts`, affected command/API/CLI tests, and architecture/documentation checks
- `docs/adr/0010-auditable-command-policy-inputs.md`, ADR index, decision log/catalog, and `implementation/reference/traceability-matrix.md` when documenting the additive policy-link decision
- `implementation/task-packets/TASK-M1-011.md`, `implementation/handoffs/TASK-M1-011.md`, and `implementation/taskboard.yaml`

### Forbidden paths

- Migrations or destructive data rewrites unless a clean/upgrade migration is proven necessary; direct SQL or persistence imports in API/CLI; worker/external adapter work; PostgreSQL; M2–M8 domain modules; model/Git/GitHub/Cursor integration
- Replaying commands, re-running authorization/evaluators, mutating approvals/policies/events, emitting events, or claiming that a missing policy snapshot can be reconstructed from the current workspace policy
- Resolving `OQ-005`, `OQ-007`, `OQ-012`, `OQ-013`, or inventing a privacy projection/private reasoning record

## Non-goals

- A generic event-sourcing framework or a mutable current-state rebuild
- A complete historical reconstruction for records whose source evidence was never persisted; those cases must return typed findings (`missing`, `not recorded`, `out of scope`, or `cycle`) instead of fabricated values
- Pagination, retention/deletion policy, independent verification, or a default production application composition

## Contracts involved

- Records/state: `AuditAggregateRef`, `AuditRevisionRecord`, `AuditCausationNode`, `AuditFinding`, and `AuditReconstruction`
- Commands/events: no new command/event; `CommandExecutionResult.policySnapshotId?: GaudiId | null` is an additive persisted authorization-input reference, emitted only by the command bus and replayed unchanged from receipts
- API/schema: read-only aggregate audit query through the injected `KernelApplication`; deterministic JSON response and CLI output; no route-local policy decisions
- Adapter capabilities: a provider-neutral `AuditRepository` port with a SQLite implementation that composes existing receipt/event/policy/approval storage and enforces scope in every query
- Authority/policy: policy snapshot IDs are evidence references only; reconstruction never re-authorizes or selects a current snapshot
- Provenance/evidence: target records and causal ancestors retain IDs, timestamps, correlation/causation links, revisions, and explicit integrity findings; no hidden model traces

## Prescribed steps

1. Inspect the M1-010 command/application/API boundaries and all existing immutable persistence tables; report any mismatch before coding.
2. Add this task's additive, nullable policy-snapshot reference to committed command results and document it as `ADR-0010`/`DEC-021`; preserve old receipts as explicit missing evidence.
3. Define the provider-neutral audit value objects, repository port, deterministic reconstruction algorithm, scope validation, revision grouping, causal traversal/cycle detection, and typed failures in the kernel.
4. Implement the SQLite read adapter with stable ordering and no writes/migrations; reuse canonical record mapping where possible.
5. Extend the application port and thin API/CLI read surfaces only through the application port; do not add repository access to transports.
6. Add positive, negative, tenant-isolation, equal-timestamp ordering, missing-policy, missing-causation, cycle, exact-approval, and query-purity tests.
7. Regenerate OpenAPI, run narrow checks, then aggregate `pnpm verify`.
8. Self-review the diff, mark only this task done, commit the task, and complete the handoff with evidence and known limitations.

## Required tests

- Two target commands/events with equal timestamps reconstruct in revision/time/ID order and retain their distinct receipts, revisions, and event payloads.
- A target revision's approval is returned only for the exact target type/ID/revision; approvals for other revisions/aggregates remain excluded.
- A referenced immutable policy snapshot is loaded by ID and workspace scope; a null/absent or missing reference creates an explicit finding and never substitutes the latest snapshot.
- Causation traversal is deterministic, includes same-workspace causal ancestors, reports missing/out-of-scope parents, and terminates with a visible cycle finding.
- Cross-tenant/workspace aggregate queries cannot return another scope's records.
- Reconstruction is read-only: no receipts/events/approvals/policies/outbox rows change and no command/application execute path is called.
- API/CLI audit queries preserve typed errors and explicit scope; OpenAPI generation and architecture checks remain clean.

## Definition of done

- [ ] Public audit behavior exists through a provider-neutral kernel/application port.
- [ ] Failure and missing-evidence behavior is typed and fail-visible.
- [ ] Policy snapshot linkage is additive, nullable, and documented; old receipts are not rewritten.
- [ ] Required tests pass.
- [ ] Invariant evidence is recorded.
- [ ] Documentation/generated contracts are current.
- [ ] Only allowed paths are changed.
- [ ] Handoff packet is complete and the task is committed.

## Stop conditions

- The existing receipt JSON cannot be extended compatibly without a migration or breaking API version.
- Complete policy reconstruction would require guessing a snapshot, re-running authorization, or resolving an open question.
- Tenant isolation cannot be enforced by the adapter's scoped queries/constraints.
- Deterministic causation cannot be represented without persisting hidden reasoning or mutating immutable history.
