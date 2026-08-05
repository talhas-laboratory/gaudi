# Implementation handoff

## Identity

- Task ID: `TASK-M1-008`
- Candidate revision/commit: local M1-008 implementation commit in the stacked draft PR
- Base revision: `b3919a2` (M1-007 bounded policy registry; published as draft PR #15)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: immutable domain-event persistence; atomic command receipt/event/outbox writes; scoped outbox dedupe; provider-neutral lease/heartbeat/expiry recovery; deterministic bounded exponential retry; delivered and dead-letter transitions; dead-letter retrieval with the original event/correlation/causation chain; SQLite transition and identity triggers.
- Behavior deliberately not implemented: API/CLI/standalone worker process, PostgreSQL, artifact payload storage, consumer inbox tables, exactly-once side effects, event-envelope wire changes, semantic modules, or open governance questions.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/kernel/src/outbox.ts` | Provider-neutral outbox records, retry policy/time helpers, typed failures, repository port, and one-message worker | deterministic retries; explicit lease ownership; at-least-once delivery remains visible |
| `packages/kernel/src/command-bus.ts` | Optional transaction scope and `availableAt`-capable outbox draft export; command bus passes tenant/workspace scope | event/outbox drafts cannot silently cross the command scope |
| `packages/kernel/src/index.ts` | Public outbox exports | adapters and later workers depend on stable kernel ports |
| `packages/adapters/persistence-sqlite/src/database.ts` | Kysely table types for events, outbox, and dead letters | typed adapter boundary |
| `packages/adapters/persistence-sqlite/src/event-outbox-repository.ts` | SQLite event/outbox writes, reads, lease/heartbeat/recovery, retry, delivery, dead-letter mapping | real transactional persistence and owner/expiry checks |
| `packages/adapters/persistence-sqlite/src/command-receipts.ts` | Wires event/outbox ports into the existing SQLite command transaction with an injectable clock | receipts, events, and outbox commit or roll back together |
| `packages/adapters/persistence-sqlite/src/index.ts` | Public event/outbox adapter exports | modular composition boundary |
| `migrations/sqlite/0007_events-outbox.sql` | Domain-event, outbox, dead-letter tables, indexes, FKs, state/identity/immutability triggers | relational scope enforcement and legal outbox transitions |
| `tests/command-bus.test.ts` | Updated command fixture and atomic event/receipt behavior | command idempotency and event persistence evidence |
| `tests/event-outbox.test.ts` | Real SQLite rollback, dedupe, scope, lease, retry, delivery, dead-letter, and immutability tests | M1-008 invariant evidence |
| `tests/persistence-sqlite.test.ts` | Clean migration history includes `0007_events-outbox` | upgrade/verification evidence |
| `docs/operations/sqlite-migrations.md` | Actual event/outbox operational behavior and failure semantics | operator-facing migration and recovery guidance |
| `implementation/reference/traceability-matrix.md` | ADR-0005 to M1-008 evidence row | invariant discoverability |
| `implementation/task-packets/TASK-M1-008.md` | Bounded worker instructions and completion checklist | one-task scope and open-question boundaries |

## Data/API/event impact

- Migrations: adds `domain_events`, `outbox_messages`, and canonical `dead_letters` in `0007_events-outbox.sql`; events and dead letters are append-only, while outbox delivery state is constrained to legal transitions.
- Schema changes: no generated wire schema changes. `OutboxMessageDraft.availableAt` is optional and defaults to the transaction adapter clock; the existing EventEnvelope shape is unchanged.
- Commands/events: existing command handlers can now append typed event envelopes and enqueue messages in the same command transaction. A duplicate scoped dedupe key with the same event/topic/payload is idempotent; a conflicting key fails.
- Compatibility consequence: SQLite command fixtures that emit events must create an actor referenced by the event. Adapters without these tables would now fail through their own capability boundary rather than silently discarding drafts.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm exec vitest run --config vitest.config.mjs tests/event-outbox.test.ts tests/command-bus.test.ts tests/persistence-sqlite.test.ts` | passed (3 files, 16 tests) | atomicity, dedupe, scope, lease/heartbeat recovery, retries, delivery, and migration history |
| `pnpm typecheck` | passed | strict workspace build |
| `pnpm verify` | passed (13 files, 53 tests) | formatting, lint, typecheck, architecture, fixture, generated, docs, taskboard, and aggregate test suite |

## Invariant evidence

- Atomic command commit -> `event-outbox.test.ts` injects a missing event before receipt completion and observes zero event/outbox/receipt rows after rollback; command-bus test persists an event with its receipt.
- Tenant/workspace isolation -> transaction scope checks, composite event/outbox/workspace/actor FKs, and the mismatch test return `TENANT_SCOPE_VIOLATION` with no rows.
- Immutable event history -> `domain_events_no_update`/`no_delete` triggers reject direct mutation and deletion.
- Dedupe -> scoped identical enqueue is a no-op; a changed payload under the same dedupe key returns `CONFLICTED`; a delivered message is not leased or consumed again.
- Lease ownership and recovery -> a second worker is denied before expiry; expiry recovery reclaims the message and increments the attempt count; heartbeat/completion require owner and unexpired lease.
- Deterministic retry -> injected clock plus `{maxAttempts, baseDelayMs, maxDelayMs}` produces exact availability; the second poison attempt reaches `dead_letter`.
- Provenance retention -> dead-letter retrieval includes the original message/event and preserves event `correlationId`, `causationId`, and final error.
- Legal outbox transitions -> SQLite state trigger permits only pending→leased and leased→pending/delivered/dead_letter; identity/payload fields remain immutable.

## Decisions and assumptions

- New decision introduced: none. This task implements accepted `ADR-0005`; no new event wire semantics or consumer exactly-once claim was added.
- Assumptions: attempts count leases (including leases later recovered); `maxAttempts` is inclusive; retry delay is `min(maxDelayMs, baseDelayMs * 2^(attempt-1))`; a consumer is invoked after leasing and owns idempotency for process-loss windows.
- Open questions encountered: evaluator independence (`OQ-005`), staleness propagation (`OQ-007`), privacy/access projection (`OQ-012`), and reproducibility details (`OQ-013`) remain open and were not inferred.

## Known limitations and risks

- `OutboxWorker` processes one message at a time; scheduling, concurrency limits, metrics, and process supervision belong to the later worker/API tasks.
- Dead-letter payload artifact linkage is nullable until the artifact store exists. Correlation/causation is retained through the linked immutable event rather than duplicated in the M1 dead-letter table.
- Consumer-side idempotency remains required if a process exits after the consumer side effect but before `markDelivered`; this is the accepted at-least-once boundary, not an exactly-once guarantee.
- Direct transaction-manager calls without an explicit scope retain the existing low-level adapter API; command-bus calls always pass tenant/workspace scope.

## Review guidance

- Highest-risk code path: `leaseNext`/`recordFailure` plus SQLite trigger and transaction ordering around event/outbox/receipt writes.
- Suggested reviewer jurisdiction: persistence and distributed-delivery semantics.
- Exact scenarios to challenge: lease expiry at the exact timestamp boundary, heartbeat after expiry, two workers racing for one pending row, duplicate dedupe keys with changed payload, retry threshold off-by-one, process loss before `markDelivered`, cross-tenant actor/workspace references, and event correlation/causation recovery from dead letters.
