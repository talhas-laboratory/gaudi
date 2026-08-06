---
id: IMP-API-EVENTS
title: API, Command, and Event Contracts
status: accepted
type: implementation-contract
updated: 2026-08-05
---

# API, command, and event contracts

## API style

Use explicit versioned HTTP routes backed by command/query handlers. Routes validate complete request and response schemas. Route code contains no domain decisions.

Command endpoints return `202` only when work is durably queued and `200/201` when the domain transition committed synchronously. Every response includes correlation ID and target revision.

## Initial route families

### M1

```text
POST /v1/tenants
POST /v1/workspaces
GET  /v1/workspaces/:workspaceId
POST /v1/workspaces/:workspaceId/grants
POST /v1/workspaces/:workspaceId/approvals
GET  /v1/commands/:commandId
GET  /v1/events?workspaceId=&after=
```

### M2

```text
POST /v1/workspaces/:workspaceId/sources
POST /v1/sources/:sourceId/revisions
POST /v1/workspaces/:workspaceId/genesis
GET  /v1/workspaces/:workspaceId/model
GET  /v1/repositories/:repositoryId/revisions/:commitSha/elements
```

### M3

```text
POST /v1/workspaces/:workspaceId/tasks
POST /v1/tasks/:taskId/positions
POST /v1/tasks/:taskId/compile-context
POST /v1/tasks/:taskId/mission-proposals
GET  /v1/tasks/:taskId/context-plans/:revision
GET  /v1/tasks/:taskId/mission-proposals/:revision
```

### M4

```text
POST /v1/mission-proposals/:id/requirements
POST /v1/mission-proposals/:id/test-plans
POST /v1/mission-proposals/:id/gates
POST /v1/mission-proposals/:id/accept
GET  /v1/missions/:id/revisions/:revision
```

### M5–M8

```text
POST /v1/missions/:id/runs
POST /v1/runs/:id/interrupt
GET  /v1/runs/:id/trace
POST /v1/runs/:id/completion-candidates
POST /v1/candidates/:id/revisions
POST /v1/candidate-revisions/:id/reviews
POST /v1/review-findings/:id/responses
POST /v1/candidate-revisions/:id/verifications
POST /v1/candidate-revisions/:id/evaluate-gates
POST /v1/candidate-revisions/:id/acceptance-decisions
```

## Command naming

Implement commands, not generic patch endpoints. Required command families:

```text
CreateTenant
CreateWorkspace
GrantDelegation
RevokeDelegation
RecordApproval
RegisterSource
RecordSourceRevision
GenerateWorkspaceModel
AcceptWorkspaceModelRevision
CreateTask
RecordTaskPosition
CompileContextPlan
ProposeMission
DeriveRequirements
DeriveTestPlan
ConfigureGates
AcceptMission
StartRun
RecordTraceEntry
InterruptRun
SubmitCompletionCandidate
CreateCandidateRevision
OpenReviewRound
RecordReviewFinding
RespondToFinding
RecordReviewDecision
StartVerification
RecordVerificationResult
EvaluateGate
DecideAcceptance
```

## Committed result and audit linkage

Every synchronously committed command result retains the authorization policy input as an additive
nullable `policySnapshotId` reference. A non-null value identifies an immutable snapshot that can be
loaded during audit reconstruction; `null` means authorization did not bind a snapshot. Receipts
written before this field existed remain readable but audit reconstruction reports the missing
evidence instead of selecting a current policy or re-running authorization.

## Event naming

Each accepted command emits at least one past-tense event. Examples:

```text
WorkspaceCreated
DelegationGranted
DelegationRevoked
SourceRevisionRecorded
WorkspaceModelRevisionGenerated
WorkspaceModelRevisionAccepted
TaskCreated
TaskPositionRecorded
ContextPlanCompiled
MissionProposed
RequirementSetDerived
TestPlanDerived
MissionAccepted
RunStarted
TraceEntryRecorded
RunInterrupted
CompletionCandidateSubmitted
CandidateRevisionCreated
ReviewRoundOpened
ReviewFindingRecorded
FindingRespondedTo
VerificationCompleted
GateEvaluated
CandidateAccepted
CandidateRejected
ArtifactMarkedStale
```

Events are integration facts, not commands for consumers. Consumers decide their own response through explicit policy.

## Query rules

- Queries never mutate or emit domain events.
- Default list ordering is deterministic.
- Pagination uses opaque cursors.
- Every query enforces tenant/workspace authorization.
- Read models show `current`, `stale`, `disputed`, and `superseded` explicitly.
- Queries that combine revisions state exactly which revision of each input was used.

## Webhook ingress

GitHub or other webhooks:

1. validate signature and delivery ID;
2. persist a receipt/deduplication record;
3. normalize external payload into an internal integration event;
4. store raw payload as restricted artifact if needed;
5. enqueue processing through outbox/inbox mechanism;
6. acknowledge without running model work inline.

## API evolution

- Backward-incompatible wire changes require a new schema/API version.
- Adding optional fields is allowed only when absence has an unambiguous meaning.
- Unknown enum values are rejected at commands and tolerated only in raw external payload storage.
- Generated OpenAPI and JSON schemas are compared in CI.
- Contract tests exercise both valid and invalid payloads.

## Streaming and progress

Use persisted events plus polling initially. Add server-sent events only after canonical event ordering and authorization are stable. Do not make WebSocket state a source of truth.
