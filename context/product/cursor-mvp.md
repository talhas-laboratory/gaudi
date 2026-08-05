---
id: PRD-CURSOR-MVP
title: Cursor-First MVP
status: accepted
type: product-scope
updated: 2026-08-05
tags: [cursor, mvp, software, feature-request, tests]
depends_on: [CTX-PURPOSE, CTX-BOUNDARIES, ARC-OVERVIEW]
---

# Cursor-first MVP

## Product promise

Give a coding agent access to the reasoning behind the company's software and verify that implementation preserves the intended change.

The initial user remains in Cursor. GAUDI supplies a governed local world and persists lineage outside the editor session.

## Vertical slice

`feature request -> intent clarification -> codebase impact architecture -> implementation context -> acceptance-test derivation -> code change -> change validation`

### Station 1: Request interpretation

Transforms a raw request into a problem hypothesis and information-needs model.

Must distinguish the requested solution from the underlying need, identify ambiguity, preserve the original wording, and avoid silently deciding product scope.

### Station 2: Feature-intent definition

Produces intended outcomes, affected users/actors, behavioral boundaries, preserved invariants, non-goals, success conditions, assumptions, and unresolved questions.

### Station 3: Codebase-impact architecture

Maps intent into affected domain objects, components, interfaces, data flows, dependencies, ownership, risks, migrations, and relevant tests. It produces a change-impact model, not code.

### Station 4: Implementation-context compilation

Creates the bounded packet required by the coding agent: task contract, intent, relevant repository elements, architectural constraints, risks, expected changes, prohibited changes, unknowns, and evidence links.

### Station 5: Acceptance-test derivation

Derives behavioral acceptance cases, invariant checks, failure scenarios, regression cases, and trace links from intent, policy, incidents, architecture, and codebase state.

### Station 6: Code execution

The native coding agent edits the repository using the compiled context. GAUDI records the implementation artifact and claimed requirement coverage.

### Station 7: Change validation

Server- or repository-side evaluation checks test results, diff-to-impact consistency, invariant preservation, unresolved assumptions, evidence coverage, and traceability back to intent.

## Readiness gate

Before code execution, the workflow must at minimum know or explicitly mark unknown:

- requested change and source;
- intended outcome;
- affected actor or system behavior;
- scope and non-goals;
- critical invariants;
- relevant repository revision;
- candidate affected elements with evidence;
- unresolved product or architectural decisions;
- testable acceptance conditions;
- authority to proceed.

The gate may return:

- `READY` — implementation may proceed;
- `DISCOVERY_READY` — investigation is authorized but implementation is premature;
- `BLOCKED` — a named decision, evidence gap, permission, or contradiction prevents progress.

## Embedded Cursor experience

The plugin should support:

- detecting or selecting the active task/station;
- showing current intent, invariants, assumptions, and readiness;
- requesting compiled implementation context;
- revealing evidence and lineage on demand;
- allowing corrections to interpretations;
- escalating unresolved questions;
- handing the approved packet to the native coding agent;
- reporting diff/test results back to the control plane.

It should not implement the semantic engine inside the extension.

## GitHub boundary

GitHub provides repository identity, revisions, pull requests, diffs, review state, checks, and durable collaboration. GAUDI uses these as evidence and action surfaces. Final acceptance should be enforced through repository checks or server-side validation rather than trusting editor guidance alone.

## MVP source set

Start with:

- one GitHub repository;
- repository code and tests;
- user-provided feature request;
- repository-native documentation and decisions;
- optional one issue/ticket source after the core flow works.

Do not require Slack, Figma, Jira, Docs, and analytics simultaneously.

## MVP success criteria

- The system can explain why each selected file or symbol is relevant.
- Intent, assumptions, and unknowns survive into the implementation packet.
- Tests trace to intent, invariants, risks, or incidents rather than only to generated code.
- Unsupported conclusions are visibly marked.
- A changed upstream intent or repository revision can make downstream context stale.
- The workflow blocks on a material unresolved conflict instead of fabricating certainty.
- The final change can be navigated backward to request evidence through stored derivation links.
