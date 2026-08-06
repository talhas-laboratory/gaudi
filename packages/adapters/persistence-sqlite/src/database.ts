import BetterSqlite3 from 'better-sqlite3';
import { Kysely, SqliteDialect } from 'kysely';

export const DEFAULT_BUSY_TIMEOUT_MS = 5_000;

export interface SchemaVersionRow {
  version: string;
  description: string;
  applied_at: string;
}

export interface TenantTable {
  id: string;
  name: string;
  status: string;
  created_at: string;
}

export interface WorkspaceTable {
  id: string;
  tenant_id: string;
  name: string;
  status: string;
  revision: number;
  created_at: string;
  updated_at: string;
}

export interface ActorTable {
  id: string;
  tenant_id: string;
  kind: string;
  external_ref: string | null;
  status: string;
  created_at: string;
}

export interface RoleTable {
  id: string;
  tenant_id: string;
  name: string;
  version: number;
  status: string;
}

export interface RoleAssignmentTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  actor_id: string;
  role_id: string;
  valid_from: string;
  expires_at: string | null;
  revoked_at: string | null;
}

export interface CommandReceiptTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  idempotency_key: string;
  command_type: string;
  payload_hash: string;
  result_json: string;
  status: string;
  created_at: string;
}

export interface DomainEventTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  aggregate_type: string;
  aggregate_id: string;
  aggregate_revision: number;
  event_type: string;
  schema_version: number;
  payload_json: string;
  correlation_id: string;
  causation_id: string | null;
  occurred_at: string;
  actor_id: string;
}

export interface OutboxMessageTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  event_id: string;
  topic: string;
  payload_json: string;
  status: string;
  attempts: number;
  available_at: string;
  lease_owner: string | null;
  lease_expires_at: string | null;
  last_error: string | null;
  dedupe_key: string;
}

export interface DeadLetterTable {
  id: string;
  outbox_message_id: string;
  final_error: string;
  payload_artifact_id: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface DelegationGrantTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  grantor_actor_id: string;
  grantee_actor_id: string;
  action_scope: string;
  object_scope: string;
  risk_limit: number;
  expires_at: string | null;
  revoked_at: string | null;
  revision: number;
}

export interface ApprovalTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  target_type: string;
  target_id: string;
  target_revision: number;
  approver_actor_id: string;
  decision: string;
  expires_at: string | null;
  revoked_at: string | null;
  evidence_artifact_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PolicyDefinitionTable {
  id: string;
  tenant_id: string;
  scope_type: string;
  scope_id: string;
  policy_type: string;
  version: number;
  body_json: string;
  content_hash: string;
  status: string;
  created_at: string;
}

export interface PolicySnapshotTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  assembled_at: string;
  content_hash: string;
}

export interface PolicySnapshotItemTable {
  snapshot_id: string;
  policy_definition_id: string;
  policy_type: string;
  precedence: number;
  override_id: string | null;
}

export interface PolicyOverrideTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  policy_type: string;
  broader_definition_id: string;
  narrower_definition_id: string;
  approver_actor_id: string;
  rationale: string;
  expires_at: string;
  evidence_artifact_id: string | null;
  created_at: string;
}

export interface ArtifactTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  hash_algorithm: string;
  content_hash: string;
  byte_length: number;
  media_type: string;
  schema_id: string | null;
  schema_version: number | null;
  storage_locator: string;
  classification: string;
  created_by_actor_id: string;
  source_run_id: string | null;
  created_at: string;
}

export interface SourceTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  kind: string;
  external_ref: string | null;
  authority_class: string;
  permission_policy_id: string | null;
  status: string;
  revision: number;
  created_by_actor_id: string;
  created_at: string;
  updated_at: string;
  correlation_id: string;
  causation_id: string | null;
}

export interface SourceRevisionTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  source_id: string;
  revision_number: number;
  observed_at: string;
  external_version: string;
  content_hash: string;
  artifact_id: string;
  metadata_json: string;
  status: string;
  created_by_actor_id: string;
  created_at: string;
  correlation_id: string;
  causation_id: string | null;
}

export interface EntityTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  entity_type: string;
  canonical_key: string;
  status: string;
  revision: number;
  created_by_actor_id: string;
  created_at: string;
  updated_at: string;
  correlation_id: string;
  causation_id: string | null;
}

export interface EntityRevisionTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  entity_id: string;
  revision_number: number;
  display_name: string;
  attributes_json: string;
  valid_from: string | null;
  valid_to: string | null;
  created_by_actor_id: string;
  created_at: string;
  correlation_id: string;
  causation_id: string | null;
}

export interface ClaimTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  subject_entity_id: string;
  predicate: string;
  object_entity_id: string | null;
  scalar_value_json: string | null;
  epistemic_status: string;
  determination: string;
  confidence: number | null;
  applicability_scope_json: string;
  valid_from: string | null;
  valid_to: string | null;
  observed_at: string;
  status: string;
  revision: number;
  created_by_actor_id: string;
  created_at: string;
  correlation_id: string;
  causation_id: string | null;
}

