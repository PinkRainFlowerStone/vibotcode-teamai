import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  assessLearningPublicationReadiness,
  selectLearningPublicationRoute,
  validateConfirmedLearningCandidate,
  validateLearningGovernance
} from '../scripts/learning-governance-contract.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('learning governance resources satisfy the publication contract', () => {
  assert.deepEqual(validateLearningGovernance(root), []);
});

test('publication stays blocked before explicit confirmation', () => {
  assert.deepEqual(assessLearningPublicationReadiness({
    candidateMatchesConfirmation: true,
    relationshipsReviewed: true,
    recallValidated: true
  }), { publish: false, blockers: ['confirmation'] });
});

test('a renamed or rescoped candidate stays blocked until write-back', () => {
  assert.deepEqual(assessLearningPublicationReadiness({
    confirmed: true,
    relationshipsReviewed: true,
    recallValidated: true
  }), { publish: false, blockers: ['write-back'] });
});

test('confirmed title and scope must be written to filename, frontmatter, and Context', () => {
  const confirmedTitle = 'VisualComponent 可视化搭建器的模块协议与扩展边界';
  const confirmedScope = '`eshop-admin-equity/src/VisualComponent` 管理端可视化搭建/低代码装修协议及与 C 端运行时的契约边界';

  assert.deepEqual(validateConfirmedLearningCandidate({
    filename: 'visualcomponent-低代码页面装修模块协议与扩展检查清单-2026-12-06.md',
    frontmatterTitle: 'VisualComponent 低代码页面装修模块协议与扩展检查清单',
    context: '适用于所有前端项目。',
    confirmedTitle,
    confirmedScope
  }), ['frontmatter-title', 'filename', 'scope']);

  assert.deepEqual(validateConfirmedLearningCandidate({
    filename: 'visualcomponent-可视化搭建器的模块协议与扩展边界-2026-12-06-0fsxsp.md',
    frontmatterTitle: confirmedTitle,
    context: `适用范围仅限于 ${confirmedScope}，不适用于其他前端项目。`,
    confirmedTitle,
    confirmedScope
  }), []);
});

test('unattended flows cannot publish even with a complete candidate', () => {
  const result = assessLearningPublicationReadiness({
    confirmed: true,
    candidateMatchesConfirmation: true,
    relationshipsReviewed: true,
    recallValidated: true,
    unattended: true
  });
  assert.equal(result.publish, false);
  assert.deepEqual(result.blockers, ['unattended']);
});

test('same-subject revisions use the canonical update path instead of contribute', () => {
  assert.equal(selectLearningPublicationRoute({
    existingCanonical: true,
    sameApplicabilityScope: true
  }), 'canonical-update');
  assert.equal(selectLearningPublicationRoute({
    independentlyUseful: true,
    distinctBoundary: true
  }), 'new-independent-learning');
});

test('publication opens only after confirmation, write-back, deduplication, and recall validation', () => {
  assert.deepEqual(assessLearningPublicationReadiness({
    confirmed: true,
    candidateMatchesConfirmation: true,
    relationshipsReviewed: true,
    recallValidated: true
  }), { publish: true, blockers: [] });
});
