# GAUDI architecture decision records

Architecture decision records explain implementation choices that constrain later tasks. They complement the canonical product and system decisions in [`../../context/decisions/decision-log.md`](../../context/decisions/decision-log.md).

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-typescript-modular-monolith.md) | TypeScript modular monolith | Accepted |
| [0002](0002-json-schema-contracts.md) | JSON-Schema-first boundary contracts | Accepted |
| [0003](0003-kysely-explicit-migrations.md) | Kysely with explicit SQL migrations | Accepted |
| [0004](0004-sqlite-first-postgres-target.md) | SQLite-first canonical persistence with PostgreSQL target | Accepted |
| [0005](0005-command-event-outbox.md) | Revisioned command processing with transactional events and outbox | Accepted |
| [0006](0006-tenant-scoped-identity-constraints.md) | Tenant-scoped identity and workspace constraints | Accepted |
| [0007](0007-bounded-role-delegation-evaluator.md) | Bounded role and delegation evaluator | Accepted |
| [0008](0008-bounded-policy-registry-and-snapshots.md) | Bounded policy registry and immutable snapshots | Accepted |
| [0009](0009-versioned-composable-kernel-evaluators.md) | Versioned composable kernel evaluators | Accepted |
| [0010](0010-auditable-command-policy-inputs.md) | Auditable command policy inputs | Accepted |

## Rules

- ADR numbers are never reused.
- Accepted ADRs are not rewritten to hide a changed decision. Add a superseding ADR and link both records.
- Every ADR cites the canonical context IDs it implements.
- Dependency versions are exact implementation baselines, not permanent architectural truth. Version changes require lockfile verification; architecture changes require a new ADR.
