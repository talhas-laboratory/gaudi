-- task: TASK-M1-001
-- description: Index schema-version application times for deterministic inspection
-- up
CREATE INDEX schema_versions_applied_at_idx ON schema_versions(applied_at);
-- down
DROP INDEX schema_versions_applied_at_idx;
