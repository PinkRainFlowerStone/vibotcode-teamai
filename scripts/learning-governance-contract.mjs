import fs from 'node:fs';
import path from 'node:path';

export const GOVERNANCE_PHASES = [
  '## 1. Prepare a local candidate',
  '## 2. Review existing knowledge',
  '## 3. Obtain explicit user confirmation',
  '## 4. Write confirmed changes back',
  '## 5. Validate retrieval and boundaries',
  '## 6. Publish only the confirmed candidate'
];

const REQUIRED_RULE_TERMS = [
  'teamai contribute',
  'teamai-share-learnings',
  'friction-reminder fallback',
  'teamai session show <session> --source <source>',
  'explicit user confirmation',
  '--hitl person',
  '--auto-approve',
  'SUPERSEDES',
  'REFERENCES',
  'CONFLICTS_WITH',
  'canonical update',
  'vibotcode-teamai-learning update',
  'same-title version chain',
  'teamai recall --check',
  'full `teamai recall`',
  'Unattended flows'
];

const REQUIRED_SKILL_TERMS = [
  'canonical title or name',
  'applicable/non-applicable boundaries',
  'The user must explicitly confirm',
  'filename and frontmatter `title`',
  'The final contributed file must match what the user confirmed',
  'Do not use `teamai contribute` for a canonical update',
  '`SUPERSEDES` is reserved',
  'vibotcode-teamai-learning update',
  'teamai recall --check',
  'full `teamai recall`',
  'Otherwise preserve the local candidate and stop before remote publication'
];

export function assessLearningPublicationReadiness({
  confirmed = false,
  candidateMatchesConfirmation = false,
  relationshipsReviewed = false,
  recallValidated = false,
  unattended = false
} = {}) {
  const blockers = [];
  if (unattended) blockers.push('unattended');
  if (!confirmed) blockers.push('confirmation');
  if (!candidateMatchesConfirmation) blockers.push('write-back');
  if (!relationshipsReviewed) blockers.push('relationships');
  if (!recallValidated) blockers.push('recall');
  return { publish: blockers.length === 0, blockers };
}

export function selectLearningPublicationRoute({
  existingCanonical = false,
  sameApplicabilityScope = false,
  independentlyUseful = false,
  distinctBoundary = false
} = {}) {
  if (existingCanonical && sameApplicabilityScope) return 'canonical-update';
  if (independentlyUseful && distinctBoundary) return 'new-independent-learning';
  return 'local-candidate';
}

export function learningTitleSlug(title) {
  return title.normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/gu, '');
}

export function validateConfirmedLearningCandidate({
  filename = '',
  frontmatterTitle = '',
  context = '',
  confirmedTitle = '',
  confirmedScope = ''
} = {}) {
  const problems = [];
  if (!confirmedTitle || frontmatterTitle !== confirmedTitle) {
    problems.push('frontmatter-title');
  }
  const expectedSlug = learningTitleSlug(confirmedTitle);
  const filenameSlug = path.basename(filename, path.extname(filename));
  if (!expectedSlug || !(filenameSlug === expectedSlug || filenameSlug.startsWith(`${expectedSlug}-`))) {
    problems.push('filename');
  }
  if (!confirmedScope || !context.includes(confirmedScope)) {
    problems.push('scope');
  }
  return problems;
}

function requireTerms(text, terms, label, problems) {
  for (const term of terms) {
    if (!text.includes(term)) problems.push(`${label} lacks '${term}'`);
  }
}

export function validateLearningGovernance(root) {
  const problems = [];
  const rulePath = path.join(root, 'rules', 'common', 'learning-publication-governance.md');
  const skillPath = path.join(root, 'skills', 'common', 'teamai-learning-governance', 'SKILL.md');

  for (const [label, filePath] of [['rule', rulePath], ['skill', skillPath]]) {
    if (!fs.existsSync(filePath)) problems.push(`${label} file is missing`);
  }
  if (problems.length > 0) return problems;

  const rule = fs.readFileSync(rulePath, 'utf8');
  const skill = fs.readFileSync(skillPath, 'utf8');
  requireTerms(rule, REQUIRED_RULE_TERMS, 'governance rule', problems);
  requireTerms(skill, REQUIRED_SKILL_TERMS, 'governance skill', problems);

  let previous = -1;
  for (const phase of GOVERNANCE_PHASES) {
    const index = rule.indexOf(phase);
    if (index < 0) {
      problems.push(`governance rule lacks phase '${phase}'`);
      continue;
    }
    if (index <= previous) problems.push(`governance phase '${phase}' is out of order`);
    previous = index;
  }

  const confirmation = rule.indexOf('## 3. Obtain explicit user confirmation');
  const publication = rule.indexOf('## 6. Publish only the confirmed candidate');
  if (confirmation < 0 || publication < 0 || confirmation >= publication) {
    problems.push('publication is not ordered after explicit confirmation');
  }
  if (!/do not use `--auto-approve`/u.test(rule)) {
    problems.push('governance rule does not forbid automatic Workflow approval');
  }

  return problems;
}
