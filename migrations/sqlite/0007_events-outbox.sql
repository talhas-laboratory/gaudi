-- task: TASK-M1-008
-- description: Persist immutable domain events, transactional outbox messages, and dead letters
-- up
CREATE TABLE domain_events (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  aggregate_type TEXT NOT NULL CHECK (length(trim(aggregate_type)) > 0),
  aggregate_id TEXT NOT NULL CHECK (length(trim(aggregate_id)) > 0),
  aggregate_revision INTEGER NOT NULL CHECK (aggregate_revision >= 1),
  event_type TEXT NOT NULL CHECK (length(trim(event_type)) > 0),
  schema_version INTEGER NOT NULL CHECK (schema_version >= 1),
  payload_json TEXT NOT NULL CHECK (length(payload_json) > 0),
  correlation_id TEXT NOT NULL CHECK (length(trim(correlation_id)) > 0),
  causation_id TEXT,
  occurred_at TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE INDEX domain_events_aggregate_idx
  ON domain_events (tenant_id, workspace_id, aggregate_type, aggregate_id, aggregate_revision);

CREATE INDEX domain_events_correlation_idx
  ON domain_events (tenant_id, workspace_id, correlation_id, occurred_at, id);

CREATE TABLE outbox_messages (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  topic TEXT NOT NULL CHECK (length(trim(topic)) > 0),
  payload_json TEXT NOT NULL CHECK (length(payload_json) > 0),
  status TEXT NOT NULL CHECK (status IN ('pending', 'leased', 'delivered', 'dead_letter')),
  attempts INTEGER NOT NULL CHECK (attempts >= 0),
  available_at TEXT NOT NULL,
  lease_owner TEXT,
  lease_expires_at TEXT,
  last_error TEXT,
  dedupe_key TEXT NOT NULL CHECK (length(trim(dedupe_key)) > 0),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, workspace_id, dedupe_key),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, event_id)
    REFERENCES domain_events (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  CHECK (
    (status = 'leased' AND lease_owner IS NOT NULL AND lease_expires_at IS NOT NULL)
    OR
    (status <> 'leased' AND lease_owner IS NULL AND lease_expires_at IS NULL)
  )
);

CREATE INDEX outbox_pending_idx
  ON outbox_messages (tenant_id, workspace_id, status, available_at, id);

CREATE INDEX outbox_event_idx
  ON outbox_messages (tenant_id, workspace_id, event_id);

CREATE TRIGGER outbox_state_transition
BEFORE UPDATE ON outbox_messages
WHEN NOT (
  NEW.status = OLD.status
  OR (OLD.status = 'pending' AND NEW.status = 'leased')
  OR (OLD.status = 'leased' AND NEW.status IN ('pending', 'delivered', 'dead_letter'))
)
BEGIN
  SELECT RAISE(ABORT, 'illegal outbox state transition');
END;

CREATE TRIGGER outbox_identity_no_update
BEFORE UPDATE ON outbox_messages
WHEN NOT (
  NEW.id = OLD.id
  AND NEW.tenant_id = OLD.tenant_id
  AND NEW.workspace_id = OLD.workspace_id
  AND NEW.event_id = OLD.event_id
  AND NEW.topic = OLD.topic
  AND NEW.payload_json = OLD.payload_json
  AND NEW.dedupe_key = OLD.dedupe_key
)
BEGIN
  SELECT RAISE(ABORT, 'outbox identity and payload are immutable');
END;

CREATE TABLE dead_letters (
  id TEXT PRIMARY KEY NOT NULL,
  outbox_message_id TEXT NOT NULL,
  final_error TEXT NOT NULL CHECK (length(trim(final_error)) > 0),
  payload_artifact_id TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  UNIQUE (outbox_message_id),
  FOREIGN KEY (outbox_message_id)
    REFERENCES outbox_messages (id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE INDEX dead_letters_created_idx ON dead_letters (created_at, id);

CREATE TRIGGER domain_events_no_update
BEFORE UPDATE ON domain_events
BEGIN
  SELECT RAISE(ABORT, 'domain events are immutable');
END;

CREATE TRIGGER domain_events_no_delete
BEFORE DELETE ON domain_events
BEGIN
  SELECT RAISE(ABORT, 'domain events are immutable');
END;

CREATE TRIGGER dead_letters_no_update
BEFORE UPDATE ON dead_letters
BEGIN
  SELECT RAISE(ABORT, 'dead letters are immutable');
END;

CREATE TRIGGER dead_letters_no_delete
BEFORE DELETE ON dead_letters
BEGIN
  SELECT RAISE(ABORT, 'dead letters are immutable');
END;

-- down
DROP TRIGGER dead_letters_no_delete;
DROP TRIGGER dead_letters_no_update;
DROP TRIGGER outbox_identity_no_update;
DROP TRIGGER outbox_state_transition;
DROP TRIGGER domain_events_no_delete;
DROP TRIGGER domain_events_no_update;
DROP INDEX dead_letters_created_idx;
DROP TABLE dead_letters;
DROP INDEX outbox_event_idx;
DROP INDEX outbox_pending_idx;
DROP TABLE outbox_messages;
DROP INDEX domain_events_correlation_idx;
DROP INDEX domain_events_aggregate_idx;
DROP TABLE domain_events;
