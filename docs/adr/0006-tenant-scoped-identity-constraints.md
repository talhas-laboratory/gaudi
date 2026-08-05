---
id: ADR-0006
title: Tenant-scoped identity and workspace constraints
status: accepted
date: 2026-08-05
task: TASK-M1-002
context: [DEC-006, BND-007, ARC-GOVERNANCE, IMP-DATA-MODEL]
---

# ADR-0006: Tenant-scoped identity and workspace constraints

## Context

The M1 identity records are the first relational objects that later commands, roles, approvals, and
events will reference. A syntactically valid ID from another tenant must not become visible or
assignable merely because an application caller supplied a different tenant parameter.

The canonical model names the tables and ownership fields but intentionally does not freeze a full
taxonomy for tenant, actor, or role statuses. The workspace lifecycle is already binding in the M1
milestone specification.

## Decision

- Store identity IDs as opaque non-empty text values and add composite uniqueness on every
  `(tenant_id, id)` parent key used by a scoped child.
- Enforce workspace, actor, and role ownership with composite foreign keys from
  `role_assignments`; use `ON DELETE RESTRICT` so history cannot disappear through a parent delete.
- Require repository methods to receive an explicit `tenantId` for every workspace-, actor-, role-,
  and assignment-scoped operation. Scoped reads return `null` for an inaccessible record; writes
  fail with `TENANT_SCOPE_VIOLATION` before and at the database constraint boundary.
- Constrain workspace status to `provisioning`, `active`, `suspended`, and `archived`. Keep tenant,
  actor, and role status values non-empty text until their governance state machines are specified.
- Start workspace revisions at `1`; role versions are positive integers. Assignment validity and
  revocation timestamps cannot precede `valid_from`.

## Alternatives considered

### Application-only tenant checks

Rejected because a missed repository predicate or direct SQL call would permit cross-tenant writes.

### Separate tenant-specific databases

Rejected for the local modular monolith; the canonical model requires tenant IDs and relational
constraints even when the first deployment uses one local tenant.

### Freeze every identity status enum now

Rejected because only the workspace lifecycle is specified by the current M1 contract. The other
status taxonomies remain explicit data until a later governance task establishes their transitions.

## Consequences

- Cross-tenant assignment attempts fail at both repository and SQLite foreign-key boundaries.
- Future tenant-scoped tables can follow the same composite-key convention.
- Status strings for tenants, actors, and roles remain extensible and require later task-owned
  evaluators before transitions are automated.

## Reconsider when

- A later task defines a stable tenant/actor/role lifecycle and can add a narrowing migration.
- Measured deployment isolation requires separate database ownership boundaries.

## Verification

`TASK-M1-002` must prove clean migration, same-tenant repository operations, scoped reads that do not
leak another tenant, and rejected cross-tenant role assignments.
