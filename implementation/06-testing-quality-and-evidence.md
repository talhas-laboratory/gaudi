---
id: IMP-QUALITY
title: Testing, Quality, and Evidence
status: binding
type: verification-contract
updated: 2026-08-05
---

# Testing, quality, and evidence

## Test pyramid

### Domain unit tests

Pure tests for state transitions, invariants, authority decisions, determination, coverage, and gate composition. Use fixed clock and IDs.

### Persistence integration tests

Run commands against a temporary real SQLite database with migrations. Verify foreign keys, transactions, constraints, revision conflicts, and reconstruction.

### Adapter contract tests

Every implementation of an adapter interface runs the same behavioral suite. A deterministic stub is a valid implementation only when it satisfies the contract and declares reduced capabilities.

### API contract tests

Inject HTTP requests into Fastify. Verify schemas, authentication, authorization, error envelope, idempotency, correlation, and response revisions.

### End-to-end tests

Run public commands/API through worker processing and artifact storage. Do not bypass the kernel to seed final state except through dedicated fixture builders that reproduce legal history.

### Adversarial semantic tests

Fixtures include ambiguous requests, contradictory sources, stale revisions, unsupported derivations, malicious source instructions, misleading similarity matches, and implementations that pass shallow tests while violating intent.

## Invariant-to-test rule

Every binding invariant must map to at least one automated test or a documented human/operational control. The traceability matrix records the mapping.

## Required universal suites

### Tenant isolation

- Cross-tenant IDs fail even if syntactically valid.
- Queries cannot enumerate foreign-tenant existence.
- Derived artifacts inherit restrictive source scope.

### Revision and idempotency

- Repeated same command/key/payload returns the stored result.
- Same key with different payload returns `IDEMPOTENCY_CONFLICT`.
- Stale expected revision returns `STALE_REVISION` with no event/outbox write.
- Accepted revisions remain byte-identical.

### Authority

- Missing, expired, revoked, wrong-scope, and excessive-risk grants deny.
- Required approvals bind exact target revision and expire.
- Nested policy can tighten but cannot silently loosen.

### Transaction/outbox

- Injected failure at each write step leaves no partial commit.
- Leases expire and jobs recover.
- Delivery is at least once; consumers deduplicate.
- Poison messages reach dead-letter after policy threshold.

### Provenance/epistemics

- Inferred/generated claims cannot masquerade as observed.
- Missing source revision blocks accepted derivation.
- Superseded source marks dependent output stale.
- Contradiction remains visible.

### Execution/review/acceptance

- Process success cannot create acceptance.
- Trace gap blocks completion.
- Evidence not linked to a requirement cannot satisfy coverage.
- Reviewer approval alone cannot accept a candidate.
- Verification runs against exact immutable candidate revision.

## Test naming

Name tests as behavior:

`rejects AcceptMission when required approval targets an earlier revision`

Avoid names that merely repeat method names.

## Evidence bundle

Every task handoff contains:

- changed files;
- commands executed;
- test results;
- migration result if relevant;
- sample command/event or packet;
- known gaps;
- invariant IDs demonstrated.

Every milestone exit bundle additionally contains:

- clean install/build/verify output;
- migration from previous milestone fixture;
- end-to-end scenario output;
- schema/API diff;
- unresolved findings and open questions;
- rollback/recovery demonstration;
- exact repository revision.

## CI stages

```text
1. lockfile + generated-file check
2. formatting + lint
3. typecheck
4. architecture dependency tests
5. unit tests
6. SQLite migration/integration tests
7. adapter contract tests
8. API contract tests
9. end-to-end vertical slice
10. security/dependency scan
```

Run cheap deterministic checks first. CI uploads test, migration, schema, and vertical-slice artifacts.

## Coverage stance

Line coverage is diagnostic, not acceptance. Require high branch coverage for kernel state transitions and authority/evaluator logic, but prioritize mutation-style fault scenarios and invariant coverage over a global percentage target.

## Definition of done

A task is done only when:

- behavior exists through a public interface;
- failure paths are typed;
- tests demonstrate the named invariants;
- data migration and rollback behavior are known;
- docs/contracts are current;
- generated artifacts are reproducible;
- reviewer findings are resolved;
- handoff packet is complete.

A milestone is done only after its exit-gate scenario passes from a clean environment.
