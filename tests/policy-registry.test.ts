import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import type { ActorId, GaudiId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';
import {
  PolicyRegistry,
  type AuthorizationDecision,
  type PolicyDefinition,
  type PolicyOverrideAuthorizationRequest,
  type PolicyOverrideRecord,
  type PolicyTighteningEvaluator,
  type PolicyTighteningResult,
} from '@gaudi/kernel';
import {
  createSqliteConnection,
  loadSqliteMigrations,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
  SqlitePolicyRepository,
} from '@gaudi/persistence-sqlite';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');
const tenantId = 'ten_00000001' as TenantId;
const otherTenantId = 'ten_00000002' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const otherWorkspaceId = 'wsp_00000002' as WorkspaceId;
const actorId = 'act_00000001' as ActorId;
const createdAt = '2026-08-05T00:00:00.000Z' as UtcTimestamp;
const assembledAt = '2026-08-05T01:00:00.000Z' as UtcTimestamp;
const overrideExpiry = '2026-08-05T02:00:00.000Z' as UtcTimestamp;

type ConstraintBody = Readonly<{ constraints: readonly string[] }>;

const allowDecision: AuthorizationDecision = {
  decision: 'ALLOW',
  ruleIds: ['test.policy-override'],
  reasons: ['deterministic test authorizer'],
  evaluatorVersion: 'test-policy-v1',
  policySnapshotId: null,
};

const denyDecision: AuthorizationDecision = {
  decision: 'DENY',
  ruleIds: ['test.policy-deny'],
  reasons: ['deterministic test denial'],
  evaluatorVersion: 'test-policy-v1',
  policySnapshotId: null,
};

function body(constraints: readonly string[]): ConstraintBody {
  return { constraints };
}

function constraints(definition: PolicyDefinition): readonly string[] {
  const value = definition.body.constraints;
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new Error('Test policy body is malformed');
  }
  return value;
}

class ConstraintTighteningEvaluator implements PolicyTighteningEvaluator {
  compare(broader: PolicyDefinition, narrower: PolicyDefinition): PolicyTighteningResult {
    const broaderConstraints = new Set(constraints(broader));
    const narrowerConstraints = new Set(constraints(narrower));
    if (
      broaderConstraints.size === narrowerConstraints.size &&
      [...broaderConstraints].every((constraint) => narrowerConstraints.has(constraint))
    ) {
      return {
        relation: 'equal',
        reasons: ['constraint sets are equal'],
        evaluatorVersion: 'test-constraint-v1',
      };
    }
    if ([...broaderConstraints].every((constraint) => narrowerConstraints.has(constraint))) {
      return {
        relation: 'tightens',
        reasons: ['workspace adds constraints without removing tenant constraints'],
        evaluatorVersion: 'test-constraint-v1',
      };
    }
    if ([...narrowerConstraints].every((constraint) => broaderConstraints.has(constraint))) {
      return {
        relation: 'loosens',
        reasons: ['workspace removes a tenant constraint'],
        evaluatorVersion: 'test-constraint-v1',
      };
    }
    return {
      relation: 'incomparable',
      reasons: ['constraint sets conflict'],
      evaluatorVersion: 'test-constraint-v1',
    };
  }
}

class FakeOverrideAuthorizer {
  decision: AuthorizationDecision = allowDecision;
  readonly requests: PolicyOverrideAuthorizationRequest[] = [];

  async authorize(request: PolicyOverrideAuthorizationRequest): Promise<AuthorizationDecision> {
    this.requests.push(request);
    return this.decision;
  }
}

async function createFixture(): Promise<{
  close(): Promise<void>;
  db: ReturnType<typeof createSqliteConnection>['db'];
  identity: SqliteIdentityRepository;
  repository: SqlitePolicyRepository;
  registry: PolicyRegistry;
  authorizer: FakeOverrideAuthorizer;
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-policy-'));
  temporaryDirectories.push(directory);
  const connection = createSqliteConnection({ filename: path.join(directory, 'gaudi.sqlite') });
  const migrations = await loadSqliteMigrations(migrationsPath);
  await new SqliteMigrationRunner(connection.db, migrations).migrateToLatest();
  const identity = new SqliteIdentityRepository(connection.db);
  const repository = new SqlitePolicyRepository(connection.db);
  const authorizer = new FakeOverrideAuthorizer();
  await identity.createTenant({ id: tenantId, name: 'Tenant', status: 'active', createdAt });
  await identity.createTenant({
    id: otherTenantId,
    name: 'Other tenant',
    status: 'active',
    createdAt,
  });
  await identity.createWorkspace(tenantId, {
    id: workspaceId,
    name: 'Workspace',
    status: 'active',
    createdAt,
  });
  await identity.createWorkspace(otherTenantId, {
    id: otherWorkspaceId,
    name: 'Other workspace',
    status: 'active',
    createdAt,
  });
  await identity.createActor(tenantId, {
    id: actorId,
    kind: 'human',
    externalRef: null,
    status: 'active',
    createdAt,
  });
  return {
    close: connection.close,
    db: connection.db,
    identity,
    repository,
    registry: new PolicyRegistry({
      repository,
      tighteningEvaluator: new ConstraintTighteningEvaluator(),
      overrideAuthorizer: authorizer,
    }),
    authorizer,
  };
}

