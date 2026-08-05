---
id: IMP-DATA-MODEL
title: Canonical Data Model
status: accepted
type: implementation-contract
updated: 2026-08-05
---

# Canonical data model

This is the target logical model. Milestones add tables incrementally. Table schemas must preserve these ownership and revision relationships.

## M1 kernel tables

### Identity and scope

- `tenants(id, name, status, created_at)`
- `workspaces(id, tenant_id, name, status, revision, created_at, updated_at)`
- `actors(id, tenant_id, kind, external_ref, status, created_at)`
- `roles(id, tenant_id, name, version, status)`
- `role_assignments(id, tenant_id, workspace_id, actor_id, role_id, valid_from, expires_at, revoked_at)`
- `delegation_grants(id, tenant_id, workspace_id, grantor_actor_id, grantee_actor_id, action_scope, object_scope, risk_limit, expires_at, revoked_at, revision)`

### Governance and commands

- `policy_definitions(id, tenant_id, scope_type, scope_id, policy_type, version, body_json, content_hash, status)`
- `policy_snapshots(id, tenant_id, workspace_id, assembled_at, content_hash)`
- `policy_snapshot_items(snapshot_id, policy_definition_id, precedence)`
- `approvals(id, tenant_id, workspace_id, target_type, target_id, target_revision, approver_actor_id, decision, expires_at, revoked_at, evidence_artifact_id)`
- `command_receipts(id, tenant_id, workspace_id, idempotency_key, command_type, payload_hash, result_json, status, created_at)`
- `domain_events(id, tenant_id, workspace_id, aggregate_type, aggregate_id, aggregate_revision, event_type, schema_version, payload_json, correlation_id, causation_id, occurred_at)`
- `outbox_messages(id, tenant_id, workspace_id, event_id, topic, payload_json, status, attempts, available_at, lease_owner, lease_expires_at, last_error, dedupe_key)`

## M2 workspace/source tables

- `sources(id, tenant_id, workspace_id, kind, external_ref, authority_class, permission_policy_id, status, revision)`
- `source_revisions(id, source_id, revision_number, observed_at, external_version, content_hash, artifact_id, metadata_json, status)`
- `artifacts(id, tenant_id, workspace_id, media_type, schema_id, schema_version, content_hash, byte_length, storage_locator, classification, created_by_actor_id, created_at)`
- `entities(id, tenant_id, workspace_id, entity_type, canonical_key, status, revision)`
- `entity_revisions(id, entity_id, revision_number, display_name, attributes_json, valid_from, valid_to, created_at)`
- `claims(id, tenant_id, workspace_id, subject_entity_id, predicate, object_entity_id, scalar_value_json, epistemic_status, determination, confidence, applicability_scope_json, valid_from, valid_to, status, revision)`
- `claim_provenance(claim_id, source_revision_id, locator, relation, content_hash)`
- `typed_edges(id, tenant_id, workspace_id, from_type, from_id, edge_type, to_type, to_id, valid_from, valid_to, status, revision)`
- `workspace_model_revisions(id, tenant_id, workspace_id, revision_number, content_hash, created_at, accepted_by_actor_id, status)`
- `workspace_model_members(model_revision_id, member_type, member_id, member_revision)`

### Software profile

- `repositories(id, tenant_id, workspace_id, source_id, default_branch, status, revision)`
- `repository_revisions(id, repository_id, commit_sha, tree_hash, indexed_at, indexer_version, status)`
- `code_elements(id, repository_revision_id, kind, path, symbol, language, start_line, end_line, content_hash)`
- `code_relations(id, repository_revision_id, from_element_id, relation_type, to_element_id, evidence_locator, confidence)`

## M3 task/context/mission tables

- `tasks(id, tenant_id, workspace_id, title, source_artifact_id, status, revision)`
- `task_positions(id, task_id, revision_number, phase, state_json, model_revision_id, repository_revision_id, content_hash, status)`
- `station_definitions(id, tenant_id, station_type, version, constitution_json, content_hash, status)`
- `station_instances(id, tenant_id, workspace_id, task_id, station_definition_id, state, target_schema_id, actor_id, revision, created_at)`
- `information_needs(id, station_instance_id, dimension, intended_use, priority, status, resolution_ref)`
- `context_plans(id, station_instance_id, revision_number, phase, budget_json, content_hash, status)`
- `context_items(id, context_plan_id, item_type, ref_type, ref_id, role, priority, epistemic_status, determination, token_estimate, inclusion_reason)`
- `derivations(id, tenant_id, workspace_id, task_id, station_instance_id, operator_name, operator_version, status, determination, created_at)`
- `derivation_nodes(id, derivation_id, node_type, ref_type, ref_id, payload_json, epistemic_status)`
- `derivation_edges(id, derivation_id, from_node_id, relation, to_node_id)`
- `mission_proposals(id, task_id, revision_number, task_position_id, context_plan_id, packet_artifact_id, content_hash, status, created_at)`
- `role_packets(id, mission_proposal_id, role_name, schema_version, artifact_id, content_hash, status)`

