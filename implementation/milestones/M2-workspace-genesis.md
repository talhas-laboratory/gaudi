---
id: IMP-M2
title: M2 Workspace Genesis and Evidence Model
status: planned
type: milestone
updated: 2026-08-05
depends_on: [IMP-M1]
---

# M2 — Workspace genesis and evidence model

## Boundary

M2 builds a persistent, versioned, evidence-backed representation of one software workspace and exact repository revision. It records facts and scoped claims; it does not interpret a task or propose a mission.

M2 uses Thought Tube primitives only as a constrained software/codebase modeling profile. It does not import the full personal or metaphysical ontology.

## Required behavior

- Register sources and immutable revisions with authority and permissions.
- Store source artifacts separately from claims.
- Represent facts, claims, interpretations, conflicts, provenance, branches, gaps, modules, and readiness without flattening them.
- Index one repository revision into typed code elements and relations.
- Generate candidate workspace-model revisions.
- Require explicit acceptance before a model revision becomes approved context.
- Preserve disagreement, uncertainty, source applicability, and staleness.

## Source authority classes

Initial enum:

```text
authoritative_policy
approved_decision
system_of_record
repository_state
first_party_report
secondary_report
generated_analysis
```

Authority is not the same as truth. Repository state is authoritative about code at a commit but not necessarily about intended product behavior.

## Software profile entities

Initial types:

```text
Repository
RepositoryRevision
File
Directory
Module
Symbol
Class
Function
Interface
Route
DatabaseTable
ConfigurationKey
TestCase
DocumentationSection
DomainConcept
Owner
```

Initial relations:

```text
contains
defines
imports
invokes
implements
extends
reads
writes
exposes
configures
tests
documents
owned_by
depends_on
```

Relations must cite indexer evidence and repository revision. Unsupported semantic purpose is a claim, not a code fact.

## Workspace genesis pipeline

```text
register source
-> record immutable source revision
-> extract observed records
-> normalize entities and relations
-> propose claims and conflicts
-> assemble candidate model revision
-> evaluate completeness/provenance
-> human/kernel acceptance
-> publish accepted workspace model revision
```

## Tasks

### TASK-M2-001 — Artifact store

Implement content-addressed local artifact storage with atomic write, hash verification, media/schema metadata, tenant namespace, read authorization, and immutable references.

Tests: duplicate content dedupes metadata safely; wrong hash rejects; cross-tenant read denies; partial file write never appears complete.

### TASK-M2-002 — Source registry

Implement `RegisterSource` and `RecordSourceRevision`, authority class, permission policy reference, external identity, revision hash, and source-stale event.

### TASK-M2-003 — World-model records

Implement entities, entity revisions, claims, claim provenance, typed edges, temporal/applicability scope, contradiction, dispute, and supersession.

Do not create generic property bags for ID, type, scope, status, or provenance.

### TASK-M2-004 — Claim commands

Implement:

```text
ProposeClaim
ValidateClaim
DisputeClaim
SupersedeClaim
```

Only authorized validation changes a claim to `validated`; validation creates a new revision.

### TASK-M2-005 — Git source adapter

Given repository URL/path and commit SHA:

- verify commit exists;
- record tree hash;
- enumerate tracked files without executing repository code;
- respect ignore/size/binary policies;
- create immutable repository revision artifact manifest;
- never index working-tree state without explicit snapshot identity.

### TASK-M2-006 — TypeScript repository indexer

For the first slice, parse TypeScript/JavaScript AST and emit files, symbols, imports, exports, calls that can be statically resolved, routes/config/tests through explicit recognizers.

Every emitted relation includes parser/indexer version and source location. If resolution is ambiguous, emit a candidate relation with lower confidence or gap; do not select silently.

### TASK-M2-007 — Generic fallback indexer

For unsupported languages, emit file/directory/module facts, text search anchors, and declared gaps. Do not pretend semantic parity with the TypeScript indexer.

### TASK-M2-008 — Workspace model assembler

Assemble selected source/entity/claim revisions into a content-hashed candidate revision. Members are immutable references. Generate completeness report:

- source coverage;
- unindexed files/languages;
- unresolved relations;
- disputed claims;
- missing owners/docs/tests;
- permission-excluded regions.

### TASK-M2-009 — Workspace model acceptance

Kernel evaluator checks source revisions current, member references valid, provenance present, forbidden cross-tenant links absent, and required human approval when configured.

### TASK-M2-010 — Workspace query API

Expose queries by entity, relation, source, claim status, repository location, and model revision. Always return epistemic/provenance envelope.

### TASK-M2-011 — Incremental refresh/staleness

Record new commit as a new repository revision, reuse content-addressed unchanged elements where safe, and mark model revisions depending on replaced sources stale. Never mutate old index rows.

### TASK-M2-012 — Reference workspace fixture

Ingest the notification-preferences fixture and check in its expected source manifest, entity inventory, relation inventory, explicit gaps, and accepted model revision hash.

## Required tests

- Original source artifact remains byte-identical after interpretation.
- Claim cannot exist without source/derivation provenance unless explicitly `assumed` with actor.
- Conflicting claims coexist and query as conflicted.
- Repository revision pins exact commit and tree.
- Indexer never reads untracked/ignored file unless configured.
- Static ambiguity remains visible.
- Accepted model revision membership is immutable.
- New source revision marks dependent model stale.
- Query cannot omit epistemic status.
- Unsupported language produces declared gap, not false empty result.
- Reference fixture model reconstructs deterministically.

## Non-goals

- Inferring universal component purpose.
- Task relevance or impact analysis.
- Runtime call tracing.
- Executing repository code.
- Complete polyglot program graph.
- Mission or requirement generation.

## Exit gate

Ingest the reference repository at a named commit, produce an evidence-backed workspace model containing code facts, claims, conflicts, and gaps, accept it through governance, query it reproducibly, then ingest a changed commit and observe correct staleness without altering prior revisions.

## Handoff to M3

Provide accepted workspace model ID/hash, exact repository revision, entity/relation query contracts, source permission behavior, gap report, claim promotion API, and deterministic fixture.
