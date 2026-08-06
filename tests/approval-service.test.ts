import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import type { ActorId, GaudiId, TenantId, UtcTimestamp, WorkspaceId } from '@gaudi/contracts';
import {
  ApprovalRequiredError,
  ApprovalService,
  ApprovalTransitionError,
  type ApprovalAuthorizationRequest,
  type ApprovalClock,
  type ApprovalTarget,
  type AuthorizationDecision,
} from '@gaudi/kernel';
import {
  createSqliteConnection,
  loadSqliteMigrations,
  SqliteApprovalRepository,
  SqliteIdentityRepository,
  SqliteMigrationRunner,
} from '@gaudi/persistence-sqlite';

const temporaryDirectories: string[] = [];
const migrationsPath = path.resolve(process.cwd(), 'migrations', 'sqlite');
const tenantId = 'ten_00000001' as TenantId;
const otherTenantId = 'ten_00000002' as TenantId;
const workspaceId = 'wsp_00000001' as WorkspaceId;
const otherWorkspaceId = 'wsp_00000002' as WorkspaceId;
const approverActorId = 'act_00000001' as ActorId;
const revokerActorId = 'act_00000002' as ActorId;
const otherTenantActorId = 'act_00000003' as ActorId;
const targetId = 'mis_00000001' as GaudiId;
const evidenceId = 'art_00000001' as GaudiId;
const replacementEvidenceId = 'art_00000002' as GaudiId;
const createdAt = '2026-08-05T00:00:00.000Z' as UtcTimestamp;
const expiry = '2026-08-05T02:00:00.000Z' as UtcTimestamp;
const afterExpiry = '2026-08-05T02:00:00.000Z' as UtcTimestamp;

const allowDecision: AuthorizationDecision = {
  decision: 'ALLOW',
  ruleIds: ['test.allow'],
  reasons: ['deterministic test authorizer'],
  evaluatorVersion: 'test-v1',
  policySnapshotId: null,
};

const denyDecision: AuthorizationDecision = {
  decision: 'DENY',
  ruleIds: ['test.deny'],
  reasons: ['deterministic test denial'],
  evaluatorVersion: 'test-v1',
  policySnapshotId: null,
};

class FixedClock implements ApprovalClock {
  current: UtcTimestamp = createdAt;

  now(): UtcTimestamp {
    return this.current;
  }
}

class FakeAuthorizer {
  decision: AuthorizationDecision = allowDecision;
  readonly requests: ApprovalAuthorizationRequest[] = [];

  async authorize(request: ApprovalAuthorizationRequest): Promise<AuthorizationDecision> {
    this.requests.push(request);
    return this.decision;
  }
}

async function createFixture(): Promise<{
  close(): Promise<void>;
  identity: SqliteIdentityRepository;
  approvals: SqliteApprovalRepository;
  service: ApprovalService;
  authorizer: FakeAuthorizer;
  clock: FixedClock;
}> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gaudi-approval-'));
  temporaryDirectories.push(directory);
  const connection = createSqliteConnection({ filename: path.join(directory, 'gaudi.sqlite') });
  const migrations = await loadSqliteMigrations(migrationsPath);
  await new SqliteMigrationRunner(connection.db, migrations).migrateToLatest();
  const identity = new SqliteIdentityRepository(connection.db);
  const approvals = new SqliteApprovalRepository(connection.db);
  const authorizer = new FakeAuthorizer();
  const clock = new FixedClock();
  await identity.createTenant({
    id: tenantId,
    name: 'Tenant',
    status: 'active',
    createdAt,
  });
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
  await identity.createActor(otherTenantId, {
    id: otherTenantActorId,
    kind: 'human',
    externalRef: null,
    status: 'active',
    createdAt,
  });
  for (const [id, kind] of [
    [approverActorId, 'human'],
    [revokerActorId, 'human'],
  ] as const) {
    await identity.createActor(tenantId, {
      id,
      kind,
      externalRef: null,
      status: 'active',
      createdAt,
    });
  }
  return {
    close: connection.close,
    identity,
    approvals,
    service: new ApprovalService({ repository: approvals, authorizer, clock }),
    authorizer,
    clock,
  };
}

function input(
  overrides: Partial<{
    id: GaudiId;
    targetRevision: number;
    approverActorId: ActorId;
    expiresAt: UtcTimestamp | null;
    evidenceArtifactId: GaudiId | null;
  }> = {},
) {
  return {
    id: 'apr_00000001' as GaudiId,
    workspaceId,
    targetType: 'mission-proposal',
    targetId,
    targetRevision: 1,
    approverActorId,
    expiresAt: expiry,
    evidenceArtifactId: evidenceId,
    createdAt,
    ...overrides,
  };
}

