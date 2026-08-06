-- task: TASK-M1-005
-- description: Persist tenant-scoped bounded delegation grants
-- up
CREATE TABLE delegation_grants (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  grantor_actor_id TEXT NOT NULL,
  grantee_actor_id TEXT NOT NULL,
  action_scope TEXT NOT NULL CHECK (length(trim(action_scope)) > 0),
  object_scope TEXT NOT NULL CHECK (length(trim(object_scope)) > 0),
  risk_limit INTEGER NOT NULL CHECK (risk_limit >= 0),
  expires_at TEXT,
  revoked_at TEXT,
  revision INTEGER NOT NULL CHECK (revision >= 1),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, grantor_actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, grantee_actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE INDEX delegation_grants_actor_scope_idx
  ON delegation_grants (tenant_id, workspace_id, grantee_actor_id, action_scope, object_scope);

-- down
DROP INDEX delegation_grants_actor_scope_idx;
DROP TABLE delegation_grants;
