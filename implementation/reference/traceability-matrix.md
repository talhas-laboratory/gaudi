---
id: IMP-TRACEABILITY
title: Architecture and Invariant Traceability Matrix
status: canonical
type: traceability
updated: 2026-08-06
---

# Architecture and invariant traceability matrix

This matrix prevents the implementation plan from drifting away from the canonical context.

| Context rule | Implementation owner | Primary tasks | Exit evidence |
|---|---|---|---|
| PUR-001 preserve intent/provenance/uncertainty/authority | M3–M8 | M3-008, M4-002, M6-006, M8-006 | End-to-end derivation and decision bundle |
| PRP-001 representations change | Contracts/M3/M4/M6 | M3-001, M3-014, M4-009, M6-008 | Distinct immutable representation revisions |
| PRP-003 derivation is product data | M3/M6 | M3-008, M6-005 | Queryable derivation graph |
| PRP-004 transformation may create information | M3/M4 | M3-007, M4-002 | Substrate mapping and determination evidence |
| PRP-005 ground before retrieval | M3 | M3-002 through M3-006 | Grounded station precedes Context Plan |
| PRP-007 bounded not closed perception | M3 | M3-002, M3-004, M3-012 | Conditional activation and escalation tests |
| PRP-008 actor/station separation | M3/M5 | M3-002, M3-003, M5-001 | Replaceable stub/real adapter contract |
| PRP-009 epistemic separation | M2–M6 | M2-003, M3-008, M6-001 | Epistemic envelope retained end to end |
| PRP-010 no unsupported exactness | M3/M4 | M3-015, M4-003 | Underdetermined result blocks or stays parameterized |
| PRP-011 generated summaries not authority | M1/M2/M3 | M1-005, M2-004, M3-011 | Validation/approval required for promotion |
| PRP-012 contradiction is information | M2/M3 | M2-003, M3-006 | Conflict survives query and context trimming |
| PRP-013 stable kernel/configurable stations | M1/M3 | M1-009, M3-002 | Kernel evaluator and registry versions |
| PRP-014 thin integrations | M8 | M8-008, M8-009 | GitHub/Cursor hold no canonical acceptance state |
| PRP-015 local world not global dump | M3 | M3-005, M3-006 | Inclusion/exclusion/budget report |
| PRP-016 ontology grows through work | M2/M3 | M2-004, M3-008 | Candidate claim promotion flow |
| PRP-017 server-side acceptance | M8 | M8-005, M8-006 | Client cannot set accepted status |
| PRP-018 narrow proof first | Vertical slice | M2-001 through M6-009 subset | Permanent notification E2E fixture |
| PRP-019 operator family/implementation separation | M3/M5/M8 | M3-007, M3-009, M5-001, M8-001 | Capability/versioned implementation contract |
| PRP-020 evaluate derivation | M4/M6/M8 | M4-003, M6-002, M8-005 | Gate reasons and evidence refs |
| PRP-021 fail visibly | All | Adversarial suites | Stable blocked/conflicted/unresolved outcomes |
| BND-001 independent meta-layer | Apps/adapters | M8-008, M8-009 | Native tools remain primary surfaces |
| BND-005 no complete-objective-ontology claim | M2 | M2-008 | Completeness/gap report |
| BND-007 permission-bounded sources | M1/M2/M3 | M1-005, M2-002, M3-005 | Cross-scope/permission tests |
| BND-008 no hidden reasoning as derivation | M3/M5 | M3-008, M5-006 | Explicit trace/derivation schema only |
| BND-010 model cannot self-validate mapping | M3/M4 | M3-007, M4-003 | Separate evaluator/approval |
| DEC-005 four linked graphs | M2/M3/M5 | M2-003, M3-002, M3-008, M5-005 | Separate world/station/derivation/control records |
| DEC-006 relational canonical storage | M1 onward | M1-001, M1-002 | FK/revision/transaction tests |
| IMP-CROSS-CONTRACTS artifact boundary | M2 | M2-001 | Scoped content-addressed bytes, hash verification, atomic publication, authorization-gated reads, and immutable metadata tests |
| ARC-GOVERNANCE source authority/permissions and source staleness | M2 | M2-002 | Scoped source/artifact/revision tables, exact hash/reference checks, current-to-stale history, atomic recorded/stale events and outbox tests |
| BND-006 scoped claims preserve disagreement and temporal applicability | M2 | M2-003, M2-004 | Typed entities/claims, exact provenance hashes, explicit temporal/applicability fields, immutable contradiction/dispute/supersession relations, authorized successor revisions, and tenant-scoped command tests |
| IMP-API-EVENTS governed claim command boundary | M2 | M2-004 | Injected authorization, expected-revision checks, idempotent receipts, atomic claim/event/outbox publication, and visible successor relations |
| DEC-017 tenant-scoped identity constraints | M1 | M1-002 | Composite-FK and scoped-repository tests |
| DEC-018 bounded role/delegation evaluator | M1 | M1-005 | Default-deny, scope, expiry, and risk-ceiling tests |
| DEC-019 bounded policy registry/snapshots | M1 | M1-007 | Deterministic precedence, tightening-only admission, exact authorized override, and immutable snapshot tests |
| DEC-020 versioned composable kernel evaluators | M1/M4/M8 | M1-009, M4-007, M8-005 | Schema-valid results, deterministic composition, exact seed predicates, and visible conflicts |
| DEC-021 persisted authorization policy reference | M1 | M1-011 | Exact snapshot loading, explicit missing/unbound findings, and no re-authorization during audit reconstruction |
| ADR-0005 transactional events/outbox | M1 | M1-008, M1-012 | Atomic SQLite event/outbox/receipt rollback, lease recovery, deterministic retry, dedupe, and dead-letter tests |
| ADR-0009 versioned composable evaluators | M1 | M1-009 | Result schema, conservative composition, provenance aggregation, and evaluator independence boundary |
| DEC-009 Cursor-first slice | M0/M8 | M0-006, M8-009, M8-011 | End-to-end editor workflow |
| DEC-011 repository/server acceptance | M8 | M8-006, M8-008 | Gate-owned GitHub status |
| DEC-013 defer deep user model | M3 | M3-001, M3-011 | Only explicit corrections/preferences used |
| DEC-014 defer federation | Architecture tests | all | No cross-control-plane protocol introduced |

## Maintenance

When adding a binding context rule or accepted architectural decision, add a row before implementing it. When a milestone task changes, update the row and verify at least one executable or operational evidence target remains.
