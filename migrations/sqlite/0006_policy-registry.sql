-- task: TASK-M1-007
-- description: Persist immutable versioned policy definitions and snapshots
-- up
CREATE TABLE policy_definitions (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('tenant', 'workspace')),
  scope_id TEXT NOT NULL CHECK (length(trim(scope_id)) > 0),
  policy_type TEXT NOT NULL CHECK (length(trim(policy_type)) > 0),
  version INTEGER NOT NULL CHECK (version >= 1),
  body_json TEXT NOT NULL CHECK (length(body_json) > 0),
  content_hash TEXT NOT NULL CHECK (length(trim(content_hash)) > 0),
  status TEXT NOT NULL CHECK (length(trim(status)) > 0),
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, scope_type, scope_id, policy_type, version),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
);

CREATE INDEX policy_definitions_scope_idx
  ON policy_definitions (tenant_id, scope_type, scope_id, policy_type, version, status);

CREATE TRIGGER policy_definitions_scope_insert
BEFORE INSERT ON policy_definitions
WHEN NOT (
  (NEW.scope_type = 'tenant' AND NEW.scope_id = NEW.tenant_id AND
    EXISTS (SELECT 1 FROM tenants WHERE id = NEW.tenant_id))
  OR
  (NEW.scope_type = 'workspace' AND
    EXISTS (SELECT 1 FROM workspaces WHERE tenant_id = NEW.tenant_id AND id = NEW.scope_id))
)
BEGIN
  SELECT RAISE(ABORT, 'policy definition scope violation');
END;

CREATE TRIGGER policy_definitions_no_update
BEFORE UPDATE ON policy_definitions
BEGIN
  SELECT RAISE(ABORT, 'policy definitions are immutable');
END;

CREATE TRIGGER policy_definitions_no_delete
BEFORE DELETE ON policy_definitions
BEGIN
  SELECT RAISE(ABORT, 'policy definitions are immutable');
END;

