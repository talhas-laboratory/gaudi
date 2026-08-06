---
id: DEC-LOG
title: Architectural Decision Log
status: canonical
type: decisions
updated: 2026-08-05
tags: [decisions, adr, rationale, tradeoffs]
---

# Architectural decision log

Each decision records the current accepted direction. Implementation-specific decisions should eventually move into individual ADR files while remaining indexed here.

## DEC-001 — Independent semantic control plane

**Status:** accepted

**Decision:** Build GAUDI as a control plane integrated into existing tools, not as a replacement workspace.

**Rationale:** Context and lineage need one durable semantic authority, while adoption friction is lowest when users remain in native tools.

**Consequences:** Integrations stay thin; a cockpit is secondary; adapters and shared identity become important.

## DEC-002 — Station as primary cognitive abstraction

**Status:** accepted

**Decision:** Model bounded transformations as stations rather than generic workflow nodes or persistent agents.

**Rationale:** Purpose, perception, authority, epistemics, evaluation, and handoff remain meaningful even when the executing model changes.

**Consequences:** Actor and station state are separate; station definitions are typed and versioned.

## DEC-003 — Stable kernel plus configurable station graphs

**Status:** accepted

**Decision:** Keep universal runtime primitives small and express domain behavior through station types, configurations, operator implementations, and evaluators.

**Rejected alternative:** One universal pipeline or exhaustive station taxonomy.

## DEC-004 — Hybrid context acquisition

**Status:** accepted

**Decision:** Ground the actor first, provide a small initial context plan, then allow iterative structured retrieval through governed brokers.

**Rejected alternatives:** Central compiler predicts everything up front; autonomous actor receives unrestricted source access.

## DEC-005 — Four linked graph structures

**Status:** accepted

**Decision:** Maintain distinct world, station, derivation, and control structures.

**Rationale:** They answer different questions and have different lifecycle semantics.

## DEC-006 — Typed relational canonical storage initially

**Status:** accepted

**Decision:** Use relational constraints for canonical persistence and typed edges for semantic relationships; do not require a graph database initially.

**Rationale:** Tenant isolation, revisions, authority, atomicity, and migrations benefit from strong relational enforcement.

## DEC-007 — Explicit epistemic separation

**Status:** accepted

**Decision:** Preserve observed, reported, inferred, assumed, generated, validated, disputed, and superseded states.

**Consequence:** Model output cannot silently become source truth or authoritative policy.

## DEC-008 — Operator family and implementation separation

**Status:** accepted

**Decision:** Reuse abstract operator vocabulary while requiring station-compatible typed implementations.

**Rationale:** Context does not substitute for domain models, tools, or validity limits.

## DEC-009 — Cursor-first software vertical slice

**Status:** accepted

**Decision:** Prove the kernel through the feature-request-to-validated-code workflow.

**Consequence:** Cross-domain libraries, federation, and ontology-wide cockpit work are deferred.

## DEC-010 — Incremental ontology through work

**Status:** accepted

**Decision:** Persist new organizational structure initially as scoped, evidence-backed claims and promote it through governance.

**Rejected alternative:** Require a complete ontology before workflow value.

## DEC-011 — Server-side/repository acceptance

**Status:** accepted

**Decision:** Editor guidance is advisory; durable acceptance is performed by governed server or repository checks.

## DEC-012 — Neutral source/emergence primitive

**Status:** accepted

**Decision:** Preserve claimed spiritual, intuitive, or cultural sources with attribution but use a neutral technical source/emergence representation.

## DEC-013 — Defer deep persistent user-semantic model

**Status:** accepted

**Decision:** For the software MVP, retain only confirmed glossary, decisions, corrections, and explicit preferences needed for the task. Do not make inferred personal cognition a prerequisite.

## DEC-014 — One control plane before federation

**Status:** accepted

**Decision:** Prefer one GAUDI deployment with isolated workspaces, Git/CI boundaries, and adapters. Native federation is justified only by irreducible authority boundaries and is deferred.

## DEC-015 — M0–M8 implementation roadmap

**Status:** accepted

**Decision:** Preserve the established milestone boundaries: M0 foundation; M1 governance; M2 workspace genesis; M3 context/Mission proposal; M4 requirements/tests/gates; M5 execution; M6 evidence/completion; M7 review/revision; M8 verification/acceptance/operations/integrations.

**Rationale:** These boundaries keep facts, interpretation, authorization, execution, evidence, review, and acceptance separate. M2–M6 are first proven as one thin deterministic vertical slice.

## DEC-016 — TypeScript modular-monolith implementation

**Status:** accepted for initial implementation

**Decision:** Use a strict TypeScript/pnpm modular monolith with separate API and worker processes, JSON-Schema-first contracts, Kysely/explicit SQL migrations, SQLite for the first local slice, and PostgreSQL as a later dialect target.

**Rationale:** Shared contracts with the Cursor extension, strong discriminated unions, relational governance constraints, low operational complexity, and replaceable adapters.

