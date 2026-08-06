---
id: ADR-0005
title: Revisioned commands with transactional events and outbox
status: accepted
date: 2026-08-05
task: TASK-M0-001
context: [PRP-003, PRP-008, PRP-017, PRP-021, ARC-RUNTIME, ARC-GOVERNANCE]
---

# ADR-0005: Revisioned commands with transactional events and outbox

## Context

GAUDI must make authority, state transitions, provenance, retries, and external effects auditable. Direct CRUD handlers or agents writing tables would allow policies, revisions, events, and side effects to diverge. External operations such as indexing, execution, verification, and GitHub reporting cannot occur inside a database transaction.

## Decision

All canonical mutations enter through typed commands processed by the trusted kernel. Accepted mutations atomically persist the domain change, revision, domain events, outbox messages, and command result.

Command processing order:

```text
parse
-> authenticate
-> validate tenant/workspace scope
-> authorize
-> check idempotency
-> check expected revision
-> begin transaction
-> execute deterministic domain handler
-> persist records/revisions
-> persist domain events
-> persist outbox messages
-> persist command result
-> commit
```

External side effects run only after commit through outbox consumers.

Required semantics:

- An idempotency key is unique in explicit tenant/workspace scope.
- Same key and payload returns the stored result without duplicate effects.
- Same key with a different payload fails with `IDEMPOTENCY_CONFLICT`.
- Mutable aggregates require `expectedRevision`; mismatch fails with `STALE_REVISION` and no writes.
- Domain events are immutable past-tense facts with correlation and causation IDs.
- Consumers are idempotent by event/message ID.
- Outbox delivery is at least once, with lease, retry, dedupe, and dead-letter behavior.
- A process exit, agent response, review approval, or external status cannot bypass the command/gate path to acceptance.

## Alternatives considered

### CRUD service/repository calls from routes

Rejected because transition, authority, revision, and event behavior would be duplicated or bypassable.

### Publish events directly after transaction

Rejected because process failure between commit and publish loses integration work.

### Distributed transaction with external services

Rejected because adapters such as Git/GitHub/model providers cannot participate reliably and compensation would still be required.

### Full event-sourced aggregates

Not required initially. Durable events provide causality/audit/integration while relational revisions provide enforceable current state and queries.

### Exactly-once delivery claim

Rejected. The system provides at-least-once delivery plus idempotent consumers and deterministic deduplication.

## Consequences

### Positive

- One enforceable mutation path.
- Atomic state/audit/integration intent.
- Safe retries and visible concurrency conflicts.
- External failures do not corrupt canonical state.

### Costs and risks

- More explicit command/event schemas and handler plumbing.
- Consumers must implement idempotency.
- Read-after-command for async effects requires status queries/events.

## Reconsider when

- A proven use case needs a different consistency boundary and documents equivalent authority/audit guarantees.
- Event volume or retention requires a specialized event store while preserving command semantics.
- Multiple services require a saga protocol after modular extraction.

## Verification

M1 must inject failure between every transactional write, prove complete rollback, recover expired leases, deduplicate repeated delivery, dead-letter poison messages, and reconstruct the correlation/causation chain.