function target(overrides: Partial<ApprovalTarget> = {}): ApprovalTarget {
  return {
    tenantId,
    workspaceId,
    targetType: 'mission-proposal',
    targetId,
    targetRevision: 1,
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

describe('approval service', () => {
  it('stores an exact scoped pending target and allows one authorized decision', async () => {
    const fixture = await createFixture();
    try {
      const pending = await fixture.service.createPending(tenantId, input());
      expect(pending).toMatchObject({
        tenantId,
        workspaceId,
        targetType: 'mission-proposal',
        targetId,
        targetRevision: 1,
        approverActorId,
        decision: 'pending',
        expiresAt: expiry,
        evidenceArtifactId: evidenceId,
        createdAt,
        updatedAt: createdAt,
      });
      expect(fixture.authorizer.requests[0]).toMatchObject({
        operation: 'create',
        actorId: approverActorId,
      });

      const approved = await fixture.service.decide(
        tenantId,
        pending.id,
        approverActorId,
        'approved',
      );
      expect(approved).toMatchObject({
        decision: 'approved',
        targetRevision: 1,
        evidenceArtifactId: evidenceId,
      });
      await expect(fixture.service.requireApplicable(target())).resolves.toMatchObject({
        id: pending.id,
        decision: 'approved',
      });
      await expect(
        fixture.service.findApplicable(target({ targetRevision: 2 })),
      ).resolves.toBeNull();
      await expect(
        fixture.service.requireApplicable(target({ targetRevision: 2 })),
      ).rejects.toBeInstanceOf(ApprovalRequiredError);

      const current = await fixture.service.getApproval(tenantId, pending.id);
      expect(current).toMatchObject({
        targetId,
        targetRevision: 1,
        evidenceArtifactId: evidenceId,
      });
    } finally {
      await fixture.close();
    }
  });

  it('denies unauthorized creation and leaves no partial approval row', async () => {
    const fixture = await createFixture();
    try {
      fixture.authorizer.decision = denyDecision;
      await expect(fixture.service.createPending(tenantId, input())).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      await expect(fixture.approvals.get(tenantId, 'apr_00000001' as GaudiId)).resolves.toBeNull();
    } finally {
      await fixture.close();
    }
  });

  it('requires the bound approver, and denied decisions do not transition pending state', async () => {
    const fixture = await createFixture();
    try {
      const pending = await fixture.service.createPending(tenantId, input());
      await expect(
        fixture.service.decide(tenantId, pending.id, revokerActorId, 'approved'),
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(await fixture.service.getApproval(tenantId, pending.id)).toMatchObject({
        decision: 'pending',
      });

      fixture.authorizer.decision = denyDecision;
      await expect(
        fixture.service.decide(tenantId, pending.id, approverActorId, 'approved'),
      ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(await fixture.service.getApproval(tenantId, pending.id)).toMatchObject({
        decision: 'pending',
      });
    } finally {
      await fixture.close();
    }
  });

  it('enforces one transition and preserves an existing evidence reference', async () => {
    const fixture = await createFixture();
    try {
      const pending = await fixture.service.createPending(
        tenantId,
        input({ evidenceArtifactId: null }),
      );
      const approved = await fixture.service.decide(
        tenantId,
        pending.id,
        approverActorId,
        'approved',
        evidenceId,
      );
      expect(approved.evidenceArtifactId).toBe(evidenceId);
      await expect(
        fixture.service.decide(tenantId, pending.id, approverActorId, 'rejected'),
      ).rejects.toBeInstanceOf(ApprovalTransitionError);
      await expect(
        fixture.service.revoke(tenantId, pending.id, revokerActorId),
      ).resolves.toMatchObject({ decision: 'revoked', evidenceArtifactId: evidenceId });
      await expect(
        fixture.service.revoke(tenantId, pending.id, revokerActorId),
      ).rejects.toMatchObject({
        code: 'ILLEGAL_TRANSITION',
      });
      await expect(fixture.service.findApplicable(target())).resolves.toBeNull();
    } finally {
      await fixture.close();
    }
  });

  it('materializes expiry at the boundary and never applies an expired approval', async () => {
    const fixture = await createFixture();
    try {
      const pending = await fixture.service.createPending(tenantId, input());
      fixture.clock.current = afterExpiry;
      await expect(fixture.service.getApproval(tenantId, pending.id)).resolves.toMatchObject({
        decision: 'expired',
      });
      await expect(
        fixture.service.decide(tenantId, pending.id, approverActorId, 'approved'),
      ).rejects.toMatchObject({ code: 'ILLEGAL_TRANSITION' });
      await expect(fixture.service.findApplicable(target())).resolves.toBeNull();
    } finally {
      await fixture.close();
    }
  });

  it('rejects cross-tenant workspace or approver references and scopes reads exactly', async () => {
    const fixture = await createFixture();
    try {
      await expect(
        fixture.approvals.createPending(
          tenantId,
          input({ id: 'apr_00000002' as GaudiId, targetRevision: 2 }),
        ),
      ).resolves.toMatchObject({ tenantId, workspaceId });
      await expect(
        fixture.approvals.createPending(tenantId, {
          ...input({ id: 'apr_00000003' as GaudiId }),
          workspaceId: otherWorkspaceId,
        }),
      ).rejects.toMatchObject({ code: 'TENANT_SCOPE_VIOLATION' });
      await expect(
        fixture.approvals.createPending(tenantId, {
          ...input({ id: 'apr_00000004' as GaudiId }),
          approverActorId: otherTenantActorId,
        }),
      ).rejects.toMatchObject({ code: 'TENANT_SCOPE_VIOLATION' });
      await expect(
        fixture.service.findApplicable({
          ...target(),
          tenantId: otherTenantId,
          workspaceId: otherWorkspaceId,
        }),
      ).resolves.toBeNull();
      await expect(
        fixture.service.findApplicable(target({ targetId: 'mis_00000002' as GaudiId })),
      ).resolves.toBeNull();
    } finally {
      await fixture.close();
    }
  });

  it('rejects replacing an evidence reference during a decision', async () => {
    const fixture = await createFixture();
    try {
      const pending = await fixture.service.createPending(tenantId, input());
      await expect(
        fixture.service.decide(
          tenantId,
          pending.id,
          approverActorId,
          'approved',
          replacementEvidenceId,
        ),
      ).rejects.toMatchObject({ code: 'ILLEGAL_TRANSITION' });
      await expect(fixture.service.getApproval(tenantId, pending.id)).resolves.toMatchObject({
        decision: 'pending',
        evidenceArtifactId: evidenceId,
      });
    } finally {
      await fixture.close();
    }
  });
});
