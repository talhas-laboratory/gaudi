# Task packet: `TASK-M1-008`

## Identity

- Milestone: M1 — Durable governance kernel
- Objective: persist immutable domain events and transactional outbox messages, then provide deterministic lease, retry, dedupe, and dead-letter behavior.
- Repository revision: `b3919a2` (M1-007 bounded policy registry; published as draft PR #15)
- Assigned role: event/outbox persistence and worker implementer
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs: `TASK-M1-003`, `TASK-M1-004`
- Required migrations/schemas: identity/workspace scope, command receipts, and revision helper contracts
- Required fixtures: a tenant/workspace/actor, one valid event envelope, one outbox message, and a deterministic UTC test clock
- Required commands that must already pass: `pnpm verify` on the M1-007 base

## Canonical grounding

- Context IDs: `ARC-GOVERNANCE`, `ARC-OVERVIEW`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-API-EVENTS`, `IMP-QUALITY`
- Decision IDs: `DEC-006`, `DEC-007`, `DEC-011`, `DEC-016`, `DEC-017`, `DEC-018`, `DEC-019`, `ADR-0003`, `ADR-0004`, `ADR-0005`, `ADR-0006`, `ADR-0007`, `ADR-0008`
- Invariant IDs: command state, event, outbox, and receipt writes are atomic; events are immutable past-tense facts; correlation and causation remain explicit; outbox delivery is at least once; leases expire and are recoverable; retry policy is deterministic; consumers deduplicate by message identity; poison messages become visible dead letters; tenant/workspace references cannot cross scope.
- Open questions that must remain open: `OQ-005` evaluator independence, `OQ-006` knowledge promotion, `OQ-007` staleness propagation, `OQ-012` privacy/access projection, and `OQ-013` reproducibility details.

## Scope

### Allowed paths

- `packages/kernel/src/outbox.ts` and public exports
- `packages/kernel/src/command-bus.ts` only for the transactional scope and draft timing contract
- `packages/adapters/persistence-sqlite/src/command-receipts.ts`
- `packages/adapters/persistence-sqlite/src/event-outbox-repository.ts`
- `packages/adapters/persistence-sqlite/src/database.ts` and public exports
- `migrations/sqlite/0007_events-outbox.sql`
- `tests/command-bus.test.ts`, `tests/event-outbox.test.ts`, and affected SQLite migration expectations
- `docs/operations/sqlite-migrations.md`
- `implementation/task-packets/TASK-M1-008.md`, `implementation/handoffs/TASK-M1-008.md`, and the taskboard status

### Forbidden paths

- API routes, CLI commands, PostgreSQL, external providers, worker process orchestration, semantic/world-model modules, or M2–M8 tables
- changing the EventEnvelope wire shape or claiming exactly-once external delivery
- performing external side effects inside the database transaction
- silently inventing inbox semantics, evaluator independence, privacy projection, or staleness policy
- mutating an applied event, outbox, or dead-letter record in place except for the explicitly modeled delivery state transitions

### Non-goals

- A distributed queue or scheduler. The adapter exposes a provider-neutral lease/worker port.
- Exactly-once side effects. Delivery remains at least once; consumer code owns idempotency by message ID.
- Artifact payload storage. Dead letters retain the original message/event linkage; `payload_artifact_id` remains nullable for the later artifact store.

## Contracts involved

- Records/state: `EventEnvelope`, `OutboxMessageDraft`, `OutboxMessageRecord`, `DeadLetterRecord`, and explicit `pending -> leased -> delivered|pending|dead_letter` transitions.
- Commands/events: no new command or wire schema; existing command handlers append event envelopes and enqueue outbox drafts in one transaction.
- API/schema: typed `CONFLICTED`, `NOT_FOUND`, `TENANT_SCOPE_VIOLATION`, `ILLEGAL_TRANSITION`, and `CAPABILITY_UNAVAILABLE` behavior where applicable.
- Adapter capabilities: SQLite domain-event, outbox, and dead-letter tables; atomic command transaction; lease/heartbeat/recovery/retry operations; deterministic clock and retry policy.
- Authority/policy: no new policy decision; worker operations are scoped by message owner and tenant/workspace.
- Provenance/evidence: event correlation/causation, aggregate revision, message dedupe key, and final error survive delivery failure.

## Prescribed steps

1. Inspect the command transaction, EventEnvelope contract, canonical data model, and ADR-0005; report any mismatch before editing.
2. Restate behavior, schema, allowed files, required tests, and stop conditions in the handoff.
3. Add provider-neutral retry/lease/worker contracts and pure deterministic retry/time helpers without changing the event envelope.
4. Add the scoped SQLite migration for immutable domain events, outbox state, and canonical dead-letter rows.
5. Wire event and outbox inserts into the existing command transaction, including command tenant/workspace scope checks and dedupe behavior.
6. Implement the SQLite lease, heartbeat, expiry recovery, retry, delivery, and dead-letter adapter.
7. Add real temporary-file SQLite tests for atomic rollback, tenant isolation, duplicate command/event behavior, lease recovery, deterministic backoff, delivery dedupe, and dead-letter correlation/causation retention.
8. Run narrow checks, then the aggregate `pnpm verify` gate.
9. Self-review the diff, update operational migration notes, mark only this task done, and complete the handoff with deferred boundaries.

## Required tests

- A command that appends an event and then fails before outbox/receipt completion leaves no event, outbox, or receipt rows.
- A committed command with the same scoped idempotency key/payload returns the stored result and creates no second event.
- Cross-tenant event, workspace, actor, and outbox references are rejected.
- Duplicate outbox enqueue with the same scoped dedupe key is idempotent; a conflicting payload is rejected.
- A leased message is not leased by another worker until its lease expires; expiry recovery makes it available again.
- Heartbeats and owner checks prevent a different worker from completing a lease.
- Retry delay follows the bounded exponential policy under a deterministic clock; a poison message reaches dead letter at the configured attempt threshold.
- A delivered message is not delivered a second time, while failed delivery remains retryable.
- Dead-letter retrieval preserves the original event correlation ID, causation ID, message ID, and final error.
- Immutable event and dead-letter history cannot be updated or deleted through normal SQL writes.

## Definition of done

- [ ] Public behavior exists.
- [ ] Failure behavior is typed.
- [ ] Required tests pass.
- [ ] Invariant evidence is recorded.
- [ ] Documentation/generated contracts are current.
- [ ] Only allowed paths changed.
- [ ] Handoff packet completed.

## Stop conditions

- The implementation would require changing the EventEnvelope wire schema or adding an unbounded policy language.
- SQLite cannot enforce tenant/workspace ownership or atomic event/outbox/receipt writes.
- Correct behavior would require claiming exactly-once external effects or silently choosing a consumer inbox strategy.
- A required decision would resolve `OQ-005`, `OQ-007`, `OQ-012`, `OQ-013`, or another open governance question.
