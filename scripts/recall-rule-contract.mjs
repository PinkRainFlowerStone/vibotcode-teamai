import fs from 'node:fs';
import path from 'node:path';

export const RECALL_RULE_FILES = Object.freeze(['RULE.md', 'block.md', 'block-direct.md']);

export const PROJECT_KNOWLEDGE_CONCEPTS = Object.freeze({
  inventory: Object.freeze({
    promptPattern: /(?:有哪些|盘点|what\s+.*exist)/iu,
    requiredTerms: Object.freeze(['盘点', 'inventory'])
  }),
  component: Object.freeze({
    promptPattern: /(?:组件|component|visualcomponent|低代码|可视化)/iu,
    requiredTerms: Object.freeze(['组件', 'component'])
  }),
  orchestration: Object.freeze({
    promptPattern: /(?:编排|拓展|扩展|orchestrat|extend)/iu,
    requiredTerms: Object.freeze(['编排', 'orchestration', '扩展', 'extension'])
  }),
  responsibility: Object.freeze({
    promptPattern: /(?:干什么|职责|用途|是什么|responsib|purpose|what\s+is)/iu,
    requiredTerms: Object.freeze(['职责', 'purpose'])
  })
});

const COMMON_PROJECT_TERMS = Object.freeze([
  '项目知识', '模块', '页面', '组件', '服务', 'Workflow', '集成',
  '职责', '用途', '入口', '调用链', '编排', '扩展', '协议', '边界', '历史经验'
]);

export function instructionFileForRecallMode(hasRecallSubagent) {
  return hasRecallSubagent ? 'block.md' : 'block-direct.md';
}

export function detectProjectKnowledgeConcepts(prompt) {
  return Object.entries(PROJECT_KNOWLEDGE_CONCEPTS)
    .filter(([, definition]) => definition.promptPattern.test(prompt))
    .map(([name]) => name);
}

function missingTerms(content, terms) {
  return terms.filter((term) => !content.includes(term));
}

export function validateRecallRuleSet(directory) {
  const problems = [];
  const contents = new Map();

  for (const file of RECALL_RULE_FILES) {
    const source = path.join(directory, file);
    if (!fs.existsSync(source)) {
      problems.push(`${file} is missing`);
      continue;
    }
    const content = fs.readFileSync(source, 'utf8');
    contents.set(file, content);
    if (content.includes('${TEAMAI_RULE_DIR}') || content.includes('{{')) {
      problems.push(`${file} must be delivered as plain text without template variables`);
    }
    for (const term of missingTerms(content, COMMON_PROJECT_TERMS)) {
      problems.push(`${file} does not cover project knowledge term '${term}'`);
    }
    if (!content.includes('**MUST**')) problems.push(`${file} must make project knowledge recall mandatory`);
    if (!/read-only/iu.test(content)) problems.push(`${file} must state that read-only questions do not skip recall`);
    if (!/explicitly forbids TeamAI recall/iu.test(content)) problems.push(`${file} must restrict project-question skips`);
  }

  const rule = contents.get('RULE.md') ?? '';
  const block = contents.get('block.md') ?? '';
  const direct = contents.get('block-direct.md') ?? '';

  for (const marker of ['Nothing was searched:', 'Recall skips the older index']) {
    if (!rule.includes(marker)) problems.push(`RULE.md must contain '${marker}'`);
    if (!block.includes(marker)) problems.push(`block.md must contain '${marker}'`);
    if (!direct.includes(marker)) problems.push(`block-direct.md must contain '${marker}'`);
  }
  if (!/Self-exemption/iu.test(rule) || !/Self-exemption/iu.test(block) || !/Self-exemption/iu.test(direct)) {
    problems.push('all recall files must preserve self-exemption');
  }
  if (!block.includes('teamai-recall') || !/first and alone/iu.test(block)) {
    problems.push('block.md must invoke the teamai-recall subagent first and alone');
  }
  if (!direct.includes('teamai recall')) {
    problems.push('block-direct.md must use direct teamai recall');
  }

  return problems;
}
