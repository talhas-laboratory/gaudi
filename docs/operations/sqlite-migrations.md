---
id: OPS-SQLITE-MIGRATIONS
title: SQLite migrations and local database operations
status: accepted
type: operations
updated: 2026-08-06
depends_on: [ADR-0003, ADR-0004, IMP-DATA-MODEL, IMP-CROSS-CONTRACTS, IMP-API-EVENTS]
---

# SQLite migrations and local database operations

The local adapter uses better-sqlite3 with Kysely and opens each file-backed connection with
foreign-key enforcement, WAL mode, and a 5-second busy timeout by default. The adapter does not
support `:memory:` databases because the first slice must exercise WAL and real file lifecycle
behavior.

## Commands

From the repository root:

```bash
pnpm db:migrate -- --database /path/to/gaudi.sqlite
pnpm db:verify -- --database /path/to/gaudi.sqlite
```

If no path is supplied, the CLI uses `.gaudi/gaudi.sqlite` (ignored by Git). The migrations directory
can be overridden with `--migrations PATH` or `GAUDI_SQLITE_MIGRATIONS_PATH`. `GAUDI_DATABASE_PATH`
overrides the default database path.

`migrate` applies every pending migration. `verify` fails when the database has a pending migration,
an unknown applied migration, a changed description, or a non-contiguous history. `status` reports
the current history without requiring it to be current, and `down` rolls back exactly the latest
applied migration.

## Migration files

SQLite migrations live in [`../../migrations/sqlite/`](../../migrations/sqlite/). Each file is named
`YYYY_name.sql` and contains all of the following headers:

```sql
-- task: TASK-M1-001
-- description: Human-readable immutable description
-- up
CREATE TABLE example (id TEXT PRIMARY KEY);
-- down
DROP TABLE example;
```

The runner records the migration ID, description, and canonical UTC application time in
`schema_versions`. Applied descriptions and ordering are checked on every status/verify call. Never
edit an applied file; add a later migration for a correction. Up and down sections are executed
inside one explicit SQLite transaction together with the schema-version record, so a failed step
does not leave a partial migration.

The initial M1-001 migration adds only an inspection index to the adapter-owned schema-version
table. Domain tables begin in their owning M1 tasks, preserving the repository's module and
milestone boundaries.

`0002_identity-scope.sql` adds the first tenant-owned records: tenants, workspaces, actors, roles,
and role assignments. Every scoped child uses composite tenant foreign keys. The public
`SqliteIdentityRepository` requires a tenant ID on scoped reads and writes; a mismatched read returns
no record and a mismatched assignment raises `TENANT_SCOPE_VIOLATION`. Tenant, actor, and role status
strings remain non-empty but extensible; only the workspace lifecycle is constrained until a later
governance task specifies the other state machines.

## Command processing and receipts

The kernel command bus enforces this order for every registered command:

```text
parse -> authenticate -> validate scope -> authorize -> idempotency lookup
-> expected revision -> transaction -> handler -> events/outbox -> result
```

Payload schemas are registered with the command type and are checked together with the canonical
command envelope before authentication runs. Authentication, scope validation, authorization, and
revision checks are injected ports; the bus executes only an `ALLOW` authorization decision and
never infers tenant or workspace scope from ambient state.

`0003_command-receipts.sql` stores a committed result, canonical payload hash, and scoped
idempotency key. Repeating the same `(tenant, workspace, idempotency key)` with the same command
type and payload returns the stored result without invoking the handler. Reusing the key for a
different payload returns `IDEMPOTENCY_CONFLICT`.

The SQLite transaction wrapper persists receipts, domain events, and outbox messages atomically.
Event envelopes are stored as immutable past-tense facts with their aggregate revision, actor,
correlation ID, causation ID, and canonical JSON payload. The transaction scope passed by the command
bus is checked before insertion, and composite foreign keys reject cross-tenant workspaces or actors.
An outbox draft must reference an event in the same workspace. A repeated scoped dedupe key with the
same event/topic/payload is a no-op; a conflicting message is rejected with `CONFLICTED`.

