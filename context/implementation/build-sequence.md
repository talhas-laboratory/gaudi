---
id: IMP-SEQUENCE
title: Build Sequence
status: accepted
type: implementation-plan
updated: 2026-08-05
tags: [implementation, milestones, kernel, cursor]
depends_on: [ARC-OVERVIEW, PRD-CURSOR-MVP]
---

# Build sequence

The complete executable roadmap now lives in [`../../implementation/README.md`](../../implementation/README.md). This document remains the context-level summary.

Use the established M0–M8 boundaries:

- M0: repository/specification/toolchain foundation;
- M1: durable governance kernel;
- M2: workspace genesis and evidence-backed software model;
- M3: task understanding, context, and non-executable Mission Proposal;
- M4: requirements, tests, gates, and accepted Mission;
- M5: controlled isolated execution;
- M6: evidence-backed Completion Candidate;
- M7: review and revision;
- M8: independent verification, server-owned acceptance, operations, Cursor, and GitHub surfaces.

After M1, implement M2–M6 first as the thin reference vertical slice described in [`../../implementation/reference/vertical-slice.md`](../../implementation/reference/vertical-slice.md), then broaden each milestone.

## Detailed milestone specifications

The detailed records, commands, events, APIs, tasks, tests, non-goals, exit gates, and handoffs are defined in the milestone playbooks linked from the implementation manual. The machine-readable order is [`../../implementation/taskboard.yaml`](../../implementation/taskboard.yaml).

## Deferred until evidence

- general-purpose station SDK;
- visual station graph builder;
- graph database migration;
- model marketplace;
- federation;
- domain libraries outside software;
- self-modifying station constitutions;
- deep persistent user-semantic model.

## Implementation decision rule

Prefer the smallest component that produces durable semantic evidence for the vertical slice. A module is justified when it owns a distinct invariant, persistence boundary, or testable responsibility—not because it appears in the long-term conceptual diagram.
