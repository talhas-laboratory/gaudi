# Task packet: `TASK-M2-001`

## Identity

- Milestone: M2 — Workspace genesis and evidence model
- Objective: implement the first durable artifact boundary: content-addressed local bytes with immutable, tenant/workspace-scoped metadata and authorization-gated reads.
- Repository revision: `47d42d2` (M1-012 verification handoff)
- Assigned role: artifact-store implementer
- Status: `COMPLETED`

## Prerequisites

- Required task IDs: `TASK-M1-001` through `TASK-M1-012`
- Required contracts: `IMP-CROSS-CONTRACTS` artifact/hash/authorization contracts, `IMP-DATA-MODEL` M2 artifact row, `DEC-006` relational canonical storage, `DEC-017` tenant-scoped identity constraints, and `ARC-GOVERNANCE` epistemic/provenance boundary
- Required commands that must already pass: `pnpm verify` on the M1-012 base

## Canonical grounding

- Context IDs: `ARC-OVERVIEW`, `ARC-GOVERNANCE`, `ARC-RUNTIME`, `CTX-PRINCIPLES`, `IMP-CROSS-CONTRACTS`, `IMP-DATA-MODEL`, `IMP-QUALITY`
- Decision IDs: `DEC-006`, `DEC-007`, `DEC-009`, `DEC-014`, `DEC-017`
- Invariant IDs: artifact bytes are immutable and content-addressed; metadata and references are immutable; hash and byte length are verified; every artifact has explicit tenant/workspace scope; reads require explicit authorization; cross-tenant reads fail closed; atomic writes never expose a partial final object; duplicate content is idempotent only when immutable metadata agrees.
- Open questions that must remain open: `OQ-006`, `OQ-007`, `OQ-012`, `OQ-013`, and `OQ-016`. This task does not choose claim-promotion, staleness, privacy projection, reproducibility, or benchmark semantics.

## Scope

### Allowed paths

- New `packages/workspace/**` artifact domain contract and typed errors
- New `packages/adapters/artifact-local/**` local filesystem adapter
- `tests/artifact-store.test.ts`
- Root/package manifests, TypeScript references, lockfile, and test aliases required to build the new packages
- `implementation/task-packets/TASK-M2-001.md`, `implementation/handoffs/TASK-M2-001.md`, `implementation/taskboard.yaml`, and invariant traceability/evaluation docs if evidence needs indexing

### Forbidden paths

- SQLite schema/migrations or M2 source/world-model/claim behavior beyond the artifact boundary
- Source registry, repository/Git indexing, model assembly, API/CLI routes, embeddings, encryption, remote object storage, or M3–M8 behavior
- Mutable artifact update/delete operations, path traversal, ambient tenant inference, or authorization bypasses
- Resolving `OQ-006`, `OQ-007`, `OQ-012`, `OQ-013`, or `OQ-016`

## Non-goals

- A cloud object-store adapter, encryption/key-management system, retention scheduler, garbage collector, or database-backed artifact catalog
- Semantic interpretation of payloads; bytes remain opaque to this task
- Cross-tenant sharing or global deduplication that would blur ownership

## Contracts involved

- Records/state: immutable artifact metadata with content hash, SHA-256 algorithm, byte length, media/schema metadata, classification, creator, source-run reference, and relative storage locator
- Ports: provider-neutral `ArtifactStore` and `ArtifactReadAuthorizer`
- Adapter behavior: file-backed local storage under explicit tenant/workspace namespaces; temporary files plus atomic rename; metadata sidecar becomes the visibility marker
- Authority: read authorization is required even after exact scope lookup; missing/denied authorization fails closed
- Provenance/evidence: artifact IDs are deterministic from explicit scope and content hash; metadata never changes after first successful publication

## Prescribed steps

1. Define the artifact record, write input, scope, read authorization port, store port, and typed stable errors in `@gaudi/workspace` without importing filesystem or adapter code.
2. Implement `@gaudi/artifact-local` with deterministic scoped paths, SHA-256 verification, immutable metadata sidecars, an in-process namespace lock for duplicate writes, and atomic temporary-file publication.
3. Ensure reads require exact scope and an injected authorization decision; do not reveal foreign-tenant object existence through path probing.
4. Add real filesystem tests for successful read/write, duplicate-content metadata agreement, hash mismatch, authorization denial, cross-tenant isolation, metadata immutability, payload corruption detection, and failure before final rename.
5. Run the focused artifact suite, then aggregate `pnpm verify`; self-review package boundaries, cleanup, path safety, and no partial final objects.
6. Mark only this task done, commit implementation and tests, and complete the handoff with scenario-to-invariant evidence.

## Required tests

- Original bytes round-trip unchanged and returned metadata reports the exact SHA-256 hash and byte length.
- Repeating a scoped write with identical bytes and immutable metadata returns the same artifact reference without changing metadata; a metadata mismatch conflicts.
- A supplied wrong hash is rejected before any visible artifact is published.
- A read without an `ALLOW` decision fails; a foreign tenant/workspace scope cannot read another namespace or learn its metadata.
- A write failure before payload publication leaves no final payload or metadata; temporary files are cleaned or ignored and `get` cannot observe a complete artifact.
- Corrupting stored bytes causes a typed integrity failure; no update/delete API exists for published artifacts.

## Definition of done

- [x] The artifact contract is provider-neutral and exported from a public package boundary.
- [x] The local adapter uses explicit scope, hash verification, atomic publication, and immutable references.
- [x] Required tests and aggregate verification pass.
- [x] Scenario-to-invariant evidence is recorded in the handoff.
- [x] Only allowed paths changed and the task is marked done.
- [x] The task is committed with a clean worktree.

## Stop conditions

- Correctness requires a schema migration, remote storage, encryption decision, or unresolved privacy/reproducibility choice.
- Atomic publication cannot be guaranteed without weakening the visibility contract.
- A production defect crosses into source registry/world-model semantics or an open governance question.