**Reconsider when:** measured scaling, deployment, or language/tooling constraints demonstrate a concrete limitation.

## DEC-017 — Tenant-scoped identity constraints

**Status:** accepted for M1 implementation

**Decision:** Store the first identity/scope records in one SQLite schema with explicit tenant IDs,
composite tenant-owned foreign keys, and repository methods that require tenant scope. Keep only the
workspace lifecycle statuses fixed initially; tenant, actor, and role statuses remain non-empty
scoped values until their transitions are specified.

**Rationale:** Relational constraints must enforce tenant isolation even when an application caller is
incorrect or malicious, while premature status taxonomies would silently resolve governance questions
that the current corpus leaves open.

**Implementation record:** `ADR-0006` and `TASK-M1-002`.

## DEC-018 — Bounded role and delegation evaluator

**Status:** accepted for M1 implementation

**Decision:** Use a deterministic default-deny evaluator with explicit role capability inputs,
exact-or-`*` action/object scopes, numeric risk ceilings, temporal assignment/grant checks, and
one-hop delegation. A delegated grant cannot exceed the grantor's direct capability. Eligible role
statuses are configurable and default to `active`; this does not define the future role taxonomy.

**Rationale:** M1 needs an inspectable authorization boundary without inventing a general policy
language, transitive delegation semantics, or implicit capabilities from role names before the
policy registry task owns those decisions.

**Implementation record:** `ADR-0007` and `TASK-M1-005`.

## DEC-019 — Bounded policy registry and immutable snapshots

**Status:** accepted for M1 implementation

**Decision:** Store immutable tenant/workspace policy definitions by positive version and assemble
reconstructable workspace snapshots with tenant precedence `0` and workspace precedence `1`. Keep
policy semantics behind an inspectable `PolicyTighteningEvaluator`; only equal or tightening
workspace definitions are accepted without an override. Loosening or incomparable definitions
require an exact, authorized, expiring `PolicyOverrideRecord` with rationale and audit linkage.

**Rationale:** The kernel needs deterministic policy inputs without silently inventing a general policy
language or allowing narrower configuration to weaken broader constraints. Exact snapshots preserve
the policy versions used by later authorization and evaluator decisions.

**Implementation record:** `ADR-0008` and `TASK-M1-007`.

## DEC-020 — Versioned composable kernel evaluators

**Status:** accepted for M1 implementation

**Decision:** Keep evaluator implementations code-defined, versioned, and inspectable behind a
provider-neutral kernel port. Return a schema-versioned result with `PASS`, `FAIL`, `UNKNOWN`, or
`BLOCKED`, rule IDs, reasons, evidence references, evaluator version, policy snapshot ID, and
evaluation timestamp. Compose non-empty uniquely identified evaluators with deterministic `all`,
`any`, and `atLeast` semantics; preserve child provenance and fail visibly on policy/timestamp
conflicts. Keep `StartRun` and `AcceptMission` seed checks pure and exact-target scoped.

Evaluator decisions remain distinct from authority decisions (`ALLOW`, `DENY`,
`REQUIRE_APPROVAL`). This decision does not choose independent verification; `OQ-005` remains open.

**Rationale:** Later gates and acceptance checks need a stable kernel primitive that can be reused
across stations and adapters without inventing a general policy language or allowing model output
to become authority. Explicit result metadata makes replay and review possible while preserving
uncertainty and blocked prerequisites.

**Implementation record:** `ADR-0009` and `TASK-M1-009`.

## DEC-021 — Persist the authorization policy reference in command results

**Status:** accepted for M1 implementation

**Decision:** A committed `CommandExecutionResult` carries an additive nullable
`policySnapshotId` reference to the immutable policy snapshot supplied to authorization. New
command results always write the field, including an explicit `null` when no snapshot was bound.
Receipts written before this field existed remain readable and are reported by audit reconstruction
as `POLICY_SNAPSHOT_NOT_RECORDED`; reconstruction never substitutes the latest workspace policy or
re-runs authorization.

**Rationale:** `DEC-019` makes exact policy snapshots the reproducible input to authorization and
evaluation, while the M1 exit requires a complete audit reconstruction. Persisting only the command
payload and resulting event cannot identify which immutable snapshot was used. A nullable additive
reference preserves compatibility and makes absent, unbound, and missing evidence distinguishable.

**Consequences:** Audit queries can load the exact snapshot by ID and surface an explicit finding
when the reference is absent or no longer readable in the requested scope. The field does not store
private reasoning, policy semantics, or evaluator-independence claims; `OQ-005`, `OQ-007`, `OQ-012`,
and `OQ-013` remain open.

**Implementation record:** `ADR-0010` and `TASK-M1-011`.

## Superseded or corrected propositions

- “Every operator can be universal if context changes” is superseded by DEC-008.
- “A station completely defines its own reality” is superseded by conditional perception and escalation.
- “Distributed consciousness” is retained as philosophical source language, not technical architecture.
- “One graph represents the system” is superseded by DEC-005.
