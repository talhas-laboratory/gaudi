# Implementation handoff

## Identity

- Task ID: `TASK-M2-001`
- Candidate revision/commit: `fd582d6`
- Base revision: `47d42d2` (M1-012 verification handoff)
- Result: `COMPLETED`

## Outcome

- Behavior implemented: a provider-neutral `ArtifactStore` contract in `@gaudi/workspace` and a file-backed `LocalArtifactStore` adapter in `@gaudi/artifact-local`. Bytes are copied, SHA-256 hashed, stored under explicit tenant/workspace/hash namespaces, published with durable temporary files and atomic renames, and accompanied by immutable metadata sidecars. Reads require exact scope and an injected authorization decision, then re-verify hash and byte length.
- Behavior deliberately not implemented: a relational artifact catalog/migration, source registry, Git/repository ingestion, encryption or key management, remote object storage, retention/garbage collection, semantic payload interpretation, cross-tenant sharing, or any M2–M8 behavior.

## Changes

| File | Change | Contract/invariant |
|---|---|---|
| `packages/workspace/src/artifact-store.ts` | Defines scoped artifact metadata, write/read ports, authorization decision, deterministic scoped reference, and typed stable errors | Provider-neutral artifact/hash/authorization contract; no filesystem dependency in the domain package |
| `packages/workspace/src/index.ts`, `packages/workspace/package.json`, `packages/workspace/tsconfig.json` | Exposes the new workspace package through a public package boundary | Domain symbols are imported through the package root |
| `packages/adapters/artifact-local/src/local-artifact-store.ts` | Implements SHA-256 content addressing, namespace-safe paths, immutable JSON sidecars, atomic temp-file publication, in-process duplicate-write locking, and read authorization/integrity verification | Explicit scope, no ambient authorization, no partial final object, metadata immutability, and fail-closed reads |
| `packages/adapters/artifact-local/src/index.ts`, package manifest/tsconfig | Exposes the local adapter and its operational write-phase seam | Adapter is replaceable without changing the workspace port |
| `tests/artifact-store.test.ts` | Adds five real temporary-filesystem tests for round-trip/dedupe, hash mismatch, authorization/tenant namespaces, failed publication cleanup, metadata immutability, and corruption detection | Executable evidence for M2-001 invariants |
| `package.json`, `pnpm-lock.yaml`, `tsconfig.json` | Registers the two workspace packages and build references | Clean install/build resolves package boundaries deterministically |
| `implementation/taskboard.yaml`, task packet/handoff, traceability matrix | Marks M2-001 complete and indexes artifact-boundary evidence | Ordered implementation and invariant evidence remain queryable |

## Data/API/event impact

- Migrations: none. M2's future `artifacts` relational metadata table is intentionally not introduced by this task.
- Schema changes: no wire schema or HTTP route; new public TypeScript contract is additive.
- Commands/events: none; the store is a provider-neutral port for later source/run commands.
- Compatibility consequence: none for M1. Artifact IDs are deterministic within explicit tenant/workspace scope and identical bytes in different namespaces receive different references.

## Verification

| Command | Result | Evidence/artifact |
|---|---|---|
| `pnpm typecheck` | passed | New domain and adapter project references compile under strict TypeScript settings |
| `pnpm exec vitest run --config vitest.config.mjs tests/artifact-store.test.ts` | passed (5 tests) | Real temporary filesystem, authorization fixture, duplicate writes, injected publication failure, and corruption checks |
| `pnpm verify` | passed | Full format, lint, typecheck, architecture, fixture, generated, docs, taskboard, 5 contract tests, and 19 Vitest files / 87 tests |

## Invariant evidence

- Content address and metadata -> the first test checks exact SHA-256, byte length, media/schema metadata, scoped deterministic ID, byte-for-byte round trip, and same-reference dedupe.
- Hash verification -> the second test rejects a caller-supplied wrong digest before creating any namespace entry; the fifth test detects post-publication payload corruption as a typed integrity conflict.
- Authorization and scope -> the third test denies an unauthorized actor, returns no metadata for a foreign namespace, and proves identical bytes in two tenants have distinct locators/references.
- Atomic visibility -> the fourth test injects failure after the payload temporary file is durable but before rename, observes no final payload/metadata, and successfully retries from the cleaned namespace.
- Immutable references -> the fifth test rejects a metadata/schema-version change for the same content and exposes no update/delete operation.
- Open questions remain open -> `OQ-006`, `OQ-007`, `OQ-012`, `OQ-013`, and `OQ-016` are not selected; authorization is injected rather than used to infer privacy projection policy.

## Decisions and assumptions

- New architectural decision: none. Existing artifact, provenance, scope, and typed-relational-storage contracts are implemented without changing their status.
- Assumptions: a metadata sidecar is the local adapter's visibility marker; orphaned bytes after an abrupt process crash are unreachable until a later successful metadata publication and are not returned by `get`. An in-process namespace lock covers duplicate writers in one process; a future remote/database adapter will define distributed coordination separately.
- Open questions encountered: privacy projection and artifact retention/encryption remain outside this task and unresolved.

## Known limitations and risks

- Local storage has no relational metadata index, retention policy executor, encryption, or multi-process lock; those belong to later adapter/storage work.
- `get` verifies the payload is a regular file but hashes bytes on `read` (and duplicate `put`); callers needing eager integrity checks should call `read`.
- Temporary namespace directories can remain empty after an injected failure; no final payload or metadata is visible, and later writes safely reuse the namespace.

## Review guidance

- Highest-risk code path: publication ordering and cleanup when the payload or metadata rename fails, followed by artifact-ID scope derivation and foreign-scope lookup behavior.
- Suggested reviewer jurisdiction: filesystem atomicity, path traversal/scope isolation, authorization boundary, hash integrity, and immutable metadata semantics.
- Exact scenarios to challenge: same bytes with changed schema/creator/time, wrong expected hash, unauthorized same-scope read, foreign-scope ID lookup, failure after each staged file, corrupted payload, and maximal-length canonical tenant/workspace IDs.

## Interruption details

Not applicable; task completed.
