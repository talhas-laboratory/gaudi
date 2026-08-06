import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import swagger from '@fastify/swagger';
import { Type } from '@sinclair/typebox';
import {
  checkSchema,
  CommandEnvelopeSchema,
  CorrelationIdSchema,
  ErrorEnvelopeSchema,
  EventEnvelopeSchema,
  CommandIdSchema,
  ActorIdSchema,
  type GaudiId,
  GaudiIdSchema,
  TenantIdSchema,
  UtcTimestampSchema,
  WorkspaceIdSchema,
  type CommandEnvelope,
  type CommandId,
  type CorrelationId,
  type ErrorCode,
  type ErrorEnvelope,
} from '@gaudi/contracts';
import {
  CommandBusError,
  CommandValidationError,
  type CommandExecutionResult,
  type CommandReceipt,
  type KernelApplication,
  type KernelQueryScope,
  type WorkspaceRecord,
} from '@gaudi/kernel';

const JsonObjectSchema = Type.Object({}, { additionalProperties: true });
const CommandRequestSchema = CommandEnvelopeSchema(JsonObjectSchema);
const CommandResponseSchema = Type.Object(
  {
    status: Type.Literal('committed'),
    commandId: CommandIdSchema,
    commandType: Type.String({ minLength: 1 }),
    tenantId: TenantIdSchema,
    workspaceId: WorkspaceIdSchema,
    actorId: ActorIdSchema,
    correlationId: CorrelationIdSchema,
    causationId: Type.Union([GaudiIdSchema, Type.Null()]),
    policySnapshotId: Type.Optional(Type.Union([GaudiIdSchema, Type.Null()])),
    target: Type.Union([
      Type.Object(
        {
          aggregateType: Type.String({ minLength: 1 }),
          aggregateId: GaudiIdSchema,
          revision: Type.Integer({ minimum: 1 }),
        },
        { additionalProperties: false },
      ),
      Type.Null(),
    ]),
    committedAt: UtcTimestampSchema,
    data: Type.Unknown(),
  },
  {
    $id: 'gaudi://api/responses/command-result',
    title: 'Committed command result',
    additionalProperties: false,
    'x-gaudi-schema-version': 1,
  },
);
const WorkspaceResponseSchema = Type.Object(
  {
    id: WorkspaceIdSchema,
    tenantId: TenantIdSchema,
    name: Type.String({ minLength: 1 }),
    status: Type.Union([
      Type.Literal('provisioning'),
      Type.Literal('active'),
      Type.Literal('suspended'),
      Type.Literal('archived'),
    ]),
    revision: Type.Integer({ minimum: 1 }),
    createdAt: UtcTimestampSchema,
    updatedAt: UtcTimestampSchema,
  },
  {
    $id: 'gaudi://api/responses/workspace',
    title: 'Workspace response',
    additionalProperties: false,
    'x-gaudi-schema-version': 1,
  },
);
const CommandReceiptResponseSchema = Type.Object(
  {
    id: GaudiIdSchema,
    tenantId: TenantIdSchema,
    workspaceId: WorkspaceIdSchema,
    idempotencyKey: Type.String({ minLength: 1 }),
    commandType: Type.String({ minLength: 1 }),
    payloadHash: Type.String({ minLength: 1 }),
    result: CommandResponseSchema,
    status: Type.Literal('committed'),
    createdAt: UtcTimestampSchema,
  },
  {
    $id: 'gaudi://api/responses/command-receipt',
    title: 'Command receipt response',
    additionalProperties: false,
    'x-gaudi-schema-version': 1,
  },
);
const EventResponseSchema = EventEnvelopeSchema(JsonObjectSchema);
const EventListResponseSchema = Type.Array(EventResponseSchema);
const TenantQuerySchema = Type.Object(
  {
    tenantId: TenantIdSchema,
  },
  { additionalProperties: false },
);
const EventQuerySchema = Type.Object(
  {
    tenantId: TenantIdSchema,
    workspaceId: WorkspaceIdSchema,
    after: Type.Optional(GaudiIdSchema),
  },
  { additionalProperties: false },
);
const WorkspaceParamsSchema = Type.Object(
  {
    workspaceId: WorkspaceIdSchema,
  },
  { additionalProperties: false },
);
const CommandParamsSchema = Type.Object(
  {
    commandId: CommandIdSchema,
  },
  { additionalProperties: false },
);
const AuditParamsSchema = Type.Object(
  {
    workspaceId: WorkspaceIdSchema,
    aggregateType: Type.String({
      minLength: 1,
      maxLength: 128,
      pattern: '^[A-Za-z][A-Za-z0-9._:-]{0,127}$',
    }),
    aggregateId: GaudiIdSchema,
  },
  { additionalProperties: false },
);
const AuditQuerySchema = Type.Object(
  {
    tenantId: TenantIdSchema,
  },
  { additionalProperties: false },
);
const AuditCausationNodeSchema = Type.Object(
  {
    id: Type.String({ minLength: 1 }),
    kind: Type.Union([Type.Literal('command_receipt'), Type.Literal('event')]),
    recordType: Type.String({ minLength: 1 }),
    aggregateType: Type.Union([Type.String({ minLength: 1 }), Type.Null()]),
    aggregateId: Type.Union([GaudiIdSchema, Type.Null()]),
    aggregateRevision: Type.Union([Type.Integer({ minimum: 1 }), Type.Null()]),
    occurredAt: UtcTimestampSchema,
    correlationId: Type.String({ minLength: 1 }),
    causationId: Type.Union([GaudiIdSchema, Type.Null()]),
  },
  { additionalProperties: false },
);
const AuditResponseSchema = Type.Object(
  {
    scope: Type.Object(
      { tenantId: TenantIdSchema, workspaceId: WorkspaceIdSchema },
      { additionalProperties: false },
    ),
    aggregate: Type.Object(
      { aggregateType: Type.String({ minLength: 1 }), aggregateId: GaudiIdSchema },
      { additionalProperties: false },
    ),
    commandReceipts: Type.Array(CommandReceiptResponseSchema),
    revisions: Type.Array(
      Type.Object(
        {
          revision: Type.Integer({ minimum: 1 }),
          commandIds: Type.Array(Type.String({ minLength: 1 })),
          eventIds: Type.Array(Type.String({ minLength: 1 })),
        },
        { additionalProperties: false },
      ),
    ),
    events: EventListResponseSchema,
    policySnapshots: Type.Array(Type.Unknown()),
    approvals: Type.Array(Type.Unknown()),
    causationChain: Type.Array(
      Type.Object(
        {
          seedId: Type.String({ minLength: 1 }),
          nodes: Type.Array(AuditCausationNodeSchema),
          complete: Type.Boolean(),
        },
        { additionalProperties: false },
      ),
    ),
    findings: Type.Array(
      Type.Object(
        {
          code: Type.String({ minLength: 1 }),
          subjectId: Type.Union([Type.String({ minLength: 1 }), Type.Null()]),
          relatedId: Type.Union([Type.String({ minLength: 1 }), Type.Null()]),
          revision: Type.Union([Type.Integer({ minimum: 1 }), Type.Null()]),
          message: Type.String({ minLength: 1 }),
        },
        { additionalProperties: false },
      ),
    ),
  },
  {
    $id: 'gaudi://api/responses/audit-reconstruction',
    title: 'Deterministic aggregate audit reconstruction',
    additionalProperties: false,
    'x-gaudi-schema-version': 1,
  },
);

