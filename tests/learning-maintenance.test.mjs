import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const command = path.join(root, 'scripts', 'learning-maintenance.mjs');
const title = 'VisualComponent 可视化搭建器的模块协议与扩展边界';
const scope = '`eshop-admin-equity/src/VisualComponent` 管理端可视化搭建/低代码装修协议及与 C 端运行时的契约边界';
const canonical = 'learnings/visualcomponent-可视化搭建器的模块协议与扩展边界-2026-12-15-rls55x.md';
const older = 'learnings/visualcomponent-可视化搭建器的模块协议与扩展边界-2026-12-06-0fsxsp.md';

function run(executable, args, cwd) {
  const result = spawnSync(executable, args, { cwd, encoding: 'utf8', windowsHide: true });
  if (result.error) throw result.error;
  return result;
}

function git(cwd, args) {
  const result = run('git', args, cwd);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout.trim();
}

test('confirmed canonical update replaces one file and removes duplicate without commit or push', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'learning-maintenance-'));
  try {
    const checkout = path.join(temporary, 'checkout');
    fs.mkdirSync(checkout);
    git(checkout, ['init']);
    git(checkout, ['config', 'user.email', 'test@example.com']);
    git(checkout, ['config', 'user.name', 'Test']);
    git(checkout, ['checkout', '-b', 'teamai-learnings']);
    fs.mkdirSync(path.join(checkout, 'learnings'));
    fs.writeFileSync(path.join(checkout, 'README.md'), `# ${title}\n\nThis report is not a Learning.\n`);
    const oldContent = `---\ntitle: ${title}\ndate: 2026-12-06\n---\n# ${title}\n\n适用范围：${scope}\n旧内容。\n`;
    const currentContent = `---\ntitle: ${title}\ndate: 2026-12-15\nSUPERSEDES: [${older}]\n---\n# ${title}\n\n适用范围：${scope}\n当前内容。\n`;
    fs.writeFileSync(path.join(checkout, ...older.split('/')), oldContent);
    fs.writeFileSync(path.join(checkout, ...canonical.split('/')), currentContent);
    git(checkout, ['add', '.']);
    git(checkout, ['commit', '-m', 'fixture']);

    const candidate = path.join(temporary, 'candidate.md');
    fs.writeFileSync(candidate, `---\ntitle: ${title}\ndate: 2026-12-15\n---\n# ${title}\n\n适用范围：${scope}\n合并后的完整内容。\n`);
    const confirmation = path.join(temporary, 'confirmation.json');
    fs.writeFileSync(confirmation, JSON.stringify({
      confirmed: true,
      canonicalTitle: title,
      confirmedScope: scope,
      relationshipDecision: 'merge-update-single-canonical',
      canonicalFile: canonical,
      mergeFiles: [older]
    }));

    const baseArgs = [command, 'update', '--checkout', checkout, '--candidate', candidate, '--confirmation', confirmation];
    const dryRun = run(process.execPath, baseArgs, root);
    assert.equal(dryRun.status, 0, dryRun.stderr);
    assert.equal(git(checkout, ['status', '--porcelain']), '');

    const apply = run(process.execPath, [...baseArgs, '--apply'], root);
    assert.equal(apply.status, 0, apply.stderr);
    assert.equal(fs.existsSync(path.join(checkout, ...older.split('/'))), false);
    assert.match(fs.readFileSync(path.join(checkout, ...canonical.split('/')), 'utf8'), /合并后的完整内容/u);
    const changed = git(checkout, ['status', '--porcelain']).split(/\r?\n/u);
    assert.ok(changed.some((line) => /^(?:D | D )/u.test(line)));
    assert.ok(changed.some((line) => /^(?:M | M )/u.test(line)));
    assert.equal(git(checkout, ['log', '-1', '--pretty=%s']), 'fixture');

    const audit = run(process.execPath, [command, 'audit', '--checkout', checkout], root);
    assert.equal(audit.status, 0, audit.stderr || audit.stdout);
    assert.equal(JSON.parse(audit.stdout).learningCount, 1);
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});
