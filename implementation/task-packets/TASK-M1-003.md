# Task packet: `TASK-M1-003`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: execute a validated command through the fixed governance middleware order and persist an idempotent command receipt.
- Repository revision: `2de2e9d` (M1-002 local implementation; published as draft PR #10)
- Assigned role: kernel/application implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M1-002`
- Required migrations/schemas: tenant/workspace identity schema from `0002_identity-scope.sql`
- Required fixtures: temporary file-backed SQLite database with the current migrations
- Required commands that must already pass: `pnpm verify` on the M1-002 base

## Canonical grounding

- Context IDs: `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-API-EVENTS`, `IMP-QUALITY`, `ARC-OVERVIEW`
- Decision IDs: `DEC-006`, `DEC-007`, `DEC-008`, `DEC-016`, `DEC-017`, `ADR-0003`, `ADR-0004`, `ADR-0006`
- Invariant IDs: fixed middleware order; explicit tenant/workspace scope; schema validation; default-deny authorization; idempotency by scoped key and payload hash; atomic receipt/handler boundary; typed stable errors; no inferred ambient scope.
- Open questions that must remain open: `OQ-005` evaluator independence, `OQ-011` correction semantics, `OQ-013` reproducibility details, and later policy/delegation taxonomy.

## Scope

### Allowed paths

- `packages/contracts/src/**` and contract tests when a canonical hashing/validation helper is required
- `packages/kernel/src/**` and `packages/kernel/package.json`
- `packages/adapters/persistence-sqlite/src/**` and `packages/adapters/persistence-sqlite/package.json`
- `migrations/sqlite/0003_command-receipts.sql`
- `tests/command-bus.test.ts` and `tests/persistence-sqlite.test.ts`
- `implementation/task-packets/TASK-M1-003.md`, `implementation/handoffs/TASK-M1-003.md`
- command/transaction operating documentation required to describe the actual behavior
- root workspace references and lockfile changes required by the package graph

### Forbidden paths

- domain command handlers for later M1 commands beyond the generic registry contract
- delegation, approval, policy, evaluator, domain-event, or outbox persistence implementations owned by later M1 tasks
- API routes, worker processes, semantic/world-model modules, or model/tool integrations
- changes to accepted decisions without a decision record

### Non-goals

- A generic ORM base class or ambient tenant/workspace context
- Making authorization decisions from model output
- Treating a successful handler/process as acceptance
- Persisting events/outbox messages before `TASK-M1-008`; the bus must expose explicit transactional ports and fail visibly if an unsupported adapter is asked to write them

## Contracts involved

- Records/state: `CommandExecutionResult`, `CommandReceipt`, `AuthorizationDecision`, authenticated principal
- Commands/events: generic validated `CommandEnvelope<TPayload>`; typed handler result with event/outbox drafts
- API/schema: TypeBox command envelope plus registered payload schema; stable command-bus error codes
- Adapter capabilities: file-backed SQLite, Kysely, explicit migration, canonical JSON payload hashing
- Authority/policy: authentication, scope validation, and authorization are injected ports; `ALLOW` is the only executable decision
- Provenance/evidence: correlation/causation and command identity remain in the envelope/result; no raw model traces are accepted

## Prescribed steps

1. Inspect the M1-002 identity adapter, command envelope schema, transaction contract, and error contract.
2. Restate behavior/data/files/tests/stop conditions before editing production code.
3. Add a canonical JSON value hash helper and a `command_receipts` migration with scoped uniqueness.
4. Define the registry, typed handler, authentication/scope/authorization/revision ports, transaction/event/outbox ports, receipt port, and stable bus errors.
5. Implement the fixed sequence: `parse -> authenticate -> validate scope -> authorize -> idempotency lookup -> expected revision -> transaction -> handler -> events/outbox -> result`.
6. Implement the SQLite receipt store and transaction wrapper without hiding unsupported event/outbox persistence.
7. Add focused ordering, validation, authorization, replay/conflict, and rollback tests.
8. Run narrow package tests, then the aggregate `pnpm verify` gate.
9. Self-review the diff and complete the handoff with exact evidence and deferred behavior.

## Required tests

- Unknown command, invalid envelope, and invalid payload fail with `VALIDATION_FAILED` before authentication.
- A registry cannot register duplicate command types and resolves only the public command definition.
- The observable middleware order is exactly the prescribed order; a failure short-circuits later stages.
- Non-`ALLOW` authorization fails closed with `UNAUTHORIZED` or `APPROVAL_REQUIRED`.
- A first command stores a scoped receipt; an identical idempotency key returns the same result without invoking the handler twice.
- Reusing a scoped key with a different command payload fails with `IDEMPOTENCY_CONFLICT`.
- A handler/receipt transaction failure leaves no receipt and propagates the typed failure.
- Receipt rows cannot cross tenant/workspace scope at the SQLite foreign-key boundary.
- Event/outbox drafts use explicit transaction ports; an adapter without those capabilities fails visibly rather than dropping them.

## Definition of done

- [x] Public command-bus and receipt behavior exists.
- [x] Failure behavior is typed and fail-closed.
- [x] Required tests pass against real SQLite and deterministic fakes.
- [x] Invariant evidence is recorded in the handoff and operations guide.
- [x] Documentation and schemas are current.
- [x] Only allowed paths are changed.
- [x] Handoff packet is complete.

## Stop conditions

- Implementing the fixed order would require silently resolving an open authority/evaluator question.
- Receipt atomicity cannot be guaranteed with the current SQLite transaction boundary.
- A required event/outbox behavior would require implementing `TASK-M1-008` early.
- Existing command-envelope contracts would need a breaking wire change.