/**
 * Fastify's AJV instance uses a different draft configuration from the
 * canonical contract schemas. The API keeps the canonical schemas for the
 * explicit handler validation below, while route schemas are a metadata-free
 * projection for Fastify's request/response compiler. The contract schemas
 * currently inline their reusable TypeBox primitives, so removing nested
 * `$id` values also prevents duplicate AJV registrations.
 */
function withoutSchemaUris<T>(schema: T): T {
  const visit = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(visit);
    if (value === null || typeof value !== 'object') return value;
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      if (
        key !== '$schema' &&
        key !== '$id' &&
        key !== 'x-gaudi-schema-version' &&
        key !== 'format'
      ) {
        result[key] = visit(child);
      }
    }
    return result;
  };
  return visit(schema) as T;
}

const FastifyCommandRequestSchema = withoutSchemaUris(CommandRequestSchema);
const FastifyCommandResponseSchema = withoutSchemaUris(CommandResponseSchema);
const FastifyWorkspaceResponseSchema = withoutSchemaUris(WorkspaceResponseSchema);
const FastifyCommandReceiptResponseSchema = withoutSchemaUris(CommandReceiptResponseSchema);
const FastifyEventListResponseSchema = withoutSchemaUris(EventListResponseSchema);
const FastifyErrorEnvelopeSchema = withoutSchemaUris(ErrorEnvelopeSchema);
const FastifyTenantQuerySchema = withoutSchemaUris(TenantQuerySchema);
const FastifyEventQuerySchema = withoutSchemaUris(EventQuerySchema);
const FastifyWorkspaceParamsSchema = withoutSchemaUris(WorkspaceParamsSchema);
const FastifyCommandParamsSchema = withoutSchemaUris(CommandParamsSchema);
const FastifyAuditParamsSchema = withoutSchemaUris(AuditParamsSchema);
const FastifyAuditQuerySchema = withoutSchemaUris(AuditQuerySchema);
const FastifyAuditResponseSchema = withoutSchemaUris(AuditResponseSchema);

