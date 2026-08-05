---
id: EX-FEATURE-001
title: Feature Request Reference Walkthrough
status: canonical
type: example
updated: 2026-08-05
tags: [example, feature-request, intent, impact, tests, lineage]
depends_on: [PRD-CURSOR-MVP, ARC-CONTEXT]
---

# Feature request reference walkthrough

This example is the canonical behavioral fixture for reasoning about the MVP.

## Input

> Add more control over notification preferences.

The request is preserved verbatim as source evidence. It is not yet an implementation instruction.

## 1. Request interpretation station

The station is grounded to produce a problem hypothesis, not code.

It retrieves or is given:

- customer evidence describing notification overload;
- an existing request for “three toggles”;
- product analytics showing opt-outs;
- source reliability and revision metadata.

Candidate interpretation:

> Users cannot distinguish urgent notifications from informational ones and therefore disable more communication than intended.

Epistemic treatment:

- customer statements are `reported`;
- the synthesized problem is `inferred`;
- “three toggles” remains a proposed solution, not the problem definition;
- lack of evidence about per-user versus per-workspace scope is an open question.

The station can become `DISCOVERY_READY` but should not become implementation-ready until scope is clarified or explicitly bounded.

## 2. Feature-intent station

Sources include:

- the accepted problem hypothesis;
- a policy stating security alerts cannot be disabled;
- a product principle favoring user control;
- a prior decision that preferences are workspace-scoped.

Substrate transformations:

```text
user-control principle
  -> generated candidate evaluation criterion
  -> accepted intent invariant after product review

security-alert policy
  -> permission/behavioral constraint
  -> protected notification class

workspace-scope decision
  -> architectural constraint
  -> per-user storage is out of scope unless decision is superseded
```

Output representation:

- Outcome: users can configure optional notification categories without losing mandatory security communication.
- Invariants: security alerts remain enabled; existing preferences migrate without silent loss.
- Scope: workspace-level preferences.
- Non-goal: introducing individual user preferences.
- Unknown: exact category taxonomy.
- Acceptance conditions: protected categories cannot be disabled; optional choices persist and affect delivery.

## 3. Codebase-impact station

The station is grounded to perceive domain entities, dependencies, data flow, ownership, failure modes, and conditional migration/security dimensions.

Repository analysis discovers:

- `NotificationPreference` persistence model;
- delivery-policy dispatch function;
- workspace settings API;
- settings UI;
- cache invalidation path;
- migration framework;
- existing security-alert tests;
- a prior cache-staleness incident.

Derived impact model:

- Persistence schema changes from one coarse preference to category settings.
- API contract and settings UI change.
- Delivery policy must enforce protected classes independently of stored values.
- Migration is conditionally activated because existing rows need defaults.
- Cache invalidation is a risk path.
- Existing security tests and new migration/cache regression cases are relevant.

Every affected element cites repository revision and relation evidence. Elements with only similarity evidence are marked candidates rather than asserted impact.

## 4. Implementation-context station

The compiler creates a bounded packet:

- task and target behavior;
- feature intent and invariants;
- repository revision;
- affected symbols and causal paths;
- relevant interfaces and tests;
- required migration behavior;
- cache incident as risk evidence;
- prohibited scope changes;
- unresolved category taxonomy;
- expected acceptance cases;
- source and derivation links.

The packet excludes unrelated notification history, entire policy documents, and irrelevant repository directories.

If category taxonomy materially determines schema or behavior, status remains `BLOCKED`. If the product authority explicitly allows implementation of an extensible provisional taxonomy, that assumption is recorded with scope and approval.

## 5. Acceptance-test derivation station

Cases derive from different upstream roles:

| Test case | Derived from |
|---|---|
| Optional category can be disabled | Feature outcome |
| Security alert cannot be disabled through UI or API | Policy-derived invariant |
| Existing preference migrates to documented defaults | Migration invariant |
| Changed preference invalidates delivery cache | Prior incident and impact path |
| One workspace's preference does not affect another | Workspace scope and tenant invariant |
| Unknown category follows safe fallback | Failure analysis and compatibility policy |

Tests are not accepted merely because they encode the generated implementation. Their lineage must point upstream.

## 6. Code execution

The native coding agent receives the packet and edits the repository. It reports:

- files and symbols changed;
- implementation decisions;
- deviations from predicted impact;
- assumptions introduced;
- tests added or changed;
- commands and results.

Unexpected impact can trigger a return to the impact station.

## 7. Change validation

Validation checks:

- diff touches expected impact paths or explains deviations;
- protected-class enforcement exists outside client-only controls;
- migration and cache failure scenarios are covered;
- tests pass at the pinned revision;
- no unresolved product assumption was silently fixed in code;
- accepted intent and invariants retain trace coverage;
- derived context was not stale at execution time.

The final derivation is navigable in both directions:

`request -> problem -> intent -> constraint -> impact -> implementation -> test evidence`

and:

`test or code element -> implemented behavior -> architectural constraint -> intent -> source evidence`

## Expected blocking behavior

GAUDI should block or escalate when:

- “more control” cannot be bounded into intended behavior;
- authority to decide notification scope is missing;
- policy and requested behavior conflict;
- repository revision changes after context compilation in a material area;
- the exact output is underdetermined but the coding packet asserts one design as required;
- validation relies only on tests generated from the implementation itself.
