import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const packageManager = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

try {
  await execFileAsync(packageManager, ['--filter', '@gaudi/contracts', 'generate:schemas'], {
    cwd: process.cwd(),
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
  await execFileAsync('git', ['diff', '--exit-code', '--', 'packages/contracts/schemas'], {
    cwd: process.cwd(),
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
  console.log('Generated contract artifacts are up to date.');
} catch (error) {
  const commandError = error;
  if (commandError?.stdout) process.stdout.write(commandError.stdout);
  if (commandError?.stderr) process.stderr.write(commandError.stderr);
  if (commandError?.status === 1 && commandError?.cmd?.includes('git diff')) {
    console.error(
      'Generated contract artifacts are stale. Run `pnpm --filter @gaudi/contracts generate:schemas` and commit the result.',
    );
  }
  process.exitCode = commandError?.status ?? 1;
}

try {
  await execFileAsync(packageManager, ['api:generate'], {
    cwd: process.cwd(),
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
  await execFileAsync('git', ['diff', '--exit-code', '--', 'docs/api/openapi.json'], {
    cwd: process.cwd(),
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
  console.log('Generated OpenAPI artifact is up to date.');
} catch (error) {
  const commandError = error;
  if (commandError?.stdout) process.stdout.write(commandError.stdout);
  if (commandError?.stderr) process.stderr.write(commandError.stderr);
  if (commandError?.status === 1 && commandError?.cmd?.includes('git diff')) {
    console.error('Generated OpenAPI is stale. Run `pnpm api:generate` and commit the result.');
  }
  process.exitCode = commandError?.status ?? 1;
}
