#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { validateRecallRuleSet } from './recall-rule-contract.mjs';
import { validateLearningGovernance } from './learning-governance-contract.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageManifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

function fail(message) {
  console.error(`Error: ${message}`);
  process.exitCode = 1;
}

function parseInlineList(value, source, lineNumber) {
  const trimmed = value.trim();
  if (trimmed === '[]') return [];
  if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) {
    fail(`${source}:${lineNumber} must use an inline namespace list.`);
    return [];
  }
  return trimmed.slice(1, -1).split(',').map((item) => item.trim()).filter(Boolean);
}

function parseManifest(relativePath, collection) {
  const source = path.join(root, relativePath);
  const lines = fs.readFileSync(source, 'utf8').split(/\r?\n/u);
  if (lines[0]?.trim() !== 'version: 1') {
    fail(`${relativePath} must start with version: 1 for TeamAI CLI 0.31.0.`);
  }
  if (!lines.some((line) => line.trim() === `${collection}:`)) {
    fail(`${relativePath} does not declare ${collection}.`);
  }

  const items = [];
  let current = null;
  let inResources = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const itemMatch = line.match(/^  - id:\s*([A-Za-z0-9-]+)\s*$/u);
    if (itemMatch) {
      current = { id: itemMatch[1], resources: {} };
      items.push(current);
      inResources = false;
      continue;
    }
    if (!current) continue;
    if (/^    resources:\s*$/u.test(line)) {
      inResources = true;
      continue;
    }
    if (/^    [A-Za-z]/u.test(line)) {
      inResources = false;
      continue;
    }
    if (!inResources) continue;
    const resourceMatch = line.match(/^      ([A-Za-z][A-Za-z0-9_-]*):\s*(.+?)\s*$/u);
    if (resourceMatch) {
      current.resources[resourceMatch[1]] = parseInlineList(resourceMatch[2], relativePath, index + 1);
    }
  }
  return items;
}

function directories(relativePath) {
  const directory = path.join(root, relativePath);
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

const roles = parseManifest('manifest/roles.yaml', 'roles');
const projects = parseManifest('manifest/projects.yaml', 'projects');
const declarations = [...roles, ...projects];
const roleIds = new Set(roles.map((item) => item.id));
const projectIds = new Set(projects.map((item) => item.id));

for (const role of roles) {
  if (!(role.resources.knowledge ?? []).includes('common')) {
    fail(`Role '${role.id}' must receive common knowledge so Learning publication governance is always delivered.`);
  }
  if (!(role.resources.skills ?? []).includes('common')) {
    fail(`Role '${role.id}' must receive common skills so Learning publication governance is always available.`);
  }
}

const axes = {
  knowledge: ['rules', 'agentsmd'],
  skills: ['skills'],
  agents: ['agents'],
  docs: ['docs'],
  workflows: ['workflows'],
  learnings: ['learnings'],
  env: ['env'],
  hooks: ['hooks'],
  mcp: ['mcp'],
  models: ['models']
};

for (const [axis, resourceRoots] of Object.entries(axes)) {
  const declared = new Set(declarations.flatMap((item) => item.resources[axis] ?? []));
  for (const namespace of declared) {
    if (!resourceRoots.some((resourceRoot) => fs.existsSync(path.join(root, resourceRoot, namespace)))) {
      fail(`${axis} namespace '${namespace}' has no matching directory under ${resourceRoots.join(' or ')}.`);
    }
  }
  const existing = new Set(resourceRoots.flatMap((resourceRoot) => directories(resourceRoot)
    .filter((namespace) => !(resourceRoot === 'rules' && namespace === 'teamai-recall'))));
  for (const namespace of existing) {
    if (!declared.has(namespace)) {
      fail(`${resourceRoots.join('/')} namespace '${namespace}' is not declared by any role or project on axis '${axis}'.`);
    }
  }
}

const profilesConfig = JSON.parse(fs.readFileSync(path.join(root, 'scripts/workspace-profiles.json'), 'utf8'));
const profileIds = new Set();
const combinations = new Set();
const coveredRoles = new Set();
const coveredProjects = new Set();

for (const profile of profilesConfig.profiles ?? []) {
  if (profileIds.has(profile.id)) fail(`Duplicate profile id '${profile.id}'.`);
  profileIds.add(profile.id);
  if (!roleIds.has(profile.role)) fail(`Profile '${profile.id}' references unknown role '${profile.role}'.`);
  if (!projectIds.has(profile.project)) fail(`Profile '${profile.id}' references unknown project '${profile.project}'.`);
  const pair = `${profile.role}\0${profile.project}`;
  if (combinations.has(pair)) fail(`Duplicate role/project combination '${profile.role} + ${profile.project}'.`);
  combinations.add(pair);
  coveredRoles.add(profile.role);
  coveredProjects.add(profile.project);
}

for (const role of roleIds) if (!coveredRoles.has(role)) fail(`Role '${role}' has no workspace profile.`);
for (const project of projectIds) if (!coveredProjects.has(project)) fail(`Project '${project}' has no workspace profile.`);

for (const item of profilesConfig.menu ?? []) {
  for (const profileId of item.profile ? [item.profile] : item.profiles ?? []) {
    if (!profileIds.has(profileId)) fail(`Menu '${item.name}' references unknown profile '${profileId}'.`);
  }
}

if (profilesConfig.defaults?.teamaiVersion !== '0.31.0') {
  fail('workspace-profiles.json must lock teamaiVersion to 0.31.0.');
}

const recallRuleDirectory = path.join(root, 'rules', 'teamai-recall');
for (const problem of validateRecallRuleSet(recallRuleDirectory)) {
  fail(`rules/teamai-recall: ${problem}.`);
}

for (const problem of validateLearningGovernance(root)) {
  fail(`learning governance: ${problem}.`);
}

for (const relativePath of [
  'scripts/learning-catalog.mjs',
  'scripts/learning-maintenance.mjs',
  'scripts/partition-recovery.mjs'
]) {
  if (!fs.existsSync(path.join(root, relativePath))) fail(`${relativePath} is required.`);
}
if (packageManifest.bin?.['vibotcode-teamai-learning'] !== 'scripts/learning-maintenance.mjs') {
  fail('package.json must expose vibotcode-teamai-learning through scripts/learning-maintenance.mjs.');
}

if (process.exitCode) process.exit();
console.log(`Validated ${roles.length} roles, ${projects.length} projects, ${profileIds.size} profiles and all resource namespaces.`);
