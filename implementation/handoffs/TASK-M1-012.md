# Implementation handoff

## Identity

- Task ID: `TASK-M1-012`
- Candidate revision/commit: `203bbcc`
- Base revision: `bb75043` (M1-011 verification handoff)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: a deterministic real-SQLite recovery and adversarial suite covering transactional rollback at domain-event, outbox, and receipt boundaries; abandoned outbox lease recovery and owner enforcement; dedupe and exactly-once consumer invocation; expired and revoked approvals; bounded delegation expiry, revocation, scope, risk, and chaining attacks; atomic stale-revision competition; cross-tenant reads/writes and composite-FK attacks; and immutable event/outbox/dead-letter history.
- Behavior deliberately not implemented: a production chaos framework, process termination harness, schema changes, new authority semantics, external side-effect guarantees, M2–M8 behavior, or any resolution of `OQ-005`, `OQ-007`, `OQ-012`, or `OQ-013`.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `tests/adversarial-m1.test.ts` | Adds one isolated file-backed SQLite fixture and seven adversarial integration tests with fixed timestamps and deterministic cleanup | Atomic command writes, typed failures, lease recovery, delivery idempotency, authority fail-closed behavior, stale revision protection, tenant isolation, and immutable history |
| `implementation/taskboard.yaml` | Marks `TASK-M1-012` done | Ordered execution remains queryable and M1-012 is gated by M1-011 |
| `implementation/task-packets/TASK-M1-012.md` | Records completed scope and definition-of-done evidence | Worker scope and stop conditions remain explicit |
| `implementation/reference/traceability-matrix.md` | Indexes M1-012 as additional ADR-0005 evidence | Transaction/outbox guarantees have executable recovery evidence |

## Data/API/event impact

- Migrations: none.
- Schema changes: none.
- Commands/events: none; tests use existing transaction, event, outbox, approval, delegation, and revision contracts.
- Compatibility consequence: none. The suite exercises current M1 contracts without weakening production behavior.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm build` | passed | All workspace TypeScript projects compile |
| `pnpm exec vitest run --config vitest.config.mjs tests/adversarial-m1.test.ts` | passed (7 tests) | `tests/adversarial-m1.test.ts` real SQLite recovery/adversarial scenarios |
| `pnpm verify` | passed | Full format, lint, typecheck, architecture, fixture, generated, docs, taskboard, 5 contract tests, and 18 Vitest files / 82 tests |

## Invariant evidence

- Atomic state/event/outbox/receipt writes -> the first test injects typed failures after each write boundary, proves all durable rows are absent, then retries from the clean state successfully.
- Lease recovery and ownership -> the second test rejects a second owner before expiry, recovers at the exact expiry boundary, preserves attempt count and event causation metadata, and rejects the abandoned owner.
- Idempotent delivery -> the third test proves duplicate dedupe enqueue creates one row and a delivered message invokes its consumer once.
- Authority fails closed -> the fourth test materializes approval expiry, revocation, delegation expiry/revocation, object/risk mismatch, and one-hop chaining denial.
- Compare-and-increment -> the fifth test runs two expected-revision-1 updates and asserts exactly one winner plus one `STALE_REVISION` loser; final revision is 2.
- Tenant/workspace scope -> the sixth test checks scoped reads, composite-FK receipt rejection, event scope errors, approval/delegation scope errors, and no partial rows.
- Immutable history -> the seventh test rejects event, outbox identity, and dead-letter update/delete attempts after terminal failure. Existing M1 policy and approval tests cover their immutable/transition records.
- Stable failures and open questions -> assertions use typed codes or SQLite trigger/constraint messages; no test selects unresolved governance semantics.

## Decisions and assumptions

- New architectural decision: none. Existing `ADR-0005`, `DEC-017`, `DEC-018`, and M1 invariants are exercised as written.
- Assumptions: an injected `CommandBusError` thrown by the transaction callback is the deterministic failure seam; no process kill or wall-clock sleep is required. SQLite's atomic compare-and-increment is tested by concurrent promises against the same file-backed database.
- Open questions encountered: `OQ-005`, `OQ-007`, `OQ-012`, and `OQ-013` remain open and unchanged.

## Known limitations and risks

- The suite does not model OS/process termination or distributed SQLite deployment; it verifies the durable lease/transaction contracts at the adapter boundary.
- Exactly-once is proven for the persisted delivered-state/worker seam; external consumer idempotency remains an integration concern for later milestones.
- Policy and approval immutability evidence remains distributed across existing M1 suites rather than duplicated here.

## Review guidance

- Highest-risk code path: transaction rollback after staged writes and the expiry-boundary interaction between lease recovery and owner checks.
- Suggested reviewer jurisdiction: SQLite transaction/FK semantics, outbox state machine, authorization fail-closed behavior, and deterministic test isolation.
- Exact scenarios to challenge: throw after each staged transaction write, lease at `expiresAt - 1` versus `expiresAt`, duplicate dedupe with a different message ID, revoked/expired grants, simultaneous revision updates, forged composite-FK rows, and history mutation triggers.

## Interruption details

Not applicable; task completed.