`0007_events-outbox.sql` adds the `pending -> leased -> delivered` state machine, retry return to
`pending`, and `dead_letter` terminal state. `SqliteEventOutboxRepository.leaseNext` first returns
expired leases to `pending`, then claims the earliest available message for an owner and increments
its attempt count. Heartbeats and completion require the current owner and an unexpired lease.
`OutboxWorker` accepts an injected clock and bounded exponential retry policy, so retry availability
is deterministic in tests. At the configured attempt threshold, the original outbox message is
marked `dead_letter` and a dead-letter row preserves the message, event, correlation/causation chain,
and final error. Delivery is deliberately at least once; a delivered row is not leased again, while
consumer-side idempotency remains required for process-loss windows. SQLite triggers reject illegal
outbox state transitions and mutation of an outbox message's identity, topic, payload, or dedupe key.

## Revisioned workspace updates

`SqliteWorkspaceRevisionRepository` is an explicit scoped repository, not a generic ORM base. Its
rename operation performs one SQLite `UPDATE` constrained by `(tenant_id, id, revision)` and
increments the revision in the same statement. A successful update from revision `N` returns `N+1`;
an outdated expected revision returns `STALE_REVISION` with expected/actual values and performs no
write. A missing or cross-tenant workspace returns `NOT_FOUND`. Workspace status is deliberately not
changed by this helper; lifecycle transition policy belongs to later governance commands.

## Role and delegation evaluation

`0004_delegation-grants.sql` stores one-hop grants with composite tenant/workspace/actor foreign
keys, exact action/object scopes (or the explicit `*` scope), a non-negative risk ceiling, expiry,
revocation, and revision `1` at creation. `SqliteDelegationGrantRepository` requires explicit tenant
and workspace scope for reads and rejects mismatched parent records before insertion.

`RoleDelegationEvaluator` is deterministic and default-deny. It accepts explicit role capability
bindings rather than deriving authority from role names. A direct active role can allow a request when
the action, object, and risk fit. A delegation can allow only when the grantee, scope, and time fit
and the grantor has a direct capability at least as broad as the grant. Expiry or revocation at the
evaluation instant denies immediately; delegation chains, policy inheritance, and richer scope
languages remain deferred to later M1 tasks.

## Exact-target approvals

`0005_approvals.sql` stores approvals with explicit tenant/workspace scope, target type and ID,
target revision, bound approver, decision, expiry, revocation, and an optional evidence-artifact
reference. The target columns are never updated by a transition. Composite foreign keys prevent an
approval from naming a workspace or approver owned by another tenant. Artifact references remain
opaque to the approval service; M2 now persists their immutable metadata, while byte reads still
require the provider-specific artifact store and authorization decision.

`ApprovalService` authorizes creation, decision, and revocation through an injected authorizer. It
allows only `ALLOW`, requires the bound approver to decide, and exposes typed `UNAUTHORIZED`,
`APPROVAL_REQUIRED`, `NOT_FOUND`, and `ILLEGAL_TRANSITION` failures. A pending or approved approval
whose `expires_at` is at or before the evaluation clock is materialized as `expired`; revocation is
immediate. `findApplicable` matches all scope, target, and revision fields and returns only an
approved, unrevoked, unexpired record, so approval for revision `N` cannot satisfy revision `N+1`.

## Versioned policy definitions and snapshots

`0006_policy-registry.sql` stores immutable policy definitions by tenant/workspace scope, policy type,
and positive version. Definitions are JSON bodies with a canonical content hash; the adapter never
updates an applied definition. A snapshot selects the highest `active` version for each policy type at
tenant precedence `0` and workspace precedence `1`, and stores both selected records plus a content
hash of the exact assembly.

