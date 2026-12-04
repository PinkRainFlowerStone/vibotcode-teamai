import assert from 'node:assert/strict';
import test from 'node:test';

import { detectRuntimePlatform, platformCommand } from '../scripts/platform-runtime.mjs';

test('detects Windows commands and locator', () => {
  const platform = detectRuntimePlatform('win32');
  assert.equal(platform.label, 'Windows');
  assert.equal(platform.locatorCommand, 'where.exe');
  assert.equal(platform.isWindows, true);
  assert.equal(platform.isMacOS, false);
  assert.equal(platformCommand('teamai', 'win32'), 'teamai.cmd');
  assert.equal(platformCommand('npx', 'win32'), 'npx.cmd');
});

test('detects macOS commands and locator', () => {
  const platform = detectRuntimePlatform('darwin');
  assert.equal(platform.label, 'macOS');
  assert.equal(platform.locatorCommand, 'which');
  assert.equal(platform.isWindows, false);
  assert.equal(platform.isMacOS, true);
  assert.equal(platformCommand('teamai', 'darwin'), 'teamai');
  assert.equal(platformCommand('npx', 'darwin'), 'npx');
});

test('keeps other Unix-like platforms on the portable command path', () => {
  const platform = detectRuntimePlatform('freebsd');
  assert.equal(platform.label, 'Unix (freebsd)');
  assert.equal(platform.locatorCommand, 'which');
  assert.equal(platformCommand('teamai', 'freebsd'), 'teamai');
});