function definitionInput(
  overrides: Partial<{
    id: GaudiId;
    scopeType: 'tenant' | 'workspace';
    scopeId: TenantId | WorkspaceId;
    policyType: string;
    version: number;
    body: ConstraintBody;
    status: 'draft' | 'active' | 'superseded' | 'retired';
  }> = {},
) {
  return {
    id: 'pol_00000001' as GaudiId,
    scopeType: 'tenant' as const,
    scopeId: tenantId,
    policyType: 'execution',
    version: 1,
    body: body(['base']),
    status: 'active' as const,
    createdAt,
    ...overrides,
  };
}

function override(overrides: Partial<PolicyOverrideRecord> = {}): PolicyOverrideRecord {
  return {
    id: 'ovr_00000001' as GaudiId,
    tenantId,
    workspaceId,
    policyType: 'execution',
    broaderDefinitionId: 'pol_00000001' as GaudiId,
    narrowerDefinitionId: 'pol_00000003' as GaudiId,
    approverActorId: actorId,
    rationale: 'Documented workspace exception for the test fixture',
    expiresAt: overrideExpiry,
    evidenceArtifactId: 'art_00000001' as GaudiId,
    createdAt,
    ...overrides,
  };
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe('policy registry and snapshots', () => {
  it('stores immutable versioned definitions and selects the highest active version', async () => {
    const fixture = await createFixture();
    try {
      const first = await fixture.registry.registerDefinition(tenantId, definitionInput());
      const second = await fixture.registry.registerDefinition(
        tenantId,
        definitionInput({
          id: 'pol_00000002' as GaudiId,
          version: 2,
          body: body(['base', 'secure']),
        }),
      );
      await fixture.registry.registerDefinition(
        tenantId,
        definitionInput({
          id: 'pol_00000004' as GaudiId,
          version: 3,
          status: 'draft',
          body: body(['base', 'secure', 'draft-only']),
        }),
      );
      const workspace = await fixture.registry.registerDefinition(
        tenantId,
        definitionInput({
          id: 'pol_00000003' as GaudiId,
          scopeType: 'workspace',
          scopeId: workspaceId,
          body: body(['base', 'secure', 'workspace']),
        }),
      );
      expect(first.contentHash).not.toBe(second.contentHash);
      expect(await fixture.registry.loadDefinition(tenantId, second.id)).toMatchObject({
        version: 2,
        status: 'active',
      });
      const snapshot = await fixture.registry.assembleSnapshot(tenantId, workspaceId, {
        id: 'snp_00000001' as GaudiId,
        assembledAt,
      });
      expect(snapshot.items).toEqual([
        {
          policyDefinitionId: second.id,
          policyType: 'execution',
          precedence: 0,
          overrideId: null,
        },
        {
          policyDefinitionId: workspace.id,
          policyType: 'execution',
          precedence: 1,
          overrideId: null,
        },
      ]);
      await expect(fixture.registry.getSnapshot(tenantId, snapshot.id)).resolves.toMatchObject({
        contentHash: snapshot.contentHash,
        items: snapshot.items,
        overrides: [],
      });
      await expect(
        fixture.db
          .updateTable('policy_snapshots')
          .set({ content_hash: 'changed' })
          .where('id', '=', snapshot.id)
          .execute(),
      ).rejects.toThrow(/immutable/);
      await expect(
        fixture.registry.registerDefinition(
          tenantId,
          definitionInput({ id: 'pol_00000005' as GaudiId }),
        ),
      ).rejects.toMatchObject({ code: 'CONFLICTED' });
      await expect(
        fixture.db
          .updateTable('policy_definitions')
          .set({ status: 'retired' })
          .where('id', '=', first.id)
          .execute(),
      ).rejects.toThrow(/immutable/);
    } finally {
      await fixture.close();
    }
  });

  it('blocks a workspace loosening without an exact authorized override', async () => {
    const fixture = await createFixture();
    try {
      const broader = await fixture.registry.registerDefinition(tenantId, definitionInput());
      const narrower = await fixture.registry.registerDefinition(
        tenantId,
        definitionInput({
          id: 'pol_00000003' as GaudiId,
          scopeType: 'workspace',
          scopeId: workspaceId,
          body: body(['different']),
        }),
      );
      await expect(
        fixture.registry.assembleSnapshot(tenantId, workspaceId, {
          id: 'snp_00000001' as GaudiId,
          assembledAt,
        }),
      ).rejects.toMatchObject({ code: 'POLICY_BLOCKED' });
      await expect(
        fixture.repository.getSnapshot(tenantId, 'snp_00000001' as GaudiId),
      ).resolves.toBeNull();
      expect(broader.id).not.toBe(narrower.id);
    } finally {
      await fixture.close();
    }
  });

  it('persists an exact authorized override and rejects denied or expired overrides', async () => {
    const fixture = await createFixture();
    try {
      const broader = await fixture.registry.registerDefinition(tenantId, definitionInput());
      const narrower = await fixture.registry.registerDefinition(
        tenantId,
        definitionInput({
          id: 'pol_00000003' as GaudiId,
          scopeType: 'workspace',
          scopeId: workspaceId,
          body: body(['different']),
        }),
      );
      const validOverride = override({
        broaderDefinitionId: broader.id,
        narrowerDefinitionId: narrower.id,
      });
      const snapshot = await fixture.registry.assembleSnapshot(tenantId, workspaceId, {
        id: 'snp_00000002' as GaudiId,
        assembledAt,
        overrides: [validOverride],
      });
      expect(snapshot.overrides).toEqual([validOverride]);
      expect(snapshot.items.find((item) => item.precedence === 1)?.overrideId).toBe(
        validOverride.id,
      );
      expect(fixture.authorizer.requests[0]).toMatchObject({
        operation: 'policy.override',
        actorId,
      });
      await expect(fixture.registry.getSnapshot(tenantId, snapshot.id)).resolves.toMatchObject({
        overrides: [validOverride],
      });

      fixture.authorizer.decision = denyDecision;
      await expect(
        fixture.registry.assembleSnapshot(tenantId, workspaceId, {
          id: 'snp_00000003' as GaudiId,
          assembledAt,
          overrides: [
            override({
              id: 'ovr_00000002' as GaudiId,
              broaderDefinitionId: broader.id,
              narrowerDefinitionId: narrower.id,
            }),
          ],
        }),
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      await expect(
        fixture.repository.getSnapshot(tenantId, 'snp_00000003' as GaudiId),
      ).resolves.toBeNull();

      fixture.authorizer.decision = allowDecision;
      await expect(
        fixture.registry.assembleSnapshot(tenantId, workspaceId, {
          id: 'snp_00000004' as GaudiId,
          assembledAt,
          overrides: [
            override({
              id: 'ovr_00000003' as GaudiId,
              broaderDefinitionId: broader.id,
              narrowerDefinitionId: narrower.id,
              expiresAt: assembledAt,
            }),
          ],
        }),
      ).rejects.toMatchObject({ code: 'POLICY_BLOCKED' });
      await expect(
        fixture.repository.getSnapshot(tenantId, 'snp_00000004' as GaudiId),
      ).resolves.toBeNull();
    } finally {
      await fixture.close();
    }
  });

  it('rejects cross-tenant scopes and rolls back a failed snapshot transaction', async () => {
    const fixture = await createFixture();
    try {
      await expect(
        fixture.registry.registerDefinition(
          tenantId,
          definitionInput({ id: 'pol_00000009' as GaudiId, scopeId: otherTenantId }),
        ),
      ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
      await expect(
        fixture.registry.registerDefinition(
          tenantId,
          definitionInput({
            id: 'pol_00000010' as GaudiId,
            scopeType: 'workspace',
            scopeId: otherWorkspaceId,
          }),
        ),
      ).rejects.toMatchObject({ code: 'TENANT_SCOPE_VIOLATION' });

      const broader = await fixture.registry.registerDefinition(tenantId, definitionInput());
      const narrower = await fixture.registry.registerDefinition(
        tenantId,
        definitionInput({
          id: 'pol_00000003' as GaudiId,
          scopeType: 'workspace',
          scopeId: workspaceId,
          body: body(['different']),
        }),
      );
      const failedOverride = override({
        broaderDefinitionId: broader.id,
        narrowerDefinitionId: narrower.id,
      });
      await expect(
        fixture.repository.createSnapshot({
          id: 'snp_00000005' as GaudiId,
          tenantId,
          workspaceId,
          assembledAt,
          contentHash: 'invalid-but-present',
          overrides: [failedOverride],
          items: [
            {
              policyDefinitionId: narrower.id,
              policyType: 'wrong-type',
              precedence: 1,
              overrideId: failedOverride.id,
            },
          ],
        }),
      ).rejects.toMatchObject({ code: 'TENANT_SCOPE_VIOLATION' });
      await expect(
        fixture.repository.getSnapshot(tenantId, 'snp_00000005' as GaudiId),
      ).resolves.toBeNull();
      await expect(
        fixture.db
          .selectFrom('policy_overrides')
          .selectAll()
          .where('id', '=', failedOverride.id)
          .execute(),
      ).resolves.toHaveLength(0);
    } finally {
      await fixture.close();
    }
  });
});
