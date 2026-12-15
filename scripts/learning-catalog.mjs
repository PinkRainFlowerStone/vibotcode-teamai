import fs from 'node:fs';
import path from 'node:path';

export const RELATION_TYPES = ['SUPERSEDES', 'REFERENCES', 'CONFLICTS_WITH'];

function unquote(value) {
  const trimmed = String(value ?? '').trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseInlineList(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return trimmed.slice(1, -1).split(',').map(unquote).filter(Boolean);
  }
  return [unquote(trimmed)].filter(Boolean);
}

function parseFrontmatter(content) {
  if (!content.startsWith('---')) return { frontmatter: '', body: content };
  const match = content.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/u);
  if (!match) return { frontmatter: '', body: content };
  return { frontmatter: match[1], body: content.slice(match[0].length) };
}

export function normalizeLearningTitle(title) {
  return String(title ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase('zh-CN');
}

export function parseLearningDocument(content, file = '') {
  const { frontmatter, body } = parseFrontmatter(content);
  const heading = body.match(/^#\s+(.+?)\s*$/mu)?.[1]?.trim() ?? '';
  const title = frontmatter.match(/^title:\s*(.+?)\s*$/mu)?.[1];
  const date = frontmatter.match(/^date:\s*(.+?)\s*$/mu)?.[1] ??
    frontmatter.match(/^created_at:\s*(.+?)\s*$/mu)?.[1] ?? null;
  const relations = Object.fromEntries(RELATION_TYPES.map((type) => [type, []]));
  let currentRelation = null;

  for (const line of frontmatter.split(/\r?\n/u)) {
    const topLevel = line.match(/^([A-Za-z_]+):\s*(.*?)\s*$/u);
    if (topLevel) {
      const key = topLevel[1];
      currentRelation = RELATION_TYPES.includes(key) ? key : null;
      if (currentRelation) relations[currentRelation].push(...parseInlineList(topLevel[2]));
      continue;
    }
    const nested = line.match(/^\s+([A-Za-z_]+):\s*(.*?)\s*$/u);
    if (nested && RELATION_TYPES.includes(nested[1])) {
      currentRelation = nested[1];
      relations[currentRelation].push(...parseInlineList(nested[2]));
      continue;
    }
    const item = line.match(/^\s*-\s*(.+?)\s*$/u);
    if (item && currentRelation) relations[currentRelation].push(unquote(item[1]));
  }

  const resolvedTitle = unquote(title || heading || path.basename(file, path.extname(file)));
  return {
    file,
    title: resolvedTitle,
    normalizedTitle: normalizeLearningTitle(resolvedTitle),
    date: date ? unquote(date) : null,
    relations,
    content
  };
}

export function readLearningDirectory(directory, { pathPrefix = '' } = {}) {
  const records = [];
  if (!fs.existsSync(directory)) return records;
  if (fs.lstatSync(directory).isSymbolicLink()) {
    throw new Error('The learnings/ directory must not be a symbolic link or junction.');
  }
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      const file = pathPrefix ? path.posix.join(pathPrefix, entry.name) : entry.name;
      records.push(parseLearningDocument(fs.readFileSync(path.join(directory, entry.name), 'utf8'), file));
    }
  }
  return records.sort((left, right) => left.file.localeCompare(right.file));
}

function relationTarget(value, records) {
  const normalizedValue = value.replaceAll('\\', '/').replace(/^\.\//u, '');
  const basename = path.posix.basename(normalizedValue);
  return records.find((candidate) =>
    candidate.file === normalizedValue ||
    path.posix.basename(candidate.file) === basename ||
    candidate.normalizedTitle === normalizeLearningTitle(value)
  ) ?? null;
}

export function auditLearningRecords(records) {
  const problems = [];
  const byTitle = new Map();
  for (const record of records) {
    if (!record.normalizedTitle) continue;
    const group = byTitle.get(record.normalizedTitle) ?? [];
    group.push(record);
    byTitle.set(record.normalizedTitle, group);
  }
  for (const group of byTitle.values()) {
    if (group.length > 1) {
      problems.push({
        code: 'duplicate-title',
        title: group[0].title,
        files: group.map((record) => record.file).sort()
      });
    }
  }

  const supersedesGraph = new Map();
  for (const record of records) {
    for (const type of RELATION_TYPES) {
      for (const value of record.relations[type]) {
        const target = relationTarget(value, records);
        if (!target) {
          problems.push({ code: 'dangling-relation', file: record.file, relation: type, target: value });
          continue;
        }
        if (target.file === record.file) {
          problems.push({ code: 'self-relation', file: record.file, relation: type, target: value });
        }
        if (type === 'SUPERSEDES') {
          const targets = supersedesGraph.get(record.file) ?? [];
          targets.push(target.file);
          supersedesGraph.set(record.file, targets);
          if (target.normalizedTitle === record.normalizedTitle) {
            problems.push({ code: 'same-title-supersedes', file: record.file, target: target.file, title: record.title });
          }
        }
      }
    }
  }

  const visiting = new Set();
  const visited = new Set();
  const reportCycle = (node, stack) => {
    if (visiting.has(node)) {
      const start = stack.indexOf(node);
      problems.push({ code: 'supersedes-cycle', files: [...stack.slice(start), node] });
      return;
    }
    if (visited.has(node)) return;
    visiting.add(node);
    for (const target of supersedesGraph.get(node) ?? []) reportCycle(target, [...stack, node]);
    visiting.delete(node);
    visited.add(node);
  };
  for (const node of supersedesGraph.keys()) reportCycle(node, []);

  return problems.sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
}

function compareCanonicalCandidates(left, right) {
  const date = String(right.date ?? '').localeCompare(String(left.date ?? ''));
  return date || right.file.localeCompare(left.file);
}

export function buildCanonicalMigrationPlan(records, { title, preferredFile } = {}) {
  const normalized = normalizeLearningTitle(title);
  const matches = records.filter((record) => record.normalizedTitle === normalized).sort(compareCanonicalCandidates);
  if (matches.length === 0) throw new Error(`No Learning matches canonical title '${title}'.`);
  const canonical = preferredFile
    ? matches.find((record) => record.file === preferredFile || path.posix.basename(record.file) === path.posix.basename(preferredFile))
    : matches[0];
  if (!canonical) throw new Error(`Preferred canonical file '${preferredFile}' does not match title '${title}'.`);
  const merged = matches.filter((record) => record.file !== canonical.file).map((record) => record.file).sort();
  return {
    canonicalTitle: canonical.title,
    canonicalFile: canonical.file,
    mergeFrom: merged,
    removeFromRecall: merged,
    relationshipDecision: 'merge-update-single-canonical',
    publishAction: 'maintainer-update-branch',
    requiresUserConfirmation: true
  };
}
