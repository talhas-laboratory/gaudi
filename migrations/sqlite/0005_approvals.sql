-- task: TASK-M1-006
-- description: Persist exact-target scoped approval state
-- up
CREATE TABLE approvals (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (length(trim(target_type)) > 0),
  target_id TEXT NOT NULL CHECK (length(trim(target_id)) > 0),
  target_revision INTEGER NOT NULL CHECK (target_revision >= 1),
  approver_actor_id TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('pending', 'approved', 'rejected', 'expired', 'revoked')),
  expires_at TEXT,
  revoked_at TEXT,
  evidence_artifact_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, approver_actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE INDEX approvals_exact_target_idx
  ON approvals (tenant_id, workspace_id, target_type, target_id, target_revision, decision);

CREATE INDEX approvals_approver_idx
  ON approvals (tenant_id, workspace_id, approver_actor_id, decision);

-- down
DROP INDEX approvals_approver_idx;
DROP INDEX approvals_exact_target_idx;
DROP TABLE approvals;
