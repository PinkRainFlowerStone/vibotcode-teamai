import { spawn } from 'node:child_process';
import process from 'node:process';

import { detectRuntimePlatform, platformCommand } from './platform-runtime.mjs';

const [packageSpec, ...serverArgs] = process.argv.slice(2);

if (!packageSpec) {
  console.error('Missing MCP package spec.');
  process.exit(1);
}

const runtimePlatform = detectRuntimePlatform();
const npxCommand = platformCommand('npx', runtimePlatform.id);
const child = spawn(npxCommand, ['--yes', packageSpec, ...serverArgs], {
  stdio: 'inherit',
  shell: runtimePlatform.isWindows,
  windowsHide: true
});

child.on('error', (error) => {
  console.error(`Could not start ${packageSpec}: ${error.message}`);
  process.exit(1);
});

child.on('exit', (code) => {
  process.exit(code ?? 1);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal));
}
