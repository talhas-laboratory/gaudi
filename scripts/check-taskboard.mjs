import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseDocument } from 'yaml';

const REQUIRED_ROOT_FIELDS = [
  'schema_version',
  'project',
  'execution_rule',
  'status_values',
  'context_ids',
  'task_packet_template',
  'handoff_packet_template',
  'milestones',
  'tasks',
];
const REQUIRED_MILESTONE_FIELDS = ['id', 'title', 'spec', 'depends_on'];
const REQUIRED_TASK_FIELDS = ['id', 'milestone', 'title', 'depends_on', 'status'];
const TASK_ID_PATTERN = /^TASK-M\d+-\d{3}$/;
const MILESTONE_ID_PATTERN = /^M\d+$/;
const IGNORED_DIRECTORY_NAMES = new Set(['.git', 'dist', 'node_modules']);

function normalize(relativePath) {
  return relativePath.split(path.sep).join('/');
}

function violation(code, pathName, message) {
  return { code, path: pathName, message };
}

function asObject(value, pathName, violations) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    violations.push(violation('INVALID_OBJECT', pathName, 'expected a mapping/object'));
    return {};
  }
  return value;
}

function asString(value, pathName, violations) {
  if (typeof value !== 'string' || value.length === 0) {
    violations.push(violation('MISSING_REQUIRED_FIELD', pathName, 'expected a non-empty string'));
    return null;
  }
  return value;
}

function asStringArray(value, pathName, violations) {
  if (!Array.isArray(value)) {
    violations.push(violation('INVALID_ARRAY', pathName, 'expected an array of strings'));
    return [];
  }
  const strings = [];
  for (const [index, item] of value.entries()) {
    if (typeof item !== 'string' || item.length === 0) {
      violations.push(
        violation('INVALID_ARRAY_ITEM', `${pathName}[${index}]`, 'expected a non-empty string'),
      );
    } else {
      strings.push(item);
    }
  }
  return strings;
}

async function collectMarkdownFiles(directoryPath, relativeDirectory = '') {
  let entries;
  try {
    entries = await readdir(directoryPath, { withFileTypes: true });
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }

  const files = [];
  for (const entry of entries) {
    if (IGNORED_DIRECTORY_NAMES.has(entry.name)) continue;
    const relativePath = normalize(path.join(relativeDirectory, entry.name));
    const absolutePath = path.join(directoryPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectMarkdownFiles(absolutePath, relativePath)));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push({ absolutePath, relativePath });
    }
  }
  return files;
}

