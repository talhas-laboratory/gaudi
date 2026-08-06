-- task: TASK-M2-003
-- description: Add scoped immutable world-model entities claims provenance relations and typed edges
-- up
CREATE TABLE entities (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (length(trim(entity_type)) > 0),
  canonical_key TEXT NOT NULL CHECK (length(trim(canonical_key)) > 0),
  status TEXT NOT NULL CHECK (status IN ('active', 'retired', 'disputed', 'superseded')),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  created_by_actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  causation_id TEXT,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, workspace_id, id),
  UNIQUE (tenant_id, workspace_id, entity_type, canonical_key),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, created_by_actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE INDEX entities_scope_idx
  ON entities (tenant_id, workspace_id, entity_type, canonical_key, status, id);

CREATE TRIGGER entities_identity_no_update
BEFORE UPDATE ON entities
WHEN NOT (
  NEW.id = OLD.id
  AND NEW.tenant_id = OLD.tenant_id
  AND NEW.workspace_id = OLD.workspace_id
  AND NEW.entity_type = OLD.entity_type
  AND NEW.canonical_key = OLD.canonical_key
  AND NEW.created_by_actor_id = OLD.created_by_actor_id
  AND NEW.created_at = OLD.created_at
  AND NEW.correlation_id = OLD.correlation_id
  AND NEW.causation_id IS OLD.causation_id
  AND (NEW.revision = OLD.revision OR NEW.revision = OLD.revision + 1)
)
BEGIN
  SELECT RAISE(ABORT, 'entity identity and provenance are immutable');
END;

CREATE TRIGGER entities_no_delete
BEFORE DELETE ON entities
BEGIN
  SELECT RAISE(ABORT, 'entities are immutable records');
END;

CREATE TABLE entity_revisions (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
  attributes_json TEXT NOT NULL CHECK (length(trim(attributes_json)) > 0 AND json_valid(attributes_json) = 1 AND json_type(attributes_json) = 'object'),
  valid_from TEXT,
  valid_to TEXT,
  created_by_actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  causation_id TEXT,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, entity_id, revision_number),
  CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from),
  FOREIGN KEY (tenant_id, entity_id)
    REFERENCES entities (tenant_id, id)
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

CREATE INDEX entity_revisions_scope_idx
  ON entity_revisions (tenant_id, workspace_id, entity_id, revision_number, id);

CREATE TRIGGER entity_revisions_scope_integrity_insert
BEFORE INSERT ON entity_revisions
WHEN NOT EXISTS (
  SELECT 1
  FROM entities entity
  WHERE entity.tenant_id = NEW.tenant_id
    AND entity.id = NEW.entity_id
    AND entity.workspace_id = NEW.workspace_id
)
BEGIN
  SELECT RAISE(ABORT, 'entity revision scope violation');
END;

CREATE TRIGGER entity_revisions_no_update
BEFORE UPDATE ON entity_revisions
BEGIN
  SELECT RAISE(ABORT, 'entity revisions are immutable');
END;

CREATE TRIGGER entity_revisions_no_delete
BEFORE DELETE ON entity_revisions
BEGIN
  SELECT RAISE(ABORT, 'entity revisions are immutable');
END;

CREATE TABLE claims (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  subject_entity_id TEXT NOT NULL,
  predicate TEXT NOT NULL CHECK (length(trim(predicate)) > 0),
  object_entity_id TEXT,
  scalar_value_json TEXT,
  epistemic_status TEXT NOT NULL CHECK (
    epistemic_status IN ('observed', 'reported', 'inferred', 'assumed', 'generated', 'validated', 'disputed', 'superseded')
  ),
  determination TEXT NOT NULL CHECK (
    determination IN ('determined', 'bounded', 'underdetermined', 'suggestive', 'unsupported', 'contradicted')
  ),
  confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  applicability_scope_json TEXT NOT NULL CHECK (length(trim(applicability_scope_json)) > 0 AND json_valid(applicability_scope_json) = 1 AND json_type(applicability_scope_json) = 'object'),
  valid_from TEXT,
  valid_to TEXT,
  observed_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('proposed', 'validated', 'disputed', 'superseded')),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  created_by_actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  causation_id TEXT,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, workspace_id, id),
  CHECK (scalar_value_json IS NULL OR json_valid(scalar_value_json) = 1),
  CHECK (
    (object_entity_id IS NOT NULL AND scalar_value_json IS NULL)
    OR
    (object_entity_id IS NULL AND scalar_value_json IS NOT NULL)
  ),
  CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, subject_entity_id)
    REFERENCES entities (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, object_entity_id)
    REFERENCES entities (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, created_by_actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE INDEX claims_scope_status_idx
  ON claims (tenant_id, workspace_id, status, epistemic_status, determination, id);

CREATE TRIGGER claims_scope_integrity_insert
BEFORE INSERT ON claims
WHEN NOT EXISTS (
  SELECT 1
  FROM entities subject
  WHERE subject.tenant_id = NEW.tenant_id
    AND subject.id = NEW.subject_entity_id
    AND subject.workspace_id = NEW.workspace_id
)
OR (
  NEW.object_entity_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM entities object
    WHERE object.tenant_id = NEW.tenant_id
      AND object.id = NEW.object_entity_id
      AND object.workspace_id = NEW.workspace_id
  )
)
BEGIN
  SELECT RAISE(ABORT, 'claim entity scope violation');
