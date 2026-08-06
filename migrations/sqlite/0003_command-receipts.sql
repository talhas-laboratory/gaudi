-- task: TASK-M1-003
-- description: Persist tenant-scoped idempotent command receipts
-- up
CREATE TABLE command_receipts (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  command_type TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  result_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status = 'committed'),
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, workspace_id, idempotency_key),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE INDEX command_receipts_scope_idx
  ON command_receipts (tenant_id, workspace_id, created_at);

-- down
DROP INDEX command_receipts_scope_idx;
DROP TABLE command_receipts;