export interface ClaimProvenanceTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  claim_id: string;
  source_revision_id: string;
  locator: string | null;
  relation: string;
  content_hash: string;
  created_by_actor_id: string;
  created_at: string;
  correlation_id: string;
  causation_id: string | null;
}

export interface ClaimRelationTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  from_claim_id: string;
  to_claim_id: string;
  relation_type: string;
  created_by_actor_id: string;
  created_at: string;
  correlation_id: string;
  causation_id: string | null;
}

export interface TypedEdgeTable {
  id: string;
  tenant_id: string;
  workspace_id: string;
  from_type: string;
  from_id: string;
  edge_type: string;
  to_type: string;
  to_id: string;
  valid_from: string | null;
  valid_to: string | null;
  status: string;
  revision: number;
  created_by_actor_id: string;
  created_at: string;
  correlation_id: string;
  causation_id: string | null;
}

/**
 * Tables owned by the persistence adapter itself. Domain tables are added by
 * their owning milestone and are deliberately not hidden in this package.
 */
export interface SqliteDatabase {
  schema_versions: SchemaVersionRow;
  tenants: TenantTable;
  workspaces: WorkspaceTable;
  actors: ActorTable;
  roles: RoleTable;
  role_assignments: RoleAssignmentTable;
  command_receipts: CommandReceiptTable;
  domain_events: DomainEventTable;
  outbox_messages: OutboxMessageTable;
  dead_letters: DeadLetterTable;
  delegation_grants: DelegationGrantTable;
  approvals: ApprovalTable;
  policy_definitions: PolicyDefinitionTable;
  policy_snapshots: PolicySnapshotTable;
  policy_snapshot_items: PolicySnapshotItemTable;
  policy_overrides: PolicyOverrideTable;
  artifacts: ArtifactTable;
  sources: SourceTable;
  source_revisions: SourceRevisionTable;
  entities: EntityTable;
  entity_revisions: EntityRevisionTable;
  claims: ClaimTable;
  claim_provenance: ClaimProvenanceTable;
  claim_relations: ClaimRelationTable;
  typed_edges: TypedEdgeTable;
}

export interface SqliteConnectionOptions {
  readonly filename: string;
  readonly busyTimeoutMs?: number;
}

export interface SqlitePragmas {
  readonly foreignKeys: boolean;
  readonly journalMode: string;
  readonly busyTimeoutMs: number;
}

export interface SqliteConnection {
  readonly db: Kysely<SqliteDatabase>;
  readonly pragmas: SqlitePragmas;
  close(): Promise<void>;
}

function validateOptions(options: SqliteConnectionOptions): number {
  if (options.filename.length === 0) {
    throw new TypeError('SQLite filename must not be empty');
  }
  const busyTimeoutMs = options.busyTimeoutMs ?? DEFAULT_BUSY_TIMEOUT_MS;
  if (!Number.isSafeInteger(busyTimeoutMs) || busyTimeoutMs < 0) {
    throw new RangeError('SQLite busy timeout must be a non-negative safe integer');
  }
  if (options.filename === ':memory:') {
    throw new TypeError('SQLite WAL mode requires a file-backed database, not :memory:');
  }
  return busyTimeoutMs;
}

export function createSqliteConnection(options: SqliteConnectionOptions): SqliteConnection {
  const busyTimeoutMs = validateOptions(options);
  const nativeDatabase = new BetterSqlite3(options.filename);

  try {
    nativeDatabase.pragma('foreign_keys = ON');
    const journalMode = String(nativeDatabase.pragma('journal_mode = WAL', { simple: true }));
    nativeDatabase.pragma(`busy_timeout = ${busyTimeoutMs}`);

    const pragmas: SqlitePragmas = {
      foreignKeys: Number(nativeDatabase.pragma('foreign_keys', { simple: true })) === 1,
      journalMode: journalMode.toLowerCase(),
      busyTimeoutMs: Number(nativeDatabase.pragma('busy_timeout', { simple: true })),
    };
    if (!pragmas.foreignKeys) {
      throw new Error('SQLite foreign-key enforcement could not be enabled');
    }
    if (pragmas.journalMode !== 'wal') {
      throw new Error(`SQLite WAL mode could not be enabled; database reported ${journalMode}`);
    }

    const db = new Kysely<SqliteDatabase>({
      dialect: new SqliteDialect({ database: nativeDatabase }),
    });
    let closed = false;
    return {
      db,
      pragmas,
      async close(): Promise<void> {
        if (closed) return;
        closed = true;
        await db.destroy();
      },
    };
  } catch (error) {
    nativeDatabase.close();
    throw error;
  }
}
