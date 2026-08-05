---
id: ARC-RUNTIME
title: Runtime and Linked Graphs
status: accepted
type: architecture
updated: 2026-08-05
tags: [runtime, graphs, orchestration, handoff, invalidation]
depends_on: [ARC-OVERVIEW, ARC-STATION, ARC-CONTEXT]
---

# Runtime and linked graphs

## The four linked structures

### World graph

Represents what the system believes exists: entities, relationships, dimensions, states, claims, goals, constraints, events, decisions, artifacts, ownership, and conflict.

It answers: **What exists, according to whom, at which revision and scope, with what support?**

### Station graph

Represents the reusable or instantiated architecture of distributed transformation: stations, compatible handoffs, dependencies, authority, branching, joins, loops, feedback, and escalation.

It answers: **Which bounded function transforms which representation, and where may its result go?**

### Derivation graph

Represents how a particular claim or artifact was produced: evidence, interpretations, assumptions, intermediate representations, operator executions, evaluator results, approvals, and outputs.

It answers: **Why is this output justified, and what would invalidate it?**

### Control graph

Represents execution mechanics: activation, scheduling, retries, timeouts, leases, approvals, failure handling, human intervention, cancellation, and termination.

It answers: **What should run next, and under which operational conditions?**

These structures reference each other but must not be collapsed. A station acts on world objects, creates a derivation, and is scheduled through the control graph.

## General station execution

1. Accept or create a mission/task with explicit identity and source revision.
2. Select a station type and configuration.
3. Instantiate and snapshot its constitution and governance policy.
4. Bind an authorized actor.
5. Determine the target representation and readiness requirements.
6. Diagnose missing dimensions.
7. Compile initial context.
8. Retrieve direct evidence and transformation substrate iteratively.
9. Create substrate hypotheses and intermediate representations.
10. Execute typed operator implementations.
11. Produce candidate output and explicit derivation.
12. Evaluate determination, evidence, invariants, authority, and output quality.
13. Accept, revise, block, or escalate.
14. Create a typed handoff package.
15. Atomically persist accepted state, derivation, events, and outbox messages.
16. Mark dependent artifacts current, stale, or requiring re-evaluation.

## Handoff envelope

A handoff is a versioned object containing:

- source and receiving station identities;
- input and output representation types and revisions;
- produced artifact or claim references;
- preserved intentions and invariants;
- assumptions introduced;
- unresolved questions and conflicts;
- determination level;
- source and derivation references;
- permitted downstream modifications;
- prohibited changes;
- required evaluators and approvals;
- staleness dependencies;
- acceptance or rejection status.

The receiving station validates the envelope against its input contract. It cannot silently reinterpret an incompatible payload.

## Events and invalidation

Material state changes emit versioned events. Examples:

- `source_revision_observed`
- `claim_validated`
- `claim_disputed`
- `decision_superseded`
- `station_blocked`
- `handoff_accepted`
- `invariant_changed`
- `artifact_marked_stale`
- `evaluation_failed`

When an upstream source, decision, assumption, or invariant changes, the system traverses explicit dependency edges and marks downstream outputs for re-evaluation. Staleness should be visible and fail closed where governed acceptance depends on the invalidated item.

## Concurrency and reproducibility

- Commands carry idempotency keys.
- Writes include expected revision or version.
- Station runs snapshot their constitution, policy, model/tool identities, and source revisions.
- Accepted revisions are immutable; corrections create new revisions.
- Concurrent conflicting submissions fail visibly.
- Commits of state, derivation records, and outbox messages are atomic.
- Replaying a run should reconstruct its explicit inputs and decisions even if model sampling is not deterministic.

## Scheduling stance

Scheduling should begin with explicit state transitions and events rather than autonomous open-ended planning. Model-based routing may propose the next station; deterministic policy validates that the transition is legal, authorized, and supported.

Parallelism is allowed only when branches have explicit inputs, ownership, and join criteria. A join station must evaluate cross-branch consistency rather than merely wait for completion.
