-- task: TASK-M1-002
-- description: Add tenant-scoped identity and workspace records
-- up
CREATE TABLE tenants (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(name) > 0),
  status TEXT NOT NULL CHECK (length(status) > 0),
  created_at TEXT NOT NULL
);

CREATE TABLE workspaces (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (length(name) > 0),
  status TEXT NOT NULL CHECK (status IN ('provisioning', 'active', 'suspended', 'archived')),
  revision INTEGER NOT NULL CHECK (revision >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
);

CREATE TABLE actors (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (length(kind) > 0),
  external_ref TEXT,
  status TEXT NOT NULL CHECK (length(status) > 0),
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, external_ref),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
);

CREATE TABLE roles (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (length(name) > 0),
  version INTEGER NOT NULL CHECK (version >= 1),
  status TEXT NOT NULL CHECK (length(status) > 0),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, name, version),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
);

CREATE TABLE role_assignments (
  id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  valid_from TEXT NOT NULL,
  expires_at TEXT,
  revoked_at TEXT,
  UNIQUE (tenant_id, id),
  CHECK (expires_at IS NULL OR expires_at >= valid_from),
  CHECK (revoked_at IS NULL OR revoked_at >= valid_from),
  FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, actor_id) REFERENCES actors(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, role_id) REFERENCES roles(tenant_id, id) ON DELETE RESTRICT
);

CREATE INDEX workspaces_tenant_id_idx ON workspaces(tenant_id);
CREATE INDEX actors_tenant_id_idx ON actors(tenant_id);
CREATE INDEX roles_tenant_id_idx ON roles(tenant_id);
CREATE INDEX role_assignments_scope_idx
  ON role_assignments(tenant_id, workspace_id, actor_id, role_id);
-- down
DROP TABLE role_assignments;
DROP TABLE roles;
DROP TABLE actors;
DROP TABLE workspaces;
DROP TABLE tenants;