The registry does not execute policy JSON. An injected, versioned tightening evaluator must mark a
workspace definition as `equal` or `tightens` relative to its tenant definition. A `loosens` or
`incomparable` result is blocked unless an exact, authorized `PolicyOverrideRecord` supplies rationale,
approver, expiry, and evidence linkage. Overrides are persisted and linked to the snapshot item; an
expired, mismatched, denied, or missing override fails closed. Snapshot, item, override, and policy
definition rows are immutable, and SQLite triggers enforce scope relationships at the database
boundary in addition to repository checks.

## Source evidence registry

`0008_artifact-source-registry.sql` adds the M2 source/evidence boundary. `artifacts` owns immutable,
tenant/workspace-scoped metadata for content-addressed bytes, including the SHA-256 digest, byte
length, media/schema metadata, classification, creator, and adapter storage locator. The registry
does not read or authorize bytes; the local artifact adapter remains the replaceable byte provider.

`sources` records explicit source identity, external reference, descriptive authority class, retained
permission-policy reference, lifecycle status, and an aggregate revision. `source_revisions` pins an
exact external version, observation time, content hash, immutable artifact metadata, canonical JSON
metadata, and current/stale status. Composite foreign keys and SQLite triggers verify that source,
workspace, artifact, actor, permission policy, and hash belong together. Source identity and
provenance are immutable; source revisions can only transition from `current` to `stale`.

`SqliteSourceRegistry.recordSourceRevision` compares the expected source aggregate revision, registers
the supplied artifact metadata in the same transaction, increments the source revision, marks the
prior current revision stale, and appends `SourceRevisionRecorded` plus (when applicable)
`SourceRevisionStaled` domain events and outbox messages atomically. Staleness is intentionally local
to the immediately superseded source revision; graph-wide invalidation remains a later task.

## World-model records

`0009_world-model-records.sql` adds the typed relational world-model boundary. `entities` own stable
identity and canonical keys; `entity_revisions` preserve immutable display/attribute snapshots with
valid-time bounds and compare-and-increment aggregate revisions. `claims` retain explicit subject,
predicate, object-or-scalar value shape, epistemic status, determination, confidence, applicability
scope, observation time, lifecycle status, and temporal bounds.

Claims do not become authoritative merely by being stored. Non-assumed registrations must include
one or more `claim_provenance` records that point to same-scope source revisions and match their exact
content hashes. Assumed claims remain explicitly attributed to their creating actor. Contradiction,
dispute, and supersession are append-only `claim_relations`, so conflicting claims remain visible
instead of being overwritten. `typed_edges` use explicit endpoint and relation types, validate each
endpoint's tenant/workspace scope, and preserve temporal/status metadata. Graph-wide staleness
propagation remains deferred to later M2 tasks.

`SqliteClaimCommandService` provides the first governed claim-transition boundary without adding a
new claim table or an HTTP route. `ProposeClaim` registers a proposed immutable claim. `ValidateClaim`,
`DisputeClaim`, and `SupersedeClaim` create a new claim ID at `prior.revision + 1`, preserve the
prior row, and append explicit `supersedes` (and, for disputes, `disputes`) relations. Validation and
dispute commands require semantic continuity for the target claim; supersession may intentionally
change semantic content. Every command calls an injected authorizer and accepts only `ALLOW`.

The command service performs an idempotency recheck inside one SQLite transaction, then writes the
claim/relation rows, a past-tense claim event, one deduplicated outbox message, and the generic
command receipt atomically. A replay with the same scoped idempotency key and payload returns the
stored result; a different payload conflicts. Expected-revision mismatches, foreign-scope targets,
authorization denial/approval requirements, and any event/outbox/receipt conflict roll back all
claim and relation writes. The authorizer receives the command action, explicit scope, actor, and
target revision; promotion thresholds, policy semantics, and graph-wide invalidation remain open
questions.
