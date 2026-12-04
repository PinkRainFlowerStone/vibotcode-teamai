import { spawn } from 'node:child_process';
import process from 'node:process';

const [packageSpec, ...serverArgs] = process.argv.slice(2);

if (!packageSpec) {
  console.error('Missing MCP package spec.');
  process.exit(1);
}

const npxCommand = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const child = spawn(npxCommand, ['--yes', packageSpec, ...serverArgs], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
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
