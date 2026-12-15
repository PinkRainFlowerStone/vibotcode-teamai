import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

import { recoverCorruptWorkspacePartition } from '../scripts/partition-recovery.mjs';

function temporaryRoot(callback) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'teamai-partition-recovery-'));
  try {
    return callback(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function statusOutput(dataRoot, workspace, slug, state = 'corrupt — dir name does not match anchor') {
  return `info Project data partitions (${dataRoot}):\ninfo   ${slug}  [${state}]\ninfo     project: ${workspace}  (workspace)`;
}

function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout.trim();
}

function createLearningCheckout(root, partition, { dirty = false, ahead = false, withOrigin = true } = {}) {
  const checkout = path.join(partition, 'learnings-wt');
  if (withOrigin) {
    const origin = path.join(root, 'origin.git');
    const seed = path.join(root, 'seed');
    fs.mkdirSync(seed, { recursive: true });
    git(root, ['init', '--bare', origin]);
    git(seed, ['init']);
    git(seed, ['config', 'user.email', 'test@example.com']);
    git(seed, ['config', 'user.name', 'Test']);
    git(seed, ['checkout', '-b', 'teamai-learnings']);
    fs.mkdirSync(path.join(seed, 'learnings'));
    fs.writeFileSync(path.join(seed, 'learnings', 'base.md'), '# Base\n');
    git(seed, ['add', '.']);
    git(seed, ['commit', '-m', 'base']);
    git(seed, ['remote', 'add', 'origin', origin]);
    git(seed, ['push', '-u', 'origin', 'teamai-learnings']);
    fs.mkdirSync(partition, { recursive: true });
    git(partition, ['clone', '--branch', 'teamai-learnings', origin, checkout]);
  } else {
    fs.mkdirSync(checkout, { recursive: true });
    git(checkout, ['init']);
    git(checkout, ['checkout', '-b', 'teamai-learnings']);
  }
  git(checkout, ['config', 'user.email', 'test@example.com']);
  git(checkout, ['config', 'user.name', 'Test']);
  if (!withOrigin) {
    fs.writeFileSync(path.join(checkout, 'local.md'), '# Local\n');
    git(checkout, ['add', '.']);
    git(checkout, ['commit', '-m', 'local']);
  }
  if (dirty) fs.writeFileSync(path.join(checkout, 'dirty.md'), '# Dirty\n');
  if (ahead) {
    fs.writeFileSync(path.join(checkout, 'ahead.md'), '# Ahead\n');
    git(checkout, ['add', '.']);
    git(checkout, ['commit', '-m', 'ahead']);
  }
  return checkout;
}

test('corrupt partition with pending Learning is backed up and left in place', () => temporaryRoot((root) => {
  const dataRoot = path.join(root, 'projects');
  const workspace = path.join(root, 'business');
  const slug = 'business-a1b2';
  const partition = path.join(dataRoot, slug);
  fs.mkdirSync(path.join(partition, 'pending-learnings'), { recursive: true });
  fs.writeFileSync(path.join(partition, 'pending-learnings', 'candidate.md'), '# Candidate\n');

  const result = recoverCorruptWorkspacePartition({
    statusOutput: statusOutput(dataRoot, workspace, slug),
    workspaceRoot: workspace,
    apply: true,
    now: new Date('2026-12-15T00:00:00.000Z')
  });
  assert.equal(result.repaired, false);
  assert.equal(result.action, 'backup-knowledge-and-stop');
  assert.ok(fs.existsSync(partition));
  assert.ok(fs.existsSync(path.join(result.backupDirectory, 'pending-learnings', 'candidate.md')));
  assert.ok(fs.existsSync(result.reportPath));
}));

test('clean corrupt partition is quarantined for safe reinitialization', () => temporaryRoot((root) => {
  const dataRoot = path.join(root, 'projects');
  const workspace = path.join(root, 'business');
  const slug = 'business-a1b2';
  const partition = path.join(dataRoot, slug);
  fs.mkdirSync(partition, { recursive: true });

  const result = recoverCorruptWorkspacePartition({
    statusOutput: statusOutput(dataRoot, workspace, slug),
    workspaceRoot: workspace,
    apply: true,
    now: new Date('2026-12-15T00:00:00.000Z')
  });
  assert.equal(result.repaired, true);
  assert.equal(fs.existsSync(partition), false);
  assert.ok(fs.existsSync(result.partitionBackupPath));
  assert.ok(fs.existsSync(result.reportPath));
}));

for (const scenario of [
  { name: 'dirty Learning checkout', options: { dirty: true }, field: 'dirty' },
  { name: 'ahead Learning checkout', options: { ahead: true }, field: 'aheadCount' },
  { name: 'Learning checkout without origin branch', options: { withOrigin: false }, field: 'unreadableCheckout' }
]) {
  test(`corrupt partition with ${scenario.name} is backed up and left in place`, () => temporaryRoot((root) => {
    const dataRoot = path.join(root, 'projects');
    const workspace = path.join(root, 'business');
    const slug = 'business-a1b2';
    const partition = path.join(dataRoot, slug);
    createLearningCheckout(root, partition, scenario.options);

    const result = recoverCorruptWorkspacePartition({
      statusOutput: statusOutput(dataRoot, workspace, slug),
      workspaceRoot: workspace,
      apply: true,
      now: new Date('2026-12-15T00:00:00.000Z')
    });
    assert.equal(result.repaired, false);
    assert.equal(result.action, 'backup-knowledge-and-stop');
    assert.ok(result.knowledge[scenario.field]);
    assert.ok(fs.existsSync(partition));
    assert.ok(fs.existsSync(path.join(result.backupDirectory, 'learnings-wt')));
    assert.ok(fs.existsSync(result.reportPath));
  }));
}

test('normal active partition needs no recovery', () => temporaryRoot((root) => {
  const dataRoot = path.join(root, 'projects');
  const workspace = path.join(root, 'business');
  const result = recoverCorruptWorkspacePartition({
    statusOutput: statusOutput(dataRoot, workspace, 'business-a1b2', 'active'),
    workspaceRoot: workspace,
    apply: true
  });
  assert.equal(result.needed, false);
}));

test('behind-only Learning checkout does not block safe recovery', () => temporaryRoot((root) => {
  const dataRoot = path.join(root, 'projects');
  const workspace = path.join(root, 'business');
  const slug = 'business-a1b2';
  const partition = path.join(dataRoot, slug);
  const checkout = createLearningCheckout(root, partition);
  const seed = path.join(root, 'seed');
  fs.writeFileSync(path.join(seed, 'learnings', 'remote.md'), '# Remote\n');
  git(seed, ['add', '.']);
  git(seed, ['commit', '-m', 'remote update']);
  git(seed, ['push', 'origin', 'teamai-learnings']);
  git(checkout, ['fetch', 'origin']);

  const result = recoverCorruptWorkspacePartition({
    statusOutput: statusOutput(dataRoot, workspace, slug),
    workspaceRoot: workspace,
    apply: true
  });
  assert.equal(result.knowledge.behindCount, 1);
  assert.equal(result.knowledge.aheadCount, 0);
  assert.equal(result.knowledge.hasUnpublishedKnowledge, false);
  assert.equal(result.repaired, true);
  assert.ok(fs.existsSync(result.partitionBackupPath));
}));

test('recovery dry-run preserves the partition without creating a backup', () => temporaryRoot((root) => {
  const dataRoot = path.join(root, 'projects');
  const workspace = path.join(root, 'business');
  const slug = 'business-a1b2';
  const partition = path.join(dataRoot, slug);
  fs.mkdirSync(partition, { recursive: true });
  const result = recoverCorruptWorkspacePartition({
    statusOutput: statusOutput(dataRoot, workspace, slug),
    workspaceRoot: workspace
  });
  assert.equal(result.repaired, false);
  assert.ok(fs.existsSync(partition));
  assert.equal(fs.existsSync(result.backupDirectory), false);
}));