export interface CorrelationIdGenerator {
  next(): CorrelationId;
}

export interface ApiDependencies {
  readonly application: KernelApplication;
  readonly correlationIds?: CorrelationIdGenerator;
  readonly logger?: boolean;
}

class RandomCorrelationIdGenerator implements CorrelationIdGenerator {
  next(): CorrelationId {
    const random = crypto.randomUUID().replaceAll('-', '');
    return `cor_${random}` as CorrelationId;
  }
}

function bodyCorrelationId(body: unknown): CorrelationId | null {
  if (
    body !== null &&
    typeof body === 'object' &&
    !Array.isArray(body) &&
    'correlationId' in body &&
    checkSchema(CorrelationIdSchema, body.correlationId)
  ) {
    return body.correlationId;
  }
  return null;
}

function errorStatus(code: ErrorCode): number {
  switch (code) {
    case 'UNAUTHENTICATED':
      return 401;
    case 'UNAUTHORIZED':
    case 'TENANT_SCOPE_VIOLATION':
      return 403;
    case 'NOT_FOUND':
      return 404;
    case 'IDEMPOTENCY_CONFLICT':
    case 'STALE_REVISION':
    case 'ILLEGAL_TRANSITION':
    case 'APPROVAL_REQUIRED':
    case 'POLICY_BLOCKED':
    case 'CONFLICTED':
      return 409;
    case 'CAPABILITY_UNAVAILABLE':
      return 501;
    case 'RUN_INTERRUPTED':
      return 409;
    default:
      return 400;
  }
}

function errorEnvelope(error: unknown, correlationId: CorrelationId): ErrorEnvelope {
  if (error instanceof CommandBusError) {
    return {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
      correlationId,
      ...(error.details ? { details: error.details } : {}),
    };
  }
  return {
    code: 'VALIDATION_FAILED',
    message: 'Request could not be processed',
    retryable: false,
    correlationId,
  };
}

function sendError(reply: FastifyReply, error: unknown, correlationId: CorrelationId): void {
  const envelope = errorEnvelope(error, correlationId);
  reply.code(error instanceof CommandBusError ? errorStatus(envelope.code) : 400).send(envelope);
}

function commandFromBody(body: unknown): CommandEnvelope<unknown> {
  if (!checkSchema(CommandRequestSchema, body)) {
    throw new CommandValidationError('Request body is not a valid command envelope');
  }
  return body as CommandEnvelope<unknown>;
}

function assertExpectedCommand(command: CommandEnvelope<unknown>, expected: string): void {
  if (command.commandType !== expected) {
    throw new CommandValidationError(`Route requires command type ${expected}`, {
      expectedCommandType: expected,
      actualCommandType: command.commandType,
    });
  }
}

