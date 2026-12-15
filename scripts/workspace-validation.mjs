import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ANSI_PATTERN = /\u001b\[[0-?]*[ -/]*[@-~]/gu;

export function stripAnsi(value) {
  return String(value ?? '').replace(ANSI_PATTERN, '');
}

export function readUserScopeState(homeDirectory = os.homedir()) {
  const configPath = path.join(homeDirectory, '.teamai', 'config.yaml');
  if (!fs.existsSync(configPath)) {
    return { exists: false, valid: false, configPath };
  }

  try {
    const content = fs.readFileSync(configPath, 'utf8');
    const match = content.match(/^scope:\s*([^\s#]+)\s*(?:#.*)?$/mu);
    return {
      exists: true,
      valid: match?.[1] === 'user',
      configPath,
      scope: match?.[1] ?? null
    };
  } catch (error) {
    return { exists: true, valid: false, configPath, error: error.message };
  }
}

export function resolveUserScopeInheritance(preference = 'auto', homeDirectory = os.homedir()) {
  const normalized = preference === true ? 'always' : preference === false ? 'never' : preference;
  if (!['auto', 'always', 'never'].includes(normalized)) {
    throw new Error(`Unsupported user-scope inheritance preference '${preference}'.`);
  }

  const userScope = readUserScopeState(homeDirectory);
  if (normalized === 'never') {
    return { enabled: false, preference: normalized, userScope, notice: 'User-scope inheritance is disabled explicitly.' };
  }
  if (userScope.valid) {
    return { enabled: true, preference: normalized, userScope, notice: `Using the existing user scope at ${userScope.configPath}.` };
  }

  const reason = userScope.exists
    ? `The user config at ${userScope.configPath} is not a valid user scope.`
    : `No user scope exists at ${userScope.configPath}.`;
  return {
    enabled: false,
    preference: normalized,
    userScope,
    notice: `${reason} Continuing with workspace-only resources; no user-scope initialization is required.`
  };
}

export function parseDoctorReport(output) {
  const text = stripAnsi(output);
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) {
    throw new Error('TeamAI doctor did not return a JSON report.');
  }
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch (error) {
    throw new Error(`TeamAI doctor returned invalid JSON: ${error.message}`);
  }
}

export function validateDoctorReport(report) {
  const problems = [];
  if (report.scope !== 'project') {
    problems.push(`expected workspace scope (doctor reports it internally as 'project'), received '${report.scope ?? 'none'}'`);
  }
  if (report.ok !== true) {
    const failed = (report.checks ?? []).filter((check) => check.ok === false).map((check) => check.name);
    problems.push(failed.length > 0 ? `failed checks: ${failed.join('; ')}` : 'doctor reported ok=false');
  }
  const recallSetting = (report.memberSettings ?? []).find((setting) => setting.key === 'recallEnabled');
  if (recallSetting?.effective !== true) {
    problems.push('team recall is not enabled for this workspace');
  }
  return problems;
}

function comparablePath(value, platform) {
  const normalized = path.resolve(value).replace(/[\\/]+$/u, '');
  return platform === 'win32' ? normalized.toLowerCase() : normalized;
}

export function parseStatusPartitions(output) {
  const lines = stripAnsi(output).split(/\r?\n/u);
  const partitions = [];
  for (let index = 0; index < lines.length; index += 1) {
    const state = lines[index].match(/(?:^|\s)([A-Za-z0-9._-]+)\s{2,}\[([^\]]+)\]\s*$/u);
    if (!state) continue;
    const projectLine = lines.slice(index + 1, index + 4).find((line) => line.includes('project:')) ?? '';
    const project = projectLine.match(/project:\s*(.+?)(?:\s{2,}\((workspace|user)(?:\s+[^)]*)?\))?\s*$/u);
    partitions.push({
      slug: state[1],
      state: state[2],
      projectPath: project?.[1]?.trim() ?? null,
      scope: project?.[2] ?? null
    });
  }
  return partitions;
}

export function parseStatusDataRoot(output) {
  const text = stripAnsi(output);
  const match = text.match(/Project data partitions\s*\((.+?)\):\s*$/mu);
  return match?.[1]?.trim() ?? null;
}

export function findWorkspacePartition(output, workspaceRoot, platform = process.platform) {
  const expected = comparablePath(workspaceRoot, platform);
  const matching = parseStatusPartitions(output).filter((partition) =>
    partition.projectPath && comparablePath(partition.projectPath, platform) === expected
  );
  if (matching.length > 1) {
    throw new Error(`Expected at most one TeamAI partition for ${workspaceRoot}, found ${matching.length}.`);
  }
  return matching[0] ?? null;
}

export function findActiveWorkspacePartition(output, workspaceRoot, platform = process.platform) {
  const matching = findWorkspacePartition(output, workspaceRoot, platform);
  if (!matching) {
    throw new Error(`Expected exactly one TeamAI partition for ${workspaceRoot}, found 0.`);
  }
  if (matching.scope !== 'workspace') {
    throw new Error(`The current partition is '${matching.scope ?? 'unknown'}' scope, not workspace scope.`);
  }
  if (matching.state !== 'active') {
    throw new Error(`The current partition is '${matching.state}', not active.`);
  }
  return matching;
}

export function validateRecallCheck(output) {
  const text = stripAnsi(output).trim();
  if (text.includes('Nothing was searched:')) {
    throw new Error(`Recall could not read this workspace: ${text}`);
  }
  if (text.includes('Recall skips the older index')) {
    throw new Error(`Recall skipped an expected index: ${text}`);
  }
  const result = text.match(/^(RELEVANT|NOT_RELEVANT)\b/mu);
  if (!result) {
    throw new Error(`Recall smoke check returned an unexpected result: ${text || '(empty output)'}`);
  }
  return result[1];
}
