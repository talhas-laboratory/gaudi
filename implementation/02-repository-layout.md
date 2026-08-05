---
id: IMP-REPO-LAYOUT
title: Repository Layout
status: accepted
type: technical-direction
updated: 2026-08-05
---

# Repository layout

The lighter model must create this structure incrementally. Empty placeholder modules are discouraged; create a package when its first task provides working behavior and tests.

```text
gaudi/
  apps/
    api/
    worker/
    cli/
    cursor-extension/
  packages/
    contracts/
    kernel/
    workspace/
    context-engine/
    mission/
    requirements/
    execution/
    evidence/
    review/
    verification/
    adapters/
      persistence-sqlite/
      persistence-postgres/
      git/
      github/
      intelligence-stub/
      execution-local/
      verification-local/
  migrations/
    sqlite/
    postgres/
  fixtures/
    vertical-slice/
    adversarial/
  tests/
    architecture/
    contract/
    e2e/
  docs/
    adr/
    api/
    operations/
  context/
  implementation/
  scripts/
  package.json
  pnpm-workspace.yaml
  tsconfig.base.json
```

## Package internal shape

Every domain package follows:

```text
src/
  domain/
    records.ts
    states.ts
    errors.ts
    invariants.ts
  application/
    commands/
    queries/
    services/
    ports.ts
  index.ts
test/
  unit/
  integration/
```

Only public symbols are exported from `src/index.ts`. Deep imports between packages are prohibited by lint/architecture tests.

## Contract ownership

`packages/contracts` owns wire and persistent semantic schemas that cross module/process boundaries:

- IDs and metadata envelopes;
- commands and results;
- domain events;
- context/role/mission packets;
- requirement/test/gate schemas;
- execution trace and evidence schemas;
- review and verification schemas;
- error envelope;
- adapter capability manifests.

Internal domain behavior stays in its owning package. Do not turn `contracts` into a miscellaneous utilities package.

## Migration ownership

Every migration file has:

- monotonic number and descriptive name;
- dialect directory;
- up and down behavior when safely reversible;
- post-migration invariant checks;
- corresponding migration test;
- owner milestone/task ID in a comment.

Do not edit an applied migration. Add a new corrective migration.

## Test locations

- Unit tests live with packages.
- Adapter integration tests live with adapters and use real local dependencies where possible.
- Contract tests live under `tests/contract` and run every adapter against the same capability suite.
- Architecture tests check dependency direction, exports, and forbidden imports.
- End-to-end tests live under `tests/e2e` and operate through public command/API surfaces.

## Generated files

Generated OpenAPI, JSON Schemas, and typed client files are checked in only if CI regenerates and verifies no diff. Generated content must state its source command and must not be manually edited.

## Naming

- Domain records: singular PascalCase (`MissionRevision`).
- Commands: imperative PascalCase (`AcceptMission`).
- Events: past-tense PascalCase (`MissionAccepted`).
- Tables: plural snake_case (`mission_revisions`).
- IDs: opaque prefixed strings (`mis_...`, `run_...`) validated by schema.
- Task comments: `TASK-Mn-nnn`, only where traceability adds value.

## Root commands

By M1, the following commands must exist and remain stable:

```text
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm test:unit
pnpm test:integration
pnpm test:e2e
pnpm db:migrate
pnpm db:verify
pnpm api:generate
pnpm verify
```

`pnpm verify` is the local/CI aggregate gate and must fail on any required subcheck.
