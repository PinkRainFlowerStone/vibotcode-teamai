import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { findWorkspacePartition, parseStatusDataRoot } from './workspace-validation.mjs';

function git(directory, args) {
  const result = spawnSync('git', args, { cwd: directory, encoding: 'utf8', windowsHide: true });
  return {
    ok: !result.error && result.status === 0,
    status: result.status,
    stdout: result.stdout?.trim() ?? '',
    stderr: result.stderr?.trim() ?? '',
    error: result.error?.message ?? null
  };
}

function markdownFiles(directory) {
  const files = [];
  if (!fs.existsSync(directory)) return files;
  const visit = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) visit(absolute);
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) files.push(absolute);
    }
  };
  visit(directory);
  return files;
}

function assertInside(parent, child) {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Unsafe TeamAI partition path '${child}' outside '${parent}'.`);
  }
}

export function inspectPartitionKnowledge(partitionPath) {
  const pendingDirectory = path.join(partitionPath, 'pending-learnings');
  const learningsCheckout = path.join(partitionPath, 'learnings-wt');
  const pendingFiles = markdownFiles(pendingDirectory).map((file) => path.relative(pendingDirectory, file).replaceAll('\\', '/'));
  const checkoutExists = fs.existsSync(learningsCheckout);
  const checkoutStatus = checkoutExists ? git(learningsCheckout, ['status', '--porcelain']) : null;
  const ahead = checkoutExists ? git(learningsCheckout, ['rev-list', '--count', 'origin/teamai-learnings..HEAD']) : null;
  const behind = checkoutExists ? git(learningsCheckout, ['rev-list', '--count', 'HEAD..origin/teamai-learnings']) : null;
  const aheadCount = ahead?.ok ? Number.parseInt(ahead.stdout || '0', 10) : null;
  const behindCount = behind?.ok ? Number.parseInt(behind.stdout || '0', 10) : null;
  const dirty = Boolean(checkoutStatus?.ok && checkoutStatus.stdout);
  const unreadableCheckout = Boolean(checkoutExists && (!checkoutStatus?.ok || !ahead?.ok || !behind?.ok));
  return {
    pendingDirectory,
    pendingFiles,
    learningsCheckout,
    checkoutExists,
    dirty,
    aheadCount,
    behindCount,
    unreadableCheckout,
    hasUnpublishedKnowledge: pendingFiles.length > 0 || dirty || (aheadCount ?? 0) > 0 || unreadableCheckout
  };
}

function timestamp(now) {
  return now.toISOString().replace(/[:.]/gu, '-');
}

export function recoverCorruptWorkspacePartition({
  statusOutput,
  workspaceRoot,
  platform = process.platform,
  apply = false,
  now = new Date()
}) {
  const partition = findWorkspacePartition(statusOutput, workspaceRoot, platform);
  if (!partition || !partition.state.toLowerCase().startsWith('corrupt')) {
    return { needed: false, repaired: false, partition: partition ?? null };
  }
  const dataRoot = parseStatusDataRoot(statusOutput);
  if (!dataRoot) throw new Error('TeamAI status did not expose the project partition data root.');
  const partitionPath = path.join(dataRoot, partition.slug);
  assertInside(dataRoot, partitionPath);
  if (!fs.existsSync(partitionPath)) throw new Error(`Corrupt partition directory '${partitionPath}' does not exist.`);

  const knowledge = inspectPartitionKnowledge(partitionPath);
  const recoveryRoot = path.join(path.dirname(dataRoot), 'recovery');
  const backupDirectory = path.join(recoveryRoot, `${timestamp(now)}-${partition.slug}`);
  const reportPath = path.join(backupDirectory, 'recovery-report.json');
  const partitionBackupPath = path.join(backupDirectory, 'partition');
  const result = {
    needed: true,
    repaired: false,
    apply,
    partition,
    partitionPath,
    backupDirectory,
    reportPath,
    partitionBackupPath,
    knowledge,
    action: knowledge.hasUnpublishedKnowledge
      ? 'backup-knowledge-and-stop'
      : 'backup-partition-and-reinitialize'
  };
  if (!apply) return result;

  fs.mkdirSync(backupDirectory, { recursive: true });
  if (knowledge.pendingFiles.length > 0) {
    fs.cpSync(knowledge.pendingDirectory, path.join(backupDirectory, 'pending-learnings'), { recursive: true });
  }
  if (knowledge.checkoutExists) {
    fs.cpSync(knowledge.learningsCheckout, path.join(backupDirectory, 'learnings-wt'), { recursive: true });
  }
  fs.writeFileSync(reportPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');

  if (knowledge.hasUnpublishedKnowledge) {
    return result;
  }
  fs.renameSync(partitionPath, partitionBackupPath);
  result.repaired = true;
  fs.writeFileSync(reportPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  return result;
}
