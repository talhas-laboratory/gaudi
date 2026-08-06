import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { Type } from '@sinclair/typebox';
import {
  checkSchema,
  CommandEnvelopeSchema,
  CommandIdSchema,
  CorrelationIdSchema,
  ErrorEnvelopeSchema,
  GaudiIdSchema,
  TenantIdSchema,
  WorkspaceIdSchema,
  type CommandEnvelope,
  type CorrelationId,
  type ErrorEnvelope,
} from '@gaudi/contracts';
import {
  CommandBusError,
  CommandValidationError,
  type KernelApplication,
  type KernelQueryScope,
} from '@gaudi/kernel';
import { randomUUID } from 'node:crypto';

const JsonObjectSchema = Type.Object({}, { additionalProperties: true });
const CommandRequestSchema = CommandEnvelopeSchema(JsonObjectSchema);

export interface CliDependencies {
  readonly application: KernelApplication;
  readonly correlationIds?: { next(): CorrelationId };
  readonly writeLine?: (line: string) => void;
  readonly writeError?: (line: string) => void;
}

function defaultCorrelationId(): CorrelationId {
  return `cor_${randomUUID().replaceAll('-', '')}` as CorrelationId;
}

function output(dependencies: CliDependencies, value: unknown): void {
  (dependencies.writeLine ?? ((line) => process.stdout.write(`${line}\n`)))(JSON.stringify(value));
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw new CommandValidationError('Command JSON is invalid');
  }
}

function parseCommand(value: string): CommandEnvelope<unknown> {
  const parsed = parseJson(value);
  if (!checkSchema(CommandRequestSchema, parsed)) {
    throw new CommandValidationError('Command JSON is not a valid command envelope');
  }
  return parsed as CommandEnvelope<unknown>;
}

function requiredId(
  value: string | undefined,
  schema: typeof TenantIdSchema | typeof WorkspaceIdSchema,
): string {
  if (!value || !checkSchema(schema, value))
    throw new CommandValidationError('A valid tenant/workspace ID is required');
  return value;
}

function queryScope(values: {
  tenant: string | undefined;
  workspace: string | undefined;
}): KernelQueryScope {
  return {
    tenantId: requiredId(values.tenant, TenantIdSchema) as KernelQueryScope['tenantId'],
    workspaceId: requiredId(values.workspace, WorkspaceIdSchema) as KernelQueryScope['workspaceId'],
  };
}

function usageError(message: string): CommandValidationError {
  return new CommandValidationError(
    `${message}. Usage: gaudi command execute --json '<command>' | gaudi workspace get --tenant TENANT --workspace WORKSPACE | gaudi command get --tenant TENANT --workspace WORKSPACE --id COMMAND | gaudi events list --tenant TENANT --workspace WORKSPACE [--after EVENT] | gaudi audit reconstruct --tenant TENANT --workspace WORKSPACE --type TYPE --id AGGREGATE`,
  );
}

function errorEnvelope(error: unknown, dependencies: CliDependencies): ErrorEnvelope {
  const correlationId = dependencies.correlationIds?.next() ?? defaultCorrelationId();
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
    message: 'CLI request could not be processed',
    retryable: false,
    correlationId,
  };
}

export async function runCli(
  argv: readonly string[],
  dependencies: CliDependencies,
): Promise<number> {
  try {
    const [command, action] = argv;
    if (!command || !action) throw usageError('A command and action are required');
    const parsed = parseArgs({
      args: argv.slice(2),
      options: {
        json: { type: 'string' },
        tenant: { type: 'string' },
        workspace: { type: 'string' },
        id: { type: 'string' },
        type: { type: 'string' },
        after: { type: 'string' },
      },
      allowPositionals: true,
      strict: true,
    });

    if (command === 'command' && action === 'execute') {
      const json = parsed.values.json ?? parsed.positionals[0];
      if (typeof json !== 'string') throw usageError('A command JSON value is required');
      output(dependencies, await dependencies.application.execute(parseCommand(json)));
      return 0;
    }
    if (command === 'workspace' && action === 'get') {
      output(
        dependencies,
        await dependencies.application.getWorkspace(
          queryScope({
            tenant: parsed.values.tenant,
            workspace: parsed.values.workspace,
          }),
        ),
      );
      return 0;
    }
    if (command === 'command' && action === 'get') {
      const id = parsed.values.id;
      if (!id || !checkSchema(CommandIdSchema, id))
        throw usageError('A valid command ID is required');
      output(
        dependencies,
        await dependencies.application.getCommandReceipt(
          queryScope({ tenant: parsed.values.tenant, workspace: parsed.values.workspace }),
          id,
        ),
      );
      return 0;
    }
    if (command === 'events' && action === 'list') {
      const after = parsed.values.after;
      if (after !== undefined && !checkSchema(GaudiIdSchema, after)) {
        throw usageError('The optional --after value must be a valid event ID');
      }
      output(
        dependencies,
        await dependencies.application.listEvents(
          queryScope({ tenant: parsed.values.tenant, workspace: parsed.values.workspace }),
          after,
        ),
      );
      return 0;
    }
    if (command === 'audit' && action === 'reconstruct') {
      const aggregateType = parsed.values.type;
      if (
        typeof aggregateType !== 'string' ||
        !/^[A-Za-z][A-Za-z0-9._:-]{0,127}$/.test(aggregateType)
      ) {
        throw usageError('A valid aggregate type is required');
      }
      const aggregateId = parsed.values.id;
      if (!aggregateId || !checkSchema(GaudiIdSchema, aggregateId)) {
        throw usageError('A valid aggregate ID is required');
      }
      output(
        dependencies,
        await dependencies.application.reconstructAudit(
          queryScope({ tenant: parsed.values.tenant, workspace: parsed.values.workspace }),
          aggregateType,
          aggregateId,
        ),
      );
      return 0;
    }
    throw usageError(`Unsupported command ${command} ${action}`);
  } catch (error) {
    const envelope = errorEnvelope(error, dependencies);
    (dependencies.writeError ?? ((line) => process.stderr.write(`${line}\n`)))(
      JSON.stringify(envelope),
    );
    return 2;
  }
}

const unavailableApplication: KernelApplication = {
  async execute() {
    throw new CommandBusError(
      'CAPABILITY_UNAVAILABLE',
      'No default KernelApplication composition is configured for this process',
    );
  },
  async getWorkspace() {
    throw new CommandBusError(
      'CAPABILITY_UNAVAILABLE',
      'No default KernelApplication composition is configured for this process',
    );
  },
  async getCommandReceipt() {
    throw new CommandBusError(
      'CAPABILITY_UNAVAILABLE',
      'No default KernelApplication composition is configured for this process',
    );
  },
  async listEvents() {
    throw new CommandBusError(
      'CAPABILITY_UNAVAILABLE',
      'No default KernelApplication composition is configured for this process',
    );
  },
  async reconstructAudit() {
    throw new CommandBusError(
      'CAPABILITY_UNAVAILABLE',
      'No default KernelApplication composition is configured for this process',
    );
  },
};

export async function main(argv = process.argv.slice(2)): Promise<number> {
  return runCli(argv, { application: unavailableApplication });
}

const invokedPath = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
if (invokedPath === import.meta.url) {
  process.exitCode = await main();
}

export { ErrorEnvelopeSchema, CorrelationIdSchema };
