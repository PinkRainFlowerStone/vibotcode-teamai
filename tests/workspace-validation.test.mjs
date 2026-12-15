import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  findActiveWorkspacePartition,
  findWorkspacePartition,
  parseStatusDataRoot,
  parseDoctorReport,
  resolveUserScopeInheritance,
  validateDoctorReport,
  validateRecallCheck
} from '../scripts/workspace-validation.mjs';

function withTemporaryHome(callback) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'vibotcode-teamai-home-'));
  try {
    return callback(home);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

test('auto inheritance stays workspace-only when no user scope exists', () => withTemporaryHome((home) => {
  const result = resolveUserScopeInheritance('auto', home);
  assert.equal(result.enabled, false);
  assert.match(result.notice, /no user-scope initialization is required/i);
}));

test('auto inheritance uses an existing valid user scope', () => withTemporaryHome((home) => {
  const directory = path.join(home, '.teamai');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'config.yaml'), 'scope: user\nrepo:\n  remote: example\n');
  const result = resolveUserScopeInheritance('auto', home);
  assert.equal(result.enabled, true);
}));

test('explicit inheritance remains non-blocking when user config is not a user scope', () => withTemporaryHome((home) => {
  const directory = path.join(home, '.teamai');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'config.yaml'), 'scope: workspace\n');
  const result = resolveUserScopeInheritance('always', home);
  assert.equal(result.enabled, false);
  assert.match(result.notice, /workspace-only resources/i);
}));

test('doctor JSON must report a healthy project scope with recall enabled', () => {
  const output = `info before JSON\n${JSON.stringify({
    ok: true,
    scope: 'project',
    checks: [],
    memberSettings: [{ key: 'recallEnabled', effective: true }]
  })}`;
  const report = parseDoctorReport(output);
  assert.deepEqual(validateDoctorReport(report), []);
});

test('doctor validation reports missing workspace scope and recall', () => {
  const problems = validateDoctorReport({ ok: false, scope: null, checks: [{ name: 'TeamAI is not initialized', ok: false }] });
  assert.equal(problems.length, 3);
});

test('status --all identifies the active Windows workspace partition', () => {
  const output = `
info Project data partitions (C:\\Users\\Member\\.teamai\\projects):
info   c-users-member-work-repo-a1b2  [active]
info     project: C:\\Users\\Member\\Work\\Repo  (workspace)
`;
  const partition = findActiveWorkspacePartition(output, 'c:\\users\\member\\work\\repo', 'win32');
  assert.equal(partition.state, 'active');
  assert.equal(partition.scope, 'workspace');
  assert.equal(parseStatusDataRoot(output), 'C:\\Users\\Member\\.teamai\\projects');
});

test('status --all rejects a corrupt partition', () => {
  const output = `info   repo-a1b2  [corrupt — dir name does not match anchor]\ninfo     project: /work/repo  (workspace)`;
  assert.throws(() => findActiveWorkspacePartition(output, '/work/repo', 'linux'), /not active/);
  assert.equal(findWorkspacePartition(output, '/work/repo', 'linux').state, 'corrupt — dir name does not match anchor');
});

test('recall smoke accepts both relevance outcomes but rejects an unreadable workspace', () => {
  assert.equal(validateRecallCheck('RELEVANT score=5 threshold=4 title="Example"'), 'RELEVANT');
  assert.equal(validateRecallCheck('NOT_RELEVANT score=0 threshold=4'), 'NOT_RELEVANT');
  assert.throws(() => validateRecallCheck('Nothing was searched: config missing'), /could not read/);
});
