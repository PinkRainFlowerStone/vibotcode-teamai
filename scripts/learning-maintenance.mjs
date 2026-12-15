#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';

import {
  auditLearningRecords,
  buildCanonicalMigrationPlan,
  parseLearningDocument,
  readLearningDirectory
} from './learning-catalog.mjs';
import { validateConfirmedLearningCandidate } from './learning-governance-contract.mjs';

function fail(message, code = 1) {
  console.error(`Error: ${message}`);
  process.exit(code);
}

function parseArgs(argv) {
  const command = argv[0];
  const options = { apply: false, json: false };
  if (command === '--help' || command === '-h') return { command: null, options: { ...options, help: true } };
  const values = new Set(['--checkout', '--inventory', '--title', '--preferred-file', '--candidate', '--confirmation']);
  for (let index = 1; index < argv.length; index += 1) {
    const argument = argv[index];
    if (values.has(argument)) {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) fail(`${argument} requires a value.`, 2);
      options[argument.slice(2).replace(/-([a-z])/gu, (_, letter) => letter.toUpperCase())] = value;
      index += 1;
    } else if (argument === '--apply') {
      options.apply = true;
    } else if (argument === '--json') {
      options.json = true;
    } else if (argument === '--help' || argument === '-h') {
      options.help = true;
    } else {
      fail(`Unknown option '${argument}'.`, 2);
    }
  }
  return { command, options };
}

function printHelp() {
  console.log(`VibotCode TeamAI Learning maintenance

Usage:
  vibotcode-teamai-learning audit --checkout <teamai-learnings-checkout> [--json]
  vibotcode-teamai-learning plan --inventory <records.json> --title <canonical-title> [--preferred-file <file>]
  vibotcode-teamai-learning update --checkout <teamai-learnings-checkout> --candidate <file> --confirmation <json> [--apply]

The update command modifies only an explicit maintenance checkout. It never commits or pushes.
Without --apply it prints the confirmed plan and leaves the checkout unchanged.`);
}

function runGit(checkout, args, allowFailure = false) {
  const result = spawnSync('git', args, { cwd: checkout, encoding: 'utf8', windowsHide: true });
  if (result.error) fail(`Could not run Git: ${result.error.message}`);
  if (result.status !== 0 && !allowFailure) fail(`git ${args.join(' ')} failed: ${(result.stderr || result.stdout).trim()}`);
  return result;
}

function samePath(left, right) {
  const normalize = (value) => {
    const resolved = fs.realpathSync.native(path.resolve(value)).replace(/[\\/]+$/u, '');
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  };
  return normalize(left) === normalize(right);
}

function resolveCheckout(value) {
  if (!value) fail('--checkout is required.', 2);
  const checkout = path.resolve(value);
  const root = runGit(checkout, ['rev-parse', '--show-toplevel'], true);
  if (root.status !== 0 || !samePath(root.stdout.trim(), checkout)) {
    fail(`'${checkout}' must be the root of an explicit Git checkout.`);
  }
  const branch = runGit(checkout, ['branch', '--show-current']).stdout.trim();
  if (!(branch === 'teamai-learnings' || branch.startsWith('learning-maintenance/'))) {
    fail(`Checkout branch '${branch || '(detached)'}' is not teamai-learnings or learning-maintenance/*.`);
  }
  return { checkout, branch };
}

function loadInventory(file) {
  if (!file) fail('--inventory is required.', 2);
  const records = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
  if (!Array.isArray(records)) fail('Inventory JSON must contain an array.');
  return records;
}

function print(value) {
  console.log(JSON.stringify(value, null, 2));
}

function readCheckoutLearnings(checkout) {
  const learningsDirectory = path.join(checkout, 'learnings');
  if (!fs.existsSync(learningsDirectory) || !fs.statSync(learningsDirectory).isDirectory()) {
    fail(`Learning checkout '${checkout}' does not contain a learnings/ directory.`);
  }
  return readLearningDirectory(learningsDirectory, { pathPrefix: 'learnings' });
}

function handleAudit(options) {
  const { checkout, branch } = resolveCheckout(options.checkout);
  const records = readCheckoutLearnings(checkout);
  const problems = auditLearningRecords(records);
  print({ checkout, branch, learningCount: records.length, ok: problems.length === 0, problems });
  if (problems.length > 0) process.exitCode = 1;
}