function frontMatterId(source) {
  const match = source.match(/^---\s*\n([\s\S]*?)\n---(?:\s*\n|$)/);
  if (!match) return null;
  const idMatch = match[1].match(/^id:\s*([^\s#]+)\s*$/m);
  return idMatch?.[1] ?? null;
}

async function collectContextIds(rootDirectory) {
  const roots = ['context', 'implementation', 'docs'];
  const ids = new Map();
  for (const root of roots) {
    const files = await collectMarkdownFiles(path.join(rootDirectory, root), root);
    for (const file of files) {
      const id = frontMatterId(await readFile(file.absolutePath, 'utf8'));
      if (id !== null && !ids.has(id)) ids.set(id, file.relativePath);
    }
  }
  return ids;
}

function findCycle(nodes, dependencies) {
  const state = new Map();
  const stack = [];

  function visit(node) {
    const currentState = state.get(node) ?? 0;
    if (currentState === 1) {
      const start = stack.indexOf(node);
      return [...stack.slice(start), node];
    }
    if (currentState === 2) return null;
    state.set(node, 1);
    stack.push(node);
    for (const dependency of dependencies.get(node) ?? []) {
      if (!nodes.has(dependency)) continue;
      const cycle = visit(dependency);
      if (cycle !== null) return cycle;
    }
    stack.pop();
    state.set(node, 2);
    return null;
  }

  for (const node of nodes) {
    const cycle = visit(node);
    if (cycle !== null) return cycle;
  }
  return null;
}

function validateDependencyGraph(items, itemPath, idPath, dependencyPath, violations) {
  const nodes = new Set();
  const dependencies = new Map();
  for (const [index, item] of items.entries()) {
    const itemName = `${itemPath}[${index}]`;
    const id = asString(item?.[idPath], `${itemName}.${idPath}`, violations);
    const deps = asStringArray(item?.[dependencyPath], `${itemName}.${dependencyPath}`, violations);
    if (id === null) continue;
    nodes.add(id);
    dependencies.set(id, deps);
    for (const dependency of deps) {
      if (
        !nodes.has(dependency) &&
        !items.some((candidate) => candidate?.[idPath] === dependency)
      ) {
        violations.push(
          violation(
            'UNKNOWN_DEPENDENCY',
            `${itemName}.${dependencyPath}`,
            `${id} depends on unknown ${dependency}`,
          ),
        );
      }
    }
  }
  const cycle = findCycle(nodes, dependencies);
  if (cycle !== null) {
    violations.push(
      violation('DEPENDENCY_CYCLE', itemPath, `dependency cycle: ${cycle.join(' -> ')}`),
    );
  }
}

function checkUniqueIds(items, itemPath, violations) {
  const seen = new Map();
  for (const [index, item] of items.entries()) {
    const id = item?.id;
    if (typeof id !== 'string') continue;
    const previousIndex = seen.get(id);
    if (previousIndex !== undefined) {
      violations.push(
        violation(
          'DUPLICATE_ID',
          `${itemPath}[${index}].id`,
          `${id} was already declared at ${itemPath}[${previousIndex}].id`,
        ),
      );
    } else {
      seen.set(id, index);
    }
  }
}

async function validateTaskboardDocument(document, rootDirectory) {
  const violations = [];
  const board = asObject(document, 'taskboard', violations);
  for (const field of REQUIRED_ROOT_FIELDS) {
    if (!(field in board)) {
      violations.push(
        violation('MISSING_REQUIRED_FIELD', `taskboard.${field}`, 'field is required'),
      );
    }
  }

  if (board.schema_version !== 1) {
    violations.push(
      violation('UNSUPPORTED_SCHEMA_VERSION', 'taskboard.schema_version', 'must be 1'),
    );
  }
  if (board.project !== 'gaudi') {
    violations.push(violation('INVALID_PROJECT', 'taskboard.project', 'must be gaudi'));
  }
  if (board.execution_rule !== 'one_task_per_worker_change') {
    violations.push(
      violation(
        'INVALID_EXECUTION_RULE',
        'taskboard.execution_rule',
        'must be one_task_per_worker_change',
      ),
    );
  }
  const statuses = new Set(
    asStringArray(board.status_values, 'taskboard.status_values', violations),
  );
  const contextIds = asStringArray(board.context_ids, 'taskboard.context_ids', violations);
  const milestoneItems = Array.isArray(board.milestones) ? board.milestones : [];
  const taskItems = Array.isArray(board.tasks) ? board.tasks : [];
  if (!Array.isArray(board.milestones)) {
    violations.push(violation('INVALID_ARRAY', 'taskboard.milestones', 'expected an array'));
  }
  if (!Array.isArray(board.tasks)) {
    violations.push(violation('INVALID_ARRAY', 'taskboard.tasks', 'expected an array'));
  }

  const milestoneIds = new Set();
  for (const [index, milestoneValue] of milestoneItems.entries()) {
    const itemPath = `taskboard.milestones[${index}]`;
    const milestone = asObject(milestoneValue, itemPath, violations);
    for (const field of REQUIRED_MILESTONE_FIELDS) {
      if (!(field in milestone)) {
        violations.push(
          violation('MISSING_REQUIRED_FIELD', `${itemPath}.${field}`, 'field is required'),
        );
      }
    }
    const id = asString(milestone.id, `${itemPath}.id`, violations);
    if (id !== null) {
      milestoneIds.add(id);
      if (!MILESTONE_ID_PATTERN.test(id)) {
        violations.push(violation('INVALID_ID', `${itemPath}.id`, 'must match M0, M1, ...'));
      }
    }
    asString(milestone.title, `${itemPath}.title`, violations);
    const spec = asString(milestone.spec, `${itemPath}.spec`, violations);
    asStringArray(milestone.depends_on, `${itemPath}.depends_on`, violations);
    if (spec !== null) {
      const specPath = path.join(rootDirectory, 'implementation', spec);
      try {
        const specSource = await readFile(specPath, 'utf8');
        const specId = frontMatterId(specSource);
        if (specId === null) {
          violations.push(
            violation('MISSING_CONTEXT_ID', `${itemPath}.spec`, 'spec has no front-matter id'),
          );
        } else if (id !== null && specId !== `IMP-${id}`) {
          violations.push(
            violation(
              'CONTEXT_ID_MISMATCH',
              `${itemPath}.spec`,
              `expected IMP-${id}, found ${specId}`,
            ),
          );
        }
      } catch (error) {
        if (error?.code === 'ENOENT') {
          violations.push(
            violation('MISSING_REFERENCE', `${itemPath}.spec`, `file not found: ${spec}`),
          );
        } else {
          throw error;
        }
      }
    }
  }
  checkUniqueIds(milestoneItems, 'taskboard.milestones', violations);
  validateDependencyGraph(milestoneItems, 'taskboard.milestones', 'id', 'depends_on', violations);

  for (const [index, taskValue] of taskItems.entries()) {
    const itemPath = `taskboard.tasks[${index}]`;
    const task = asObject(taskValue, itemPath, violations);
    for (const field of REQUIRED_TASK_FIELDS) {
      if (!(field in task)) {
        violations.push(
          violation('MISSING_REQUIRED_FIELD', `${itemPath}.${field}`, 'field is required'),
        );
      }
    }
    const id = asString(task.id, `${itemPath}.id`, violations);
    if (id !== null) {
      if (!TASK_ID_PATTERN.test(id)) {
        violations.push(violation('INVALID_ID', `${itemPath}.id`, 'must match TASK-Mx-nnn'));
      }
    }
    const milestone = asString(task.milestone, `${itemPath}.milestone`, violations);
    if (milestone !== null && !milestoneIds.has(milestone)) {
      violations.push(
        violation('UNKNOWN_MILESTONE', `${itemPath}.milestone`, `${milestone} is not declared`),
      );
    }
    asString(task.title, `${itemPath}.title`, violations);
    const status = asString(task.status, `${itemPath}.status`, violations);
    if (status !== null && statuses.size > 0 && !statuses.has(status)) {
      violations.push(
        violation('UNKNOWN_STATUS', `${itemPath}.status`, `${status} is not allowed`),
      );
    }
    asStringArray(task.depends_on, `${itemPath}.depends_on`, violations);
    for (const packetField of ['packet', 'task_packet', 'taskPacket']) {
      if (task[packetField] === undefined) continue;
      const packet = asString(task[packetField], `${itemPath}.${packetField}`, violations);
      if (packet !== null)
        await checkReference(packet, `${itemPath}.${packetField}`, rootDirectory, violations);
    }
  }
  checkUniqueIds(taskItems, 'taskboard.tasks', violations);
  validateDependencyGraph(taskItems, 'taskboard.tasks', 'id', 'depends_on', violations);

  const knownContextIds = await collectContextIds(rootDirectory);
  for (const contextId of contextIds) {
    if (!knownContextIds.has(contextId)) {
      violations.push(
        violation(
          'UNKNOWN_CONTEXT_ID',
          'taskboard.context_ids',
          `${contextId} is not declared in documentation`,
        ),
      );
    }
  }
  await checkReference(
    board.task_packet_template,
    'taskboard.task_packet_template',
    rootDirectory,
    violations,
  );
  await checkReference(
    board.handoff_packet_template,
    'taskboard.handoff_packet_template',
    rootDirectory,
    violations,
  );

  return {
    violations,
    milestoneCount: milestoneItems.length,
    taskCount: taskItems.length,
    contextCount: knownContextIds.size,
  };
}

async function checkReference(reference, pathName, rootDirectory, violations) {
  if (typeof reference !== 'string' || reference.length === 0) {
    violations.push(violation('MISSING_REQUIRED_FIELD', pathName, 'expected a file path'));
    return;
  }
  const absolutePath = reference.startsWith('implementation/')
    ? path.join(rootDirectory, reference)
    : path.join(rootDirectory, 'implementation', reference);
  try {
    await readFile(absolutePath);
  } catch (error) {
    if (error?.code === 'ENOENT') {
      violations.push(violation('MISSING_REFERENCE', pathName, `file not found: ${reference}`));
    } else {
      throw error;
    }
  }
}

export async function findTaskboardViolations(options = {}) {
  const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
  const rootDirectory = path.resolve(options.rootDirectory ?? path.join(scriptDirectory, '..'));
  const taskboardPath = path.join(rootDirectory, 'implementation', 'taskboard.yaml');
  let source;
  try {
    source = await readFile(taskboardPath, 'utf8');
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return [violation('MISSING_REFERENCE', 'implementation/taskboard.yaml', 'file not found')];
    }
    throw error;
  }
  const document = parseDocument(source, { uniqueKeys: true });
  if (document.errors.length > 0) {
    return document.errors.map((error) =>
      violation('YAML_PARSE_ERROR', 'implementation/taskboard.yaml', error.message),
    );
  }
  return (await validateTaskboardDocument(document.toJS(), rootDirectory)).violations;
}

export async function readAndValidateTaskboard(options = {}) {
  const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
  const rootDirectory = path.resolve(options.rootDirectory ?? path.join(scriptDirectory, '..'));
  const violations = await findTaskboardViolations({ rootDirectory });
  if (violations.length > 0) return { violations };
  const source = await readFile(
    path.join(rootDirectory, 'implementation', 'taskboard.yaml'),
    'utf8',
  );
  const document = parseDocument(source, { uniqueKeys: true });
  const result = await validateTaskboardDocument(document.toJS(), rootDirectory);
  return result;
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (invokedPath === import.meta.url) {
  const violations = await findTaskboardViolations({ rootDirectory: process.cwd() });
  if (violations.length > 0) {
    console.error(
      violations.map((item) => `${item.code} ${item.path}: ${item.message}`).join('\n'),
    );
    process.exitCode = 1;
  } else {
    const result = await readAndValidateTaskboard({ rootDirectory: process.cwd() });
    console.log(
      `Taskboard passed: ${result.milestoneCount} milestones, ${result.taskCount} tasks, ${result.contextCount} documentation IDs.`,
    );
  }
}
