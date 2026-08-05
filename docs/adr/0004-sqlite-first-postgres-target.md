---
id: ADR-0004
title: SQLite-first persistence with PostgreSQL target
status: accepted
date: 2026-08-05
task: TASK-M0-001
context: [DEC-006, DEC-009, PRP-018, BND-002, BND-003]
---

# ADR-0004: SQLite-first persistence with PostgreSQL target

## Context

The first GAUDI slice must run locally with minimal operational prerequisites while exercising real relational constraints and transactions. The long-term system may need multi-process/hosted concurrency and PostgreSQL, but introducing both dialects before the kernel is proven would multiply migration and behavior work.

## Decision

Use SQLite as the canonical database for the first vertical slice and introduce PostgreSQL only after critical dialect-conformance tests exist.

- Initial Node driver baseline: `better-sqlite3` `13.0.3`.
- Every connection enables foreign keys.
- Use WAL mode, documented busy timeout, and short explicit write transactions.
- Store one default local tenant initially while retaining tenant ID and isolation constraints on every canonical record.
- Backups use a documented SQLite-safe mechanism, not arbitrary copying during writes.
- Repository/application contracts must not depend on SQLite-specific return types or SQL syntax.
- PostgreSQL is a target adapter, not simulated support. Do not claim support until its migrations and conformance suites pass.

## Conformance requirements before PostgreSQL support

- identical command/revision/idempotency outcomes;
- foreign-key and tenant-isolation behavior;
- accepted-revision immutability;
- event/outbox atomicity;
- leasing/retry/deduplication semantics;
- ordering and timestamp expectations;
- migration from a known logical fixture.

## Alternatives considered

### PostgreSQL from M1

Operationally robust and likely production target, but rejected for the first local slice because it increases setup, CI, and recovery burden before semantic behavior is validated.

### In-memory persistence

Rejected because it would avoid the exact transaction, migration, foreign-key, recovery, and staleness failures M1 must prove.

### Supporting SQLite and PostgreSQL simultaneously from the first migration

Rejected because premature portability often produces lowest-common-denominator designs and doubles unproven work.

### Document database

Rejected because essential authority, ownership, revision, and provenance relationships require strong relational enforcement.

## Consequences

### Positive

- One-command local development and deterministic integration tests.
- Real SQL/transaction behavior without external service setup.
- Fast disposable databases for adversarial suites.

### Costs and risks

- SQLite write concurrency is limited.
- PostgreSQL differences can still reveal incorrect abstractions later.
- Native driver installation must be validated on supported platforms.

## Reconsider when

- Concurrent workload or hosted deployment exceeds measured SQLite limits.
- Multi-process writer requirements become necessary.
- PostgreSQL-specific authorization, indexing, or operational features become required.
- Native-driver portability becomes a persistent blocker.

## Verification

M1 must test WAL/foreign-key configuration, busy/retry behavior, atomic rollback, safe backup/restore, and temporary database isolation. PostgreSQL must not be advertised until its conformance gate passes.
