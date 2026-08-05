# Task packet: `TASK-Mx-nnn`

## Identity

- Milestone:
- Objective:
- Repository revision:
- Assigned role:
- Status expected: `COMPLETED` or `INTERRUPTED`

## Prerequisites

- Required task IDs:
- Required migrations/schemas:
- Required fixtures:
- Required commands that must already pass:

## Canonical grounding

- Context IDs:
- Decision IDs:
- Invariant IDs:
- Open questions that must remain open:

## Scope

### Allowed paths

-

### Forbidden paths

-

### Non-goals

-

## Contracts involved

- Records/state:
- Commands/events:
- API/schema:
- Adapter capabilities:
- Authority/policy:
- Provenance/evidence:

## Prescribed steps

1. Inspect prerequisite code/tests and report mismatch.
2. Restate behavior/data/files/tests/stop conditions.
3. Add or update schemas.
4. Add migration if required and test clean/upgrade path.
5. Implement pure domain behavior.
6. Implement application handler/port.
7. Implement adapter/transport only if in scope.
8. Add negative and invariant tests.
9. Run narrow then aggregate checks.
10. Self-review diff and produce handoff.

## Required tests

-

## Definition of done

- [ ] Public behavior exists.
- [ ] Failure behavior is typed.
- [ ] Required tests pass.
- [ ] Invariant evidence is recorded.
- [ ] Documentation/generated contracts are current.
- [ ] Only allowed paths changed.
- [ ] Handoff packet completed.

## Stop conditions

-