function handlePlan(options) {
  if (!options.title) fail('--title is required.', 2);
  print(buildCanonicalMigrationPlan(loadInventory(options.inventory), {
    title: options.title,
    preferredFile: options.preferredFile
  }));
}

function readConfirmation(file) {
  if (!file) fail('--confirmation is required.', 2);
  return JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
}

function sameStringSet(left, right) {
  return JSON.stringify([...left].sort()) === JSON.stringify([...right].sort());
}

function handleUpdate(options) {
  const { checkout, branch } = resolveCheckout(options.checkout);
  if (!options.candidate) fail('--candidate is required.', 2);
  const candidatePath = path.resolve(options.candidate);
  if (!fs.existsSync(candidatePath) || !fs.statSync(candidatePath).isFile()) fail(`Candidate '${candidatePath}' is not a file.`);
  const confirmation = readConfirmation(options.confirmation);
  if (confirmation.confirmed !== true) fail('Confirmation must contain confirmed=true.');
  if (confirmation.relationshipDecision !== 'merge-update-single-canonical') {
    fail("Confirmation must choose relationshipDecision='merge-update-single-canonical'.");
  }
  for (const key of ['canonicalTitle', 'confirmedScope', 'canonicalFile', 'mergeFiles']) {
    if (!confirmation[key] || (key === 'mergeFiles' && !Array.isArray(confirmation[key]))) {
      fail(`Confirmation is missing '${key}'.`);
    }
  }

  const records = readCheckoutLearnings(checkout);
  const plan = buildCanonicalMigrationPlan(records, {
    title: confirmation.canonicalTitle,
    preferredFile: confirmation.canonicalFile
  });
  if (!sameStringSet(plan.mergeFrom, confirmation.mergeFiles)) {
    fail('Confirmation mergeFiles does not match the current duplicate set. Re-review and reconfirm the plan.');
  }

  const candidateContent = fs.readFileSync(candidatePath, 'utf8');
  const candidate = parseLearningDocument(candidateContent, plan.canonicalFile);
  const candidateProblems = validateConfirmedLearningCandidate({
    filename: plan.canonicalFile,
    frontmatterTitle: candidate.title,
    context: candidateContent,
    confirmedTitle: confirmation.canonicalTitle,
    confirmedScope: confirmation.confirmedScope
  });
  if (candidateProblems.length > 0) fail(`Candidate does not match confirmation: ${candidateProblems.join(', ')}.`);

  const removed = new Set(plan.mergeFrom);
  const projected = records
    .filter((record) => !removed.has(record.file) && record.file !== plan.canonicalFile)
    .concat(candidate);
  const projectedProblems = auditLearningRecords(projected);
  const targetProblems = projectedProblems.filter((problem) =>
    JSON.stringify(problem).includes(confirmation.canonicalTitle) ||
    JSON.stringify(problem).includes(plan.canonicalFile) ||
    plan.mergeFrom.some((file) => JSON.stringify(problem).includes(file))
  );
  if (targetProblems.length > 0) fail(`Projected canonical update is invalid: ${JSON.stringify(targetProblems)}.`);

  const result = {
    checkout,
    branch,
    apply: options.apply,
    plan,
    candidate: candidatePath,
    remoteAction: 'none',
    next: options.apply
      ? 'Review the Git diff and run audit/tests before a maintainer commit or push.'
      : 'Re-run with --apply only after reviewing this confirmed plan.'
  };
  if (!options.apply) {
    print(result);
    return;
  }

  const status = runGit(checkout, ['status', '--porcelain']).stdout.trim();
  if (status) fail('Maintenance checkout must be clean before --apply.');
  const canonicalPath = path.join(checkout, ...plan.canonicalFile.split('/'));
  fs.mkdirSync(path.dirname(canonicalPath), { recursive: true });
  fs.writeFileSync(canonicalPath, candidateContent, 'utf8');
  for (const file of plan.mergeFrom) {
    const target = path.join(checkout, ...file.split('/'));
    if (!fs.existsSync(target)) fail(`Confirmed merge target '${file}' disappeared before apply.`);
    fs.rmSync(target);
  }
  result.changedFiles = [plan.canonicalFile, ...plan.mergeFrom];
  print(result);
}

const { command, options } = parseArgs(process.argv.slice(2));
if (options.help || !command) {
  printHelp();
  process.exit(0);
}
if (command === 'audit') handleAudit(options);
else if (command === 'plan') handlePlan(options);
else if (command === 'update') handleUpdate(options);
else fail(`Unknown command '${command}'.`, 2);
