import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  auditLearningRecords,
  buildCanonicalMigrationPlan,
  parseLearningDocument,
  readLearningDirectory
} from '../scripts/learning-catalog.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const currentCheckout = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/visualcomponent-current-learning-checkout.json'), 'utf8'));
const corruptSnapshot = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/visualcomponent-corrupt-partition-snapshot.json'), 'utf8'));
const expectedPlan = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/visualcomponent-two-stage-migration-plan.json'), 'utf8'));

test('VisualComponent fixture reproduces duplicate recall competition and routine SUPERSEDES misuse', () => {
  const codes = auditLearningRecords(currentCheckout.records).map((problem) => problem.code);
  assert.ok(codes.includes('duplicate-title'));
  assert.ok(codes.includes('same-title-supersedes'));
});

test('VisualComponent current checkout produces only the executable stage-one canonical update', () => {
  assert.deepEqual(buildCanonicalMigrationPlan(currentCheckout.records, {
    title: expectedPlan.canonicalTitle,
    preferredFile: expectedPlan.stage1.canonicalFile
  }), {
    canonicalTitle: expectedPlan.canonicalTitle,
    canonicalFile: expectedPlan.stage1.canonicalFile,
    mergeFrom: expectedPlan.stage1.mergeFrom,
    removeFromRecall: expectedPlan.stage1.removeFromRecall,
    relationshipDecision: expectedPlan.stage1.relationshipDecision,
    publishAction: expectedPlan.stage1.publishAction,
    requiresUserConfirmation: expectedPlan.stage1.requiresUserConfirmation
  });
});

test('VisualComponent corrupt snapshot remains a separate partition recovery stage', () => {
  assert.equal(corruptSnapshot.records[0].file, expectedPlan.stage2.staleFile);
  assert.deepEqual(corruptSnapshot.gitState, expectedPlan.stage2.verifiedState);
  assert.equal(expectedPlan.stage2.mustNotPassToCanonicalUpdate, true);
  assert.ok(!expectedPlan.stage1.mergeFrom.includes(expectedPlan.stage2.staleFile));
});

test('catalog detects dangling, self, and cyclic Learning relations', () => {
  const records = [
    parseLearningDocument('---\ntitle: A\nSUPERSEDES: [b.md, missing.md]\n---\n# A\n', 'a.md'),
    parseLearningDocument('---\ntitle: B\nSUPERSEDES: [a.md]\nREFERENCES: [b.md]\n---\n# B\n', 'b.md')
  ];
  const codes = auditLearningRecords(records).map((problem) => problem.code);
  assert.ok(codes.includes('dangling-relation'));
  assert.ok(codes.includes('self-relation'));
  assert.ok(codes.includes('supersedes-cycle'));
});

test('catalog reads only direct Learning files and rejects linked directories', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'learning-catalog-'));
  try {
    const directory = path.join(temporary, 'learnings');
    fs.mkdirSync(path.join(directory, 'archive'), { recursive: true });
    fs.writeFileSync(path.join(temporary, 'README.md'), '# Report\n');
    fs.writeFileSync(path.join(directory, 'current.md'), '# Current\n');
    fs.writeFileSync(path.join(directory, 'archive', 'stale.md'), '# Stale\n');
    assert.deepEqual(readLearningDirectory(directory, { pathPrefix: 'learnings' }).map((record) => record.file), ['learnings/current.md']);
    const linked = path.join(temporary, 'linked');
    fs.symlinkSync(directory, linked, process.platform === 'win32' ? 'junction' : 'dir');
    assert.throws(() => readLearningDirectory(linked), /must not be a symbolic link or junction/u);
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});
