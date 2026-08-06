-- task: TASK-M2-002
-- description: Add scoped immutable artifact metadata and source revisions
-- up
CREATE TABLE artifacts (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  hash_algorithm TEXT NOT NULL CHECK (hash_algorithm = 'sha256'),
  content_hash TEXT NOT NULL CHECK (length(content_hash) = 64 AND content_hash NOT GLOB '*[^0-9a-f]*'),
  byte_length INTEGER NOT NULL CHECK (byte_length >= 0),
  media_type TEXT NOT NULL CHECK (length(trim(media_type)) > 0),
  schema_id TEXT,
  schema_version INTEGER CHECK (schema_version IS NULL OR schema_version >= 1),
  storage_locator TEXT NOT NULL CHECK (length(trim(storage_locator)) > 0),
  classification TEXT NOT NULL CHECK (length(trim(classification)) > 0),
  created_by_actor_id TEXT NOT NULL,
  source_run_id TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, workspace_id, id),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, created_by_actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE INDEX artifacts_scope_idx
  ON artifacts (tenant_id, workspace_id, created_at, id);

CREATE TRIGGER artifacts_no_update
BEFORE UPDATE ON artifacts
BEGIN
  SELECT RAISE(ABORT, 'artifacts are immutable');
END;

CREATE TRIGGER artifacts_no_delete
BEFORE DELETE ON artifacts
BEGIN
  SELECT RAISE(ABORT, 'artifacts are immutable');
END;

CREATE TABLE sources (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (length(trim(kind)) > 0),
  external_ref TEXT,
  authority_class TEXT NOT NULL CHECK (
    authority_class IN (
      'authoritative_policy',
      'approved_decision',
      'system_of_record',
      'repository_state',
      'first_party_report',
      'secondary_report',
      'generated_analysis'
    )
  ),
  permission_policy_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('active', 'suspended', 'archived')),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  created_by_actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  causation_id TEXT,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, created_by_actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE INDEX sources_scope_idx
  ON sources (tenant_id, workspace_id, status, id);

CREATE TRIGGER sources_permission_scope_insert
BEFORE INSERT ON sources
WHEN NEW.permission_policy_id IS NOT NULL AND NOT EXISTS (
  SELECT 1
  FROM policy_definitions
  WHERE id = NEW.permission_policy_id
    AND tenant_id = NEW.tenant_id
)
BEGIN
  SELECT RAISE(ABORT, 'source permission policy scope violation');
END;

CREATE TRIGGER sources_identity_no_update
BEFORE UPDATE ON sources
WHEN NOT (
  NEW.id = OLD.id
  AND NEW.tenant_id = OLD.tenant_id
  AND NEW.workspace_id = OLD.workspace_id
  AND NEW.kind = OLD.kind
  AND NEW.external_ref IS OLD.external_ref
  AND NEW.authority_class = OLD.authority_class
  AND NEW.permission_policy_id IS OLD.permission_policy_id
  AND NEW.created_by_actor_id = OLD.created_by_actor_id
  AND NEW.created_at = OLD.created_at
  AND NEW.correlation_id = OLD.correlation_id
  AND NEW.causation_id IS OLD.causation_id
  AND (NEW.revision = OLD.revision OR NEW.revision = OLD.revision + 1)
)
BEGIN
  SELECT RAISE(ABORT, 'source identity and provenance are immutable');
END;

CREATE TRIGGER sources_no_delete
BEFORE DELETE ON sources
BEGIN
  SELECT RAISE(ABORT, 'sources are immutable records');
END;

CREATE TABLE source_revisions (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  observed_at TEXT NOT NULL,
  external_version TEXT NOT NULL CHECK (length(trim(external_version)) > 0),
  content_hash TEXT NOT NULL CHECK (length(content_hash) = 64 AND content_hash NOT GLOB '*[^0-9a-f]*'),
  artifact_id TEXT NOT NULL,
  metadata_json TEXT NOT NULL CHECK (length(trim(metadata_json)) > 0),
  status TEXT NOT NULL CHECK (status IN ('current', 'stale')),
  created_by_actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  causation_id TEXT,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, source_id, revision_number),
  FOREIGN KEY (tenant_id, source_id)
    REFERENCES sources (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, workspace_id, artifact_id)
    REFERENCES artifacts (tenant_id, workspace_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, created_by_actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE UNIQUE INDEX source_revisions_current_idx
  ON source_revisions (tenant_id, source_id)
  WHERE status = 'current';

CREATE INDEX source_revisions_scope_idx
  ON source_revisions (tenant_id, workspace_id, source_id, revision_number, status);

CREATE TRIGGER source_revisions_scope_integrity_insert
BEFORE INSERT ON source_revisions
WHEN NOT EXISTS (
  SELECT 1
  FROM sources source
  JOIN artifacts artifact
    ON artifact.tenant_id = NEW.tenant_id
   AND artifact.workspace_id = NEW.workspace_id
   AND artifact.id = NEW.artifact_id
  WHERE source.tenant_id = NEW.tenant_id
    AND source.id = NEW.source_id
    AND source.workspace_id = NEW.workspace_id
    AND artifact.content_hash = NEW.content_hash
)
BEGIN
  SELECT RAISE(ABORT, 'source revision scope or artifact hash violation');
END;

CREATE TRIGGER source_revisions_state_transition
BEFORE UPDATE ON source_revisions
WHEN NOT (
  NEW.id = OLD.id
  AND NEW.tenant_id = OLD.tenant_id
  AND NEW.workspace_id = OLD.workspace_id
  AND NEW.source_id = OLD.source_id
  AND NEW.revision_number = OLD.revision_number
  AND NEW.observed_at = OLD.observed_at
  AND NEW.external_version = OLD.external_version
  AND NEW.content_hash = OLD.content_hash
  AND NEW.artifact_id = OLD.artifact_id
  AND NEW.metadata_json = OLD.metadata_json
  AND NEW.created_by_actor_id = OLD.created_by_actor_id
  AND NEW.created_at = OLD.created_at
  AND NEW.correlation_id = OLD.correlation_id
  AND NEW.causation_id IS OLD.causation_id
  AND (OLD.status = 'current' AND NEW.status = 'stale')
)
BEGIN
  SELECT RAISE(ABORT, 'source revisions are immutable except current-to-stale');
END;

CREATE TRIGGER source_revisions_no_delete
BEFORE DELETE ON source_revisions
BEGIN
  SELECT RAISE(ABORT, 'source revisions are immutable');
END;

-- down
DROP TRIGGER source_revisions_no_delete;
DROP TRIGGER source_revisions_scope_integrity_insert;
DROP TRIGGER source_revisions_state_transition;
DROP INDEX source_revisions_scope_idx;
DROP INDEX source_revisions_current_idx;
DROP TABLE source_revisions;
DROP TRIGGER sources_no_delete;
DROP TRIGGER sources_permission_scope_insert;
DROP INDEX sources_scope_idx;
DROP TRIGGER sources_identity_no_update;
DROP TABLE sources;
DROP TRIGGER artifacts_no_delete;
DROP TRIGGER artifacts_no_update;
DROP INDEX artifacts_scope_idx;
DROP TABLE artifacts;