## M4 requirement/gate tables

- `mission_revisions(id, mission_proposal_id, revision_number, content_hash, status, accepted_at, accepted_by_actor_id)`
- `requirements(id, mission_revision_id, requirement_key, type, statement, priority, status, revision)`
- `requirement_links(requirement_id, upstream_type, upstream_id, relation)`
- `test_plans(id, mission_revision_id, revision_number, content_hash, status)`
- `test_cases(id, test_plan_id, test_key, kind, preconditions_json, steps_json, expected_json, oracle_type, status)`
- `test_case_links(test_case_id, upstream_type, upstream_id, relation)`
- `gate_definitions(id, tenant_id, gate_type, version, logic_ref, parameter_schema_json, status)`
- `gate_instances(id, mission_revision_id, gate_definition_id, parameters_json, state, revision)`
- `mission_capability_requirements(mission_revision_id, capability_name, minimum_version, constraints_json)`

## M5 execution tables

- `runs(id, mission_revision_id, adapter_id, state, environment_fingerprint, source_revision, worktree_ref, started_at, ended_at, revision)`
- `run_budgets(run_id, budget_type, limit_value, consumed_value, status)`
- `run_permissions(run_id, capability_name, constraints_json)`
- `run_trace_entries(id, run_id, sequence, entry_type, occurred_at, payload_json, artifact_id, content_hash)`
- `run_interruptions(id, run_id, reason_code, details_json, trace_sequence, created_at)`

## M6 evidence/completion tables

- `completion_candidates(id, run_id, revision_number, summary, patch_artifact_id, worklog_artifact_id, status, content_hash)`
- `claims_of_completion(id, completion_candidate_id, claim_type, target_ref, statement, status)`
- `evidence_items(id, completion_candidate_id, kind, artifact_id, source_ref, result, reliability, content_hash)`
- `evidence_links(id, evidence_item_id, target_type, target_id, relation)`
- `coverage_assessments(id, completion_candidate_id, dimension, covered_count, total_count, result, details_json)`

## M7 review tables

- `candidate_revisions(id, completion_candidate_id, revision_number, parent_revision_id, patch_artifact_id, content_hash, status)`
- `review_rounds(id, candidate_revision_id, round_number, state, opened_at, closed_at)`
- `review_assignments(id, review_round_id, reviewer_actor_id, jurisdiction, packet_artifact_id, status)`
- `review_findings(id, review_assignment_id, finding_key, severity, jurisdiction, semantic_anchor_json, evidence_anchor_json, requested_outcome, status, revision)`
- `finding_responses(id, review_finding_id, candidate_revision_id, response_type, explanation, evidence_artifact_id, created_by_actor_id)`
- `review_decisions(id, review_assignment_id, decision, rationale, evidence_artifact_id, created_at)`

## M8 verification/acceptance tables

- `verification_runs(id, candidate_revision_id, verifier_adapter_id, environment_fingerprint, state, started_at, ended_at, revision)`
- `verification_results(id, verification_run_id, check_type, result, evidence_artifact_id, details_json)`
- `gate_evaluations(id, mission_revision_id, candidate_revision_id, gate_instance_id, evaluator_version, policy_snapshot_id, result, reasons_json, created_at)`
- `acceptance_decisions(id, candidate_revision_id, decision, policy_snapshot_id, evidence_bundle_artifact_id, decided_by_actor_id, created_at)`
- `dead_letters(id, outbox_message_id, final_error, payload_artifact_id, created_at, resolved_at)`

## Global constraints

- Composite foreign keys or transaction checks prevent cross-tenant references.
- Essential ownership uses foreign keys, not only typed edges.
- Unique `(aggregate_id, revision_number)` for every revision table.
- Unique tenant/workspace-scoped idempotency keys.
- Unique run trace sequence per run.
- Accepted/superseded records cannot be deleted by normal commands.
- Every evidence link targets an existing revision, not a mutable alias.
- Every acceptance decision references the exact candidate, mission, policy snapshot, and evidence bundle evaluated.

## Data-model implementation order

Create only the tables needed by each milestone. At the end of every milestone:

1. generate a schema diagram/readable catalog;
2. run foreign-key and tenant-isolation tests;
3. migrate from a clean database;
4. migrate from the previous milestone fixture;
5. reconstruct one full aggregate and event history;
6. verify rollback behavior for failed command transactions.