function assertRouteWorkspace(command: CommandEnvelope<unknown>, request: FastifyRequest): void {
  const params = request.params;
  if (
    params === null ||
    typeof params !== 'object' ||
    Array.isArray(params) ||
    !('workspaceId' in params) ||
    typeof params.workspaceId !== 'string'
  ) {
    return;
  }
  if (command.workspaceId !== params.workspaceId) {
    throw new CommandBusError(
      'TENANT_SCOPE_VIOLATION',
      'Command workspace does not match the route workspace',
      {
        details: {
          routeWorkspaceId: params.workspaceId,
          commandWorkspaceId: command.workspaceId,
        },
      },
    );
  }
}

function queryScope(query: { tenantId: string; workspaceId: string }): KernelQueryScope {
  return {
    tenantId: query.tenantId as KernelQueryScope['tenantId'],
    workspaceId: query.workspaceId as KernelQueryScope['workspaceId'],
  };
}

function routeCorrelation(
  request: FastifyRequest,
  generator: CorrelationIdGenerator,
): CorrelationId {
  return bodyCorrelationId(request.body) ?? generator.next();
}

async function executeRouteCommand(
  request: FastifyRequest,
  reply: FastifyReply,
  application: KernelApplication,
  generator: CorrelationIdGenerator,
  expectedCommandType?: string,
): Promise<void> {
  const correlationId = routeCorrelation(request, generator);
  try {
    const command = commandFromBody(request.body);
    if (expectedCommandType) assertExpectedCommand(command, expectedCommandType);
    assertRouteWorkspace(command, request);
    const result = await application.execute(command);
    reply.code(200).send(result);
  } catch (error) {
    sendError(reply, error, correlationId);
  }
}

