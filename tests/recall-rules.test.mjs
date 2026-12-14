import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  PROJECT_KNOWLEDGE_CONCEPTS,
  detectProjectKnowledgeConcepts,
  instructionFileForRecallMode,
  validateRecallRuleSet
} from '../scripts/recall-rule-contract.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const recallDirectory = path.join(root, 'rules', 'teamai-recall');
const prompts = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'fixtures', 'recall-project-questions.json'), 'utf8'));

test('selects block.md for tools with the recall subagent and block-direct.md otherwise', () => {
  assert.equal(instructionFileForRecallMode(true), 'block.md');
  assert.equal(instructionFileForRecallMode(false), 'block-direct.md');
});

test('the complete TeamAI recall replacement satisfies the repository contract', () => {
  assert.deepEqual(validateRecallRuleSet(recallDirectory), []);
});

test('representative project knowledge prompts are covered by delivered trigger concepts', () => {
  const subagentBlock = fs.readFileSync(path.join(recallDirectory, 'block.md'), 'utf8');
  const directBlock = fs.readFileSync(path.join(recallDirectory, 'block-direct.md'), 'utf8');

  for (const prompt of prompts) {
    const concepts = detectProjectKnowledgeConcepts(prompt);
    assert.ok(concepts.length > 0, `No project knowledge concept matched: ${prompt}`);
    for (const concept of concepts) {
      for (const term of PROJECT_KNOWLEDGE_CONCEPTS[concept].requiredTerms) {
        assert.ok(subagentBlock.includes(term), `block.md lacks '${term}' for: ${prompt}`);
        assert.ok(directBlock.includes(term), `block-direct.md lacks '${term}' for: ${prompt}`);
      }
    }
  }
});