END;

CREATE TRIGGER claims_no_update
BEFORE UPDATE ON claims
BEGIN
  SELECT RAISE(ABORT, 'claims are immutable records');
END;

CREATE TRIGGER claims_no_delete
BEFORE DELETE ON claims
BEGIN
  SELECT RAISE(ABORT, 'claims are immutable records');
END;

CREATE TABLE claim_provenance (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  claim_id TEXT NOT NULL,
  source_revision_id TEXT NOT NULL,
  locator TEXT,
  relation TEXT NOT NULL CHECK (
    relation IN ('quotes', 'supports', 'contradicts', 'interprets', 'constrains', 'implements', 'validates', 'supersedes')
  ),
  content_hash TEXT NOT NULL CHECK (length(content_hash) = 64 AND content_hash NOT GLOB '*[^0-9a-f]*'),
  created_by_actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  causation_id TEXT,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, claim_id)
    REFERENCES claims (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, source_revision_id)
    REFERENCES source_revisions (tenant_id, id)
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

CREATE INDEX claim_provenance_scope_idx
  ON claim_provenance (tenant_id, workspace_id, claim_id, source_revision_id, relation, id);

CREATE UNIQUE INDEX claim_provenance_identity_idx
  ON claim_provenance (tenant_id, claim_id, source_revision_id, COALESCE(locator, ''), relation);

CREATE TRIGGER claim_provenance_scope_integrity_insert
BEFORE INSERT ON claim_provenance
WHEN NOT EXISTS (
  SELECT 1
  FROM claims claim
  JOIN source_revisions source_revision
    ON source_revision.tenant_id = NEW.tenant_id
   AND source_revision.id = NEW.source_revision_id
  WHERE claim.tenant_id = NEW.tenant_id
    AND claim.id = NEW.claim_id
    AND claim.workspace_id = NEW.workspace_id
    AND source_revision.workspace_id = NEW.workspace_id
    AND source_revision.content_hash = NEW.content_hash
)
BEGIN
  SELECT RAISE(ABORT, 'claim provenance scope or hash violation');
END;

CREATE TRIGGER claim_provenance_no_update
BEFORE UPDATE ON claim_provenance
BEGIN
  SELECT RAISE(ABORT, 'claim provenance is immutable');
END;

CREATE TRIGGER claim_provenance_no_delete
BEFORE DELETE ON claim_provenance
BEGIN
  SELECT RAISE(ABORT, 'claim provenance is immutable');
END;

CREATE TABLE claim_relations (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  from_claim_id TEXT NOT NULL,
  to_claim_id TEXT NOT NULL,
  relation_type TEXT NOT NULL CHECK (relation_type IN ('contradicts', 'disputes', 'supersedes')),
  created_by_actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  causation_id TEXT,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, from_claim_id, to_claim_id, relation_type),
  CHECK (from_claim_id <> to_claim_id),
  FOREIGN KEY (tenant_id, from_claim_id)
    REFERENCES claims (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, to_claim_id)
    REFERENCES claims (tenant_id, id)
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

CREATE INDEX claim_relations_scope_idx
  ON claim_relations (tenant_id, workspace_id, from_claim_id, relation_type, to_claim_id, id);

CREATE TRIGGER claim_relations_scope_integrity_insert
BEFORE INSERT ON claim_relations
WHEN NOT EXISTS (
  SELECT 1
  FROM claims from_claim
  JOIN claims to_claim
    ON to_claim.tenant_id = NEW.tenant_id
   AND to_claim.id = NEW.to_claim_id
  WHERE from_claim.tenant_id = NEW.tenant_id
    AND from_claim.id = NEW.from_claim_id
    AND from_claim.workspace_id = NEW.workspace_id
    AND to_claim.workspace_id = NEW.workspace_id
)
BEGIN
  SELECT RAISE(ABORT, 'claim relation scope violation');
END;

CREATE TRIGGER claim_relations_no_update
BEFORE UPDATE ON claim_relations
BEGIN
  SELECT RAISE(ABORT, 'claim relations are immutable');
END;

CREATE TRIGGER claim_relations_no_delete
BEFORE DELETE ON claim_relations
BEGIN
  SELECT RAISE(ABORT, 'claim relations are immutable');
END;