export async function buildApi(dependencies: ApiDependencies): Promise<FastifyInstance> {
  const correlationIds = dependencies.correlationIds ?? new RandomCorrelationIdGenerator();
  const app = Fastify({
    logger: dependencies.logger ?? false,
    ajv: {
      customOptions: {
        removeAdditional: false,
      },
    },
  });
  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'GAUDI kernel API',
        description:
          'Thin transport surface over the in-process governance-kernel application port.',
        version: '0.0.0',
      },
      tags: [
        { name: 'commands', description: 'Validated command dispatch and receipts' },
        { name: 'workspaces', description: 'Scoped workspace queries' },
        { name: 'events', description: 'Scoped immutable event queries' },
        { name: 'audit', description: 'Scoped deterministic aggregate history reconstruction' },
      ],
    },
  });

  const commandRoute = (url: string, tag: string, expectedCommandType?: string) => {
    app.post(
      url,
      {
        schema: {
          tags: [tag],
          operationId: expectedCommandType ? `post${expectedCommandType}` : 'postCommand',
          body: FastifyCommandRequestSchema,
          response: {
            200: FastifyCommandResponseSchema,
            400: FastifyErrorEnvelopeSchema,
            403: FastifyErrorEnvelopeSchema,
            409: FastifyErrorEnvelopeSchema,
          },
        },
      },
      async (request, reply) =>
        executeRouteCommand(
          request,
          reply,
          dependencies.application,
          correlationIds,
          expectedCommandType,
        ),
    );
  };

  commandRoute('/v1/commands', 'commands');
  commandRoute('/v1/tenants', 'commands', 'CreateTenant');
  commandRoute('/v1/workspaces/:workspaceId', 'workspaces', 'CreateWorkspace');
  commandRoute('/v1/workspaces/:workspaceId/grants', 'workspaces', 'GrantDelegation');
  commandRoute('/v1/workspaces/:workspaceId/approvals', 'workspaces', 'RecordApproval');

  app.get(
    '/v1/workspaces/:workspaceId',
    {
      schema: {
        tags: ['workspaces'],
        operationId: 'getWorkspace',
        params: FastifyWorkspaceParamsSchema,
        querystring: FastifyTenantQuerySchema,
        response: {
          200: FastifyWorkspaceResponseSchema,
          400: FastifyErrorEnvelopeSchema,
          404: FastifyErrorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const correlationId = correlationIds.next();
      try {
        const params = request.params as { workspaceId: string };
        const query = request.query as { tenantId: string };
        const workspace = await dependencies.application.getWorkspace({
          tenantId: query.tenantId as KernelQueryScope['tenantId'],
          workspaceId: params.workspaceId as KernelQueryScope['workspaceId'],
        });
        if (!workspace) {
          throw new CommandBusError('NOT_FOUND', 'Workspace was not found');
        }
        reply.code(200).send(workspace);
      } catch (error) {
        sendError(reply, error, correlationId);
      }
    },
  );

  app.get(
    '/v1/commands/:commandId',
    {
      schema: {
        tags: ['commands'],
        operationId: 'getCommandReceipt',
        params: FastifyCommandParamsSchema,
        querystring: FastifyEventQuerySchema,
        response: {
          200: FastifyCommandReceiptResponseSchema,
          400: FastifyErrorEnvelopeSchema,
          404: FastifyErrorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const correlationId = correlationIds.next();
      try {
        const params = request.params as { commandId: string };
        const query = request.query as { tenantId: string; workspaceId: string };
        const receipt = await dependencies.application.getCommandReceipt(
          queryScope(query),
          params.commandId as CommandId,
        );
        if (!receipt) throw new CommandBusError('NOT_FOUND', 'Command receipt was not found');
        reply.code(200).send(receipt);
      } catch (error) {
        sendError(reply, error, correlationId);
      }
    },
  );

  app.get(
    '/v1/events',
    {
      schema: {
        tags: ['events'],
        operationId: 'listEvents',
        querystring: FastifyEventQuerySchema,
        response: {
          200: FastifyEventListResponseSchema,
          400: FastifyErrorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const correlationId = correlationIds.next();
      try {
        const query = request.query as { tenantId: string; workspaceId: string; after?: string };
        const events = await dependencies.application.listEvents(
          queryScope(query),
          query.after as GaudiId | undefined,
        );
        reply.code(200).send(events);
      } catch (error) {
        sendError(reply, error, correlationId);
      }
    },
  );

  app.get(
    '/v1/workspaces/:workspaceId/audit/:aggregateType/:aggregateId',
    {
      schema: {
        tags: ['audit'],
        operationId: 'reconstructAggregateAudit',
        params: FastifyAuditParamsSchema,
        querystring: FastifyAuditQuerySchema,
        response: {
          200: FastifyAuditResponseSchema,
          400: FastifyErrorEnvelopeSchema,
          404: FastifyErrorEnvelopeSchema,
        },
      },
    },
    async (request, reply) => {
      const correlationId = correlationIds.next();
      try {
        const params = request.params as {
          workspaceId: string;
          aggregateType: string;
          aggregateId: string;
        };
        const query = request.query as { tenantId: string };
        const audit = await dependencies.application.reconstructAudit(
          {
            tenantId: query.tenantId as KernelQueryScope['tenantId'],
            workspaceId: params.workspaceId as KernelQueryScope['workspaceId'],
          },
          params.aggregateType,
          params.aggregateId as GaudiId,
        );
        reply.code(200).send(audit);
      } catch (error) {
        sendError(reply, error, correlationId);
      }
    },
  );

  app.setErrorHandler((error, request, reply) => {
    sendError(reply, error, routeCorrelation(request, correlationIds));
  });
  return app;
}

export async function createOpenApiDocument(): Promise<Record<string, unknown>> {
  const unreachable: KernelApplication = {
    async execute() {
      throw new Error('OpenAPI generation does not execute commands');
    },
    async getWorkspace() {
      throw new Error('OpenAPI generation does not execute queries');
    },
    async getCommandReceipt() {
      throw new Error('OpenAPI generation does not execute queries');
    },
    async listEvents() {
      throw new Error('OpenAPI generation does not execute queries');
    },
    async reconstructAudit() {
      throw new Error('OpenAPI generation does not execute queries');
    },
  };
  const app = await buildApi({ application: unreachable });
  await app.ready();
  const document = app.swagger() as Record<string, unknown>;
  await app.close();
  return document;
}

export type { CommandExecutionResult, CommandReceipt, ErrorEnvelope, WorkspaceRecord };