CREATE TABLE policy_snapshots (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  assembled_at TEXT NOT NULL,
  content_hash TEXT NOT NULL CHECK (length(trim(content_hash)) > 0),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX policy_snapshots_scope_idx
  ON policy_snapshots (tenant_id, workspace_id, assembled_at);

CREATE TABLE policy_overrides (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  policy_type TEXT NOT NULL CHECK (length(trim(policy_type)) > 0),
  broader_definition_id TEXT NOT NULL,
  narrower_definition_id TEXT NOT NULL,
  approver_actor_id TEXT NOT NULL,
  rationale TEXT NOT NULL CHECK (length(trim(rationale)) > 0),
  expires_at TEXT NOT NULL,
  evidence_artifact_id TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, approver_actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (broader_definition_id)
    REFERENCES policy_definitions (id)
    ON DELETE RESTRICT,
  FOREIGN KEY (narrower_definition_id)
    REFERENCES policy_definitions (id)
    ON DELETE RESTRICT
);

CREATE INDEX policy_overrides_scope_idx
  ON policy_overrides (tenant_id, workspace_id, policy_type, expires_at);

CREATE TRIGGER policy_overrides_scope_insert
BEFORE INSERT ON policy_overrides
WHEN NOT EXISTS (
  SELECT 1
  FROM policy_definitions broader
  JOIN policy_definitions narrower
    ON narrower.id = NEW.narrower_definition_id
  WHERE broader.id = NEW.broader_definition_id
    AND broader.tenant_id = NEW.tenant_id
    AND narrower.tenant_id = NEW.tenant_id
    AND broader.scope_type = 'tenant'
    AND broader.scope_id = NEW.tenant_id
    AND narrower.scope_type = 'workspace'
    AND narrower.scope_id = NEW.workspace_id
    AND broader.policy_type = NEW.policy_type
    AND narrower.policy_type = NEW.policy_type
)
BEGIN
  SELECT RAISE(ABORT, 'policy override scope or definition pair violation');
END;

CREATE TRIGGER policy_overrides_no_update
BEFORE UPDATE ON policy_overrides
BEGIN
  SELECT RAISE(ABORT, 'policy overrides are immutable');
END;

CREATE TRIGGER policy_overrides_no_delete
BEFORE DELETE ON policy_overrides
BEGIN
  SELECT RAISE(ABORT, 'policy overrides are immutable');
END;

CREATE TABLE policy_snapshot_items (
  snapshot_id TEXT NOT NULL,
  policy_definition_id TEXT NOT NULL,
  policy_type TEXT NOT NULL CHECK (length(trim(policy_type)) > 0),
  precedence INTEGER NOT NULL CHECK (precedence IN (0, 1)),
  override_id TEXT,
  PRIMARY KEY (snapshot_id, policy_definition_id),
  UNIQUE (snapshot_id, policy_type, precedence),
  FOREIGN KEY (snapshot_id)
    REFERENCES policy_snapshots (id)
    ON DELETE RESTRICT,
  FOREIGN KEY (policy_definition_id)
    REFERENCES policy_definitions (id)
    ON DELETE RESTRICT,
  FOREIGN KEY (override_id)
    REFERENCES policy_overrides (id)
    ON DELETE RESTRICT
);

CREATE TRIGGER policy_snapshot_items_scope_insert
BEFORE INSERT ON policy_snapshot_items
WHEN NOT EXISTS (
  SELECT 1
  FROM policy_snapshots snapshot
  JOIN policy_definitions definition
    ON definition.id = NEW.policy_definition_id
  WHERE snapshot.id = NEW.snapshot_id
    AND definition.tenant_id = snapshot.tenant_id
    AND definition.policy_type = NEW.policy_type
    AND (
      (definition.scope_type = 'tenant' AND definition.scope_id = snapshot.tenant_id)
      OR
      (definition.scope_type = 'workspace' AND definition.scope_id = snapshot.workspace_id)
    )
    AND (
      (NEW.override_id IS NULL)
      OR EXISTS (
        SELECT 1
        FROM policy_overrides override
        WHERE override.id = NEW.override_id
          AND override.tenant_id = snapshot.tenant_id
          AND override.workspace_id = snapshot.workspace_id
          AND override.policy_type = NEW.policy_type
          AND override.narrower_definition_id = NEW.policy_definition_id
      )
    )
)
BEGIN
  SELECT RAISE(ABORT, 'policy snapshot item scope violation');
END;

CREATE TRIGGER policy_snapshots_no_update
BEFORE UPDATE ON policy_snapshots
BEGIN
  SELECT RAISE(ABORT, 'policy snapshots are immutable');
END;

CREATE TRIGGER policy_snapshots_no_delete
BEFORE DELETE ON policy_snapshots
BEGIN
  SELECT RAISE(ABORT, 'policy snapshots are immutable');
END;

CREATE TRIGGER policy_snapshot_items_no_update
BEFORE UPDATE ON policy_snapshot_items
BEGIN
  SELECT RAISE(ABORT, 'policy snapshot items are immutable');
END;

CREATE TRIGGER policy_snapshot_items_no_delete
BEFORE DELETE ON policy_snapshot_items
BEGIN
  SELECT RAISE(ABORT, 'policy snapshot items are immutable');
END;

-- down
DROP TRIGGER policy_snapshot_items_no_delete;
DROP TRIGGER policy_snapshot_items_no_update;
DROP TRIGGER policy_snapshots_no_delete;
DROP TRIGGER policy_snapshots_no_update;
DROP TRIGGER policy_snapshot_items_scope_insert;
DROP TABLE policy_snapshot_items;
DROP TRIGGER policy_overrides_no_delete;
DROP TRIGGER policy_overrides_no_update;
DROP TRIGGER policy_overrides_scope_insert;
DROP INDEX policy_overrides_scope_idx;
DROP TABLE policy_overrides;
DROP INDEX policy_snapshots_scope_idx;
DROP TABLE policy_snapshots;
DROP TRIGGER policy_definitions_no_delete;
DROP TRIGGER policy_definitions_no_update;
DROP TRIGGER policy_definitions_scope_insert;
DROP INDEX policy_definitions_scope_idx;
DROP TABLE policy_definitions;