CREATE TABLE typed_edges (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  from_type TEXT NOT NULL CHECK (from_type IN ('entity', 'claim', 'source', 'source_revision', 'artifact')),
  from_id TEXT NOT NULL,
  edge_type TEXT NOT NULL CHECK (
    edge_type IN ('contains', 'defines', 'imports', 'invokes', 'implements', 'extends', 'reads', 'writes', 'exposes', 'configures', 'tests', 'documents', 'owned_by', 'depends_on')
  ),
  to_type TEXT NOT NULL CHECK (to_type IN ('entity', 'claim', 'source', 'source_revision', 'artifact')),
  to_id TEXT NOT NULL,
  valid_from TEXT,
  valid_to TEXT,
  status TEXT NOT NULL CHECK (status IN ('active', 'stale', 'disputed', 'superseded')),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  created_by_actor_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  causation_id TEXT,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, workspace_id, from_type, from_id, edge_type, to_type, to_id, revision),
  CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from),
  FOREIGN KEY (tenant_id, workspace_id)
    REFERENCES workspaces (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  FOREIGN KEY (tenant_id, created_by_actor_id)
    REFERENCES actors (tenant_id, id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT
);

CREATE INDEX typed_edges_scope_idx
  ON typed_edges (tenant_id, workspace_id, from_type, from_id, edge_type, to_type, to_id, revision, status);

CREATE TRIGGER typed_edges_scope_integrity_insert
BEFORE INSERT ON typed_edges
WHEN NOT (
  (
    (NEW.from_type = 'entity' AND EXISTS (SELECT 1 FROM entities WHERE tenant_id = NEW.tenant_id AND id = NEW.from_id AND workspace_id = NEW.workspace_id))
    OR (NEW.from_type = 'claim' AND EXISTS (SELECT 1 FROM claims WHERE tenant_id = NEW.tenant_id AND id = NEW.from_id AND workspace_id = NEW.workspace_id))
    OR (NEW.from_type = 'source' AND EXISTS (SELECT 1 FROM sources WHERE tenant_id = NEW.tenant_id AND id = NEW.from_id AND workspace_id = NEW.workspace_id))
    OR (NEW.from_type = 'source_revision' AND EXISTS (SELECT 1 FROM source_revisions WHERE tenant_id = NEW.tenant_id AND id = NEW.from_id AND workspace_id = NEW.workspace_id))
    OR (NEW.from_type = 'artifact' AND EXISTS (SELECT 1 FROM artifacts WHERE tenant_id = NEW.tenant_id AND id = NEW.from_id AND workspace_id = NEW.workspace_id))
  )
  AND
  (
    (NEW.to_type = 'entity' AND EXISTS (SELECT 1 FROM entities WHERE tenant_id = NEW.tenant_id AND id = NEW.to_id AND workspace_id = NEW.workspace_id))
    OR (NEW.to_type = 'claim' AND EXISTS (SELECT 1 FROM claims WHERE tenant_id = NEW.tenant_id AND id = NEW.to_id AND workspace_id = NEW.workspace_id))
    OR (NEW.to_type = 'source' AND EXISTS (SELECT 1 FROM sources WHERE tenant_id = NEW.tenant_id AND id = NEW.to_id AND workspace_id = NEW.workspace_id))
    OR (NEW.to_type = 'source_revision' AND EXISTS (SELECT 1 FROM source_revisions WHERE tenant_id = NEW.tenant_id AND id = NEW.to_id AND workspace_id = NEW.workspace_id))
    OR (NEW.to_type = 'artifact' AND EXISTS (SELECT 1 FROM artifacts WHERE tenant_id = NEW.tenant_id AND id = NEW.to_id AND workspace_id = NEW.workspace_id))
  )
)
BEGIN
  SELECT RAISE(ABORT, 'typed edge endpoint scope violation');
END;

CREATE TRIGGER typed_edges_no_update
BEFORE UPDATE ON typed_edges
BEGIN
  SELECT RAISE(ABORT, 'typed edges are immutable');
END;

CREATE TRIGGER typed_edges_no_delete
BEFORE DELETE ON typed_edges
BEGIN
  SELECT RAISE(ABORT, 'typed edges are immutable');
END;

-- down
DROP TRIGGER typed_edges_no_delete;
DROP TRIGGER typed_edges_no_update;
DROP TRIGGER typed_edges_scope_integrity_insert;
DROP INDEX typed_edges_scope_idx;
DROP TABLE typed_edges;
DROP TRIGGER claim_relations_no_delete;
DROP TRIGGER claim_relations_no_update;
DROP TRIGGER claim_relations_scope_integrity_insert;
DROP INDEX claim_relations_scope_idx;
DROP TABLE claim_relations;
DROP TRIGGER claim_provenance_no_delete;
DROP TRIGGER claim_provenance_no_update;
DROP TRIGGER claim_provenance_scope_integrity_insert;
DROP INDEX claim_provenance_identity_idx;
DROP INDEX claim_provenance_scope_idx;
DROP TABLE claim_provenance;
DROP TRIGGER claims_no_delete;
DROP TRIGGER claims_no_update;
DROP TRIGGER claims_scope_integrity_insert;
DROP INDEX claims_scope_status_idx;
DROP TABLE claims;
DROP TRIGGER entity_revisions_no_delete;
DROP TRIGGER entity_revisions_no_update;
DROP TRIGGER entity_revisions_scope_integrity_insert;
DROP INDEX entity_revisions_scope_idx;
DROP TABLE entity_revisions;
DROP TRIGGER entities_no_delete;
DROP TRIGGER entities_identity_no_update;
DROP INDEX entities_scope_idx;
DROP TABLE entities;
