# Review Position Packet

## Immutable target

- Candidate revision:
- Mission revision:
- Source/repository revision:
- Packet hash:

## Reviewer position

- Reviewer identity/role:
- Jurisdiction:
- Independence requirement:
- Decision requested:

## Grand-scheme context

- Original request:
- Intended outcome:
- Critical invariants:
- Non-goals:
- Why this task exists in the system:

## Candidate context

- Patch/change inventory:
- Predicted vs actual impact:
- Requirements/tests/evidence:
- Assumptions and unknowns:
- Prior findings/responses:

## Required finding shape

For every finding provide:

- finding ID;
- severity;
- jurisdiction;
- semantic anchor;
- code/evidence anchor;
- violated invariant or expected outcome;
- requested correction;
- evidence.

Return `OUTSIDE_JURISDICTION` rather than judging unsupported dimensions.

## Decision

- `APPROVE_JURISDICTION`
- `CHANGES_REQUIRED`
- `ESCALATE`
- `OUTSIDE_JURISDICTION`

Review decision binds this exact Candidate Revision only and is not final acceptance.
