---
id: ADR-0003
title: Kysely with explicit SQL migrations
status: accepted
date: 2026-08-05
task: TASK-M0-001
context: [DEC-006, PRP-003, PRP-009, BND-006, ARC-GOVERNANCE]
---

# ADR-0003: Kysely with explicit SQL migrations

## Context

GAUDI's trusted state relies on relational constraints, tenant ownership, immutable revisions, atomic command/event/outbox commits, and reconstructable provenance. The persistence layer needs type-safe query construction without hiding database behavior behind an active-record domain model or automatically generated migrations.

## Decision

Use Kysely `0.29.4` as the typed SQL query layer and maintain explicit ordered SQL migrations per supported dialect.

- Domain/application modules depend on repository/transaction ports, not Kysely.
- Persistence adapters own Kysely database types and SQL.
- Essential ownership and scope use columns, foreign keys, unique constraints, and checks—not only application validation or typed-edge rows.
- Each command runs through an explicit transaction boundary supplied by the persistence adapter.
- Migration files are immutable after application and carry task ownership in comments.
- SQLite and PostgreSQL migrations are separate where dialect behavior differs; conformance tests assert shared invariants.
- JSON columns are limited to versioned extension/external payloads. Authority, status, revision, provenance, and essential relations remain typed.

## Migration rules

Every migration includes:

- monotonic identifier and description;
- forward SQL;
- rollback SQL when safe, or explicit irreversibility rationale;
- post-migration invariant verification;
- clean-database test;
- upgrade-from-previous-fixture test.

Applied migrations are never edited. Corrections use a later migration.

## Alternatives considered

### Full ORM with generated migrations

Rejected initially because critical constraints and migration behavior must remain visible and reviewable. Convenience must not hide cross-tenant or revision semantics.

### Raw SQL only

Viable but increases mapping/query type errors across a large TypeScript model. Raw SQL remains available for migrations and complex queries.

### Event sourcing as the only canonical store

Rejected because GAUDI also needs strong current-state constraints, relational queries, and explicit immutable semantic revisions. Domain events remain durable audit/integration facts, not the only persistence representation.

### Graph database

Rejected initially because conceptual graphs do not remove the need for transactional scope, revisions, policy, approvals, and atomic outbox. Typed edge tables provide graph traversal semantics for the first slice.

## Consequences

### Positive

- Visible SQL and constraints for governance-critical behavior.
- Type-safe query construction without coupling domain records to an ORM.
- Supports the accepted SQLite-first/PostgreSQL-target direction.

### Costs and risks

- More deliberate mapping/repository code.
- Dialect-specific migrations and tests require maintenance.
- Compile-time Kysely types do not replace runtime/database constraints.

## Reconsider when

- Measured query/graph requirements cannot be met without unreasonable relational complexity.
- Migration maintenance dominates development and an alternative preserves equal visibility/control.
- A single production dialect is chosen permanently and simplifies the contract.

## Verification

M1 must test foreign keys, transaction rollback, stale revision protection, migration upgrade, and command/event/outbox atomicity against a real temporary database.
