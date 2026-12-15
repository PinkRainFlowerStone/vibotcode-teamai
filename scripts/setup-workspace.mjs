#!/usr/bin/env node

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import readline from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { detectRuntimePlatform, platformCommand } from './platform-runtime.mjs';
import { recoverCorruptWorkspacePartition } from './partition-recovery.mjs';
import {
  findActiveWorkspacePartition,
  findWorkspacePartition,
  parseDoctorReport,
  resolveUserScopeInheritance,
  validateDoctorReport,
  validateRecallCheck
} from './workspace-validation.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const teamRepoRoot = path.resolve(scriptDir, '..');
const profilesPath = path.join(scriptDir, 'workspace-profiles.json');
const rolesManifestPath = path.join(teamRepoRoot, 'manifest', 'roles.yaml');
const projectsManifestPath = path.join(teamRepoRoot, 'manifest', 'projects.yaml');
const runtimePlatform = detectRuntimePlatform();

function fail(message, exitCode = 1) {
  console.error(`Error: ${message}`);
  process.exit(exitCode);
}

function loadJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    fail(`Cannot read ${filePath}: ${error.message}`);
  }
}

function extractManifestIds(filePath, section) {
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `${section}:`);
  if (start < 0) {
    fail(`Manifest ${filePath} does not contain '${section}:'.`);
  }

  const ids = new Set();
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() && !/^\s/.test(line)) {
      break;
    }
    const match = line.match(/^\s*-\s+id:\s*([A-Za-z0-9-]+)\s*$/);
    if (match) {
      ids.add(match[1]);
    }
  }
  return ids;
}

function validateProfiles(config) {
  if (!config.defaults || !Array.isArray(config.profiles) || !Array.isArray(config.menu)) {
    fail('workspace-profiles.json must define defaults, profiles, and menu.');
  }

  const roleIds = extractManifestIds(rolesManifestPath, 'roles');
  const projectIds = extractManifestIds(projectsManifestPath, 'projects');
  const profileMap = new Map();
  const combinationMap = new Map();

  for (const profile of config.profiles) {
    if (!profile.id || !profile.name || !profile.role || !profile.project) {
      fail('Every profile must define id, name, role, and project.');
    }
    if (profileMap.has(profile.id)) {
      fail(`Duplicate profile id '${profile.id}'.`);
    }
    if (!roleIds.has(profile.role)) {
      fail(`Profile '${profile.id}' references missing Role '${profile.role}'.`);
    }
    if (!projectIds.has(profile.project)) {
      fail(`Profile '${profile.id}' references missing Project '${profile.project}'.`);
    }
    const combination = `${profile.role}\u0000${profile.project}`;
    if (combinationMap.has(combination)) {
      fail(`Profiles '${combinationMap.get(combination)}' and '${profile.id}' define the same Role/Project combination.`);
    }
    profileMap.set(profile.id, profile);
    combinationMap.set(combination, profile.id);
  }

  for (const item of config.menu) {
    const profileIds = item.profile ? [item.profile] : item.profiles;
    if (!item.name || !Array.isArray(profileIds) || profileIds.length === 0) {
      fail('Every menu item must define a name and at least one profile.');
    }
    for (const profileId of profileIds) {
      if (!profileMap.has(profileId)) {
        fail(`Menu item '${item.name}' references missing profile '${profileId}'.`);
      }
    }
  }

  return { profileMap, combinationMap };
}

function parseArgs(argv, defaults) {
  const options = {
    profile: null,
    role: null,
    project: null,
    teamRepo: defaults.teamRepo,
    agent: defaults.agent,
    provider: defaults.provider,
    inheritUserScope: defaults.inheritUserScope ?? 'auto',
    reconfigure: false,
    repairPartition: false,
    dryRun: false,
    listProfiles: false,
    help: false
  };

  const valueOptions = new Map([
    ['--profile', 'profile'],
    ['--role', 'role'],
    ['--project', 'project'],
    ['--team-repo', 'teamRepo'],
    ['--agent', 'agent'],
    ['--provider', 'provider']
  ]);

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (valueOptions.has(argument)) {
      if (index + 1 >= argv.length || argv[index + 1].startsWith('--')) {
        fail(`${argument} requires a value.`, 2);
      }
      options[valueOptions.get(argument)] = argv[index + 1];
      index += 1;
      continue;
    }
    switch (argument) {
      case '--inherit-user-scope':
        options.inheritUserScope = 'always';
        break;
      case '--no-inherit-user-scope':
        options.inheritUserScope = 'never';
        break;
      case '--reconfigure':
        options.reconfigure = true;
        break;
      case '--repair-partition':
        options.repairPartition = true;
        break;
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--list-profiles':
        options.listProfiles = true;
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
      default:
        fail(`Unknown option '${argument}'. Use --help for supported options.`, 2);
    }
  }

  if (!['github', 'git'].includes(options.provider)) {
    fail(`Provider must be 'github' or 'git', received '${options.provider}'.`, 2);
  }
  if ((options.role && !options.project) || (!options.role && options.project)) {
    fail('--role and --project must be provided together.', 2);
  }
  if (options.profile && options.role) {
    fail('Use either --profile or --role/--project, not both.', 2);
  }
  return options;
}

function printHelp() {
  console.log(`VibotCode TeamAI workspace setup

Usage:
  vibotcode-teamai-setup
  vibotcode-teamai-setup --profile <id> [options]
  node scripts/setup-workspace.mjs --role <role> --project <project> [options]

Options:
  --profile <id>              Select a validated team scenario without prompts
  --role <id>                 Legacy explicit Role; requires --project
  --project <id>              Legacy explicit Project; requires --role
  --team-repo <url>           Override the team repository
  --agent <id[,id]>           Agent tool(s), default: codex
  --provider <github|git>      Provider, default: github
  --inherit-user-scope        Inherit user resources when a valid user scope exists
  --no-inherit-user-scope     Disable user-scope inheritance
  --reconfigure               Pass --force to init for an existing workspace
  --repair-partition          Back up and quarantine a corrupt partition before init
  --dry-run                   Validate and print commands without executing TeamAI
  --list-profiles             List every supported non-interactive profile
  --help                      Show this help
`);
}

function commandLine(command, args) {
  return [command, ...args].map((value) => (/\s/.test(value) ? JSON.stringify(value) : value)).join(' ');
}

function run(command, args, { cwd, capture = false, allowFailure = false } = {}) {
  let executable = command;
  let executableArgs = args;
  let windowsVerbatimArguments = false;

  if (runtimePlatform.isWindows && /\.cmd$/i.test(command)) {
    const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
    executable = process.env.ComSpec || 'cmd.exe';
    const commandText = [quote(command), ...args.map(quote)].join(' ');
    executableArgs = ['/d', '/s', '/c', `"${commandText}"`];
    windowsVerbatimArguments = true;
  }

  const result = spawnSync(executable, executableArgs, {
    cwd,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    windowsHide: true,
    windowsVerbatimArguments
  });

  if (result.error) {
    if (allowFailure) {
      return result;
    }
    fail(`Could not run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0 && !allowFailure) {
    const detail = capture ? `${result.stderr || result.stdout || ''}`.trim() : '';
    fail(`${commandLine(command, args)} failed with exit code ${result.status}.${detail ? ` ${detail}` : ''}`);
  }
  return result;
}

function capture(command, args, cwd) {
  const result = run(command, args, { cwd, capture: true });
  return `${result.stdout || ''}${result.stderr || ''}`.trim();
}

function resolveWorkspaceRoot() {
  const result = run('git', ['rev-parse', '--show-toplevel'], {
    cwd: process.cwd(),
    capture: true,
    allowFailure: true
  });
  if (result.status !== 0) {
    fail('Run this command from inside the target business Git repository.');
  }
  return path.resolve(result.stdout.trim());
}

function samePath(left, right) {
  const normalize = (value) => {
    const resolved = fs.realpathSync.native(path.resolve(value)).replace(/[\\/]+$/, '');
    return runtimePlatform.isWindows ? resolved.toLowerCase() : resolved;
  };
  return normalize(left) === normalize(right);
}

function commandAvailable(command, cwd) {
  const result = run(runtimePlatform.locatorCommand, [command], { cwd, capture: true, allowFailure: true });
  return result.status === 0;
}

function runPreflight(workspaceRoot, options, config, selectedProfile, inheritance) {
  if (samePath(workspaceRoot, teamRepoRoot)) {
    fail('The TeamAI resource repository cannot be initialized as a business workspace. Run the command from the target business repository.');
  }
  if (fs.existsSync(path.join(workspaceRoot, 'teamai.yaml')) &&
      fs.existsSync(path.join(workspaceRoot, 'manifest', 'roles.yaml')) &&
      fs.existsSync(path.join(workspaceRoot, 'manifest', 'projects.yaml'))) {
    fail('The current Git repository looks like a TeamAI resource repository, not a business workspace.');
  }

  const nodeMajor = Number.parseInt(process.versions.node.split('.')[0], 10);
  if (nodeMajor < 20) {
    fail(`Node.js 20 or newer is required; current version is ${process.version}.`);
  }
  if (!commandAvailable('git', workspaceRoot)) {
    fail('Git is required but was not found on PATH.');
  }

  const teamaiCommand = platformCommand('teamai', runtimePlatform.id);
  if (!commandAvailable(teamaiCommand, workspaceRoot)) {
    fail(`TeamAI CLI ${config.defaults.teamaiVersion} is required but '${teamaiCommand}' was not found on PATH.`);
  }
  const installedVersion = capture(teamaiCommand, ['--version'], workspaceRoot).split(/\r?\n/).pop().trim();
  if (installedVersion !== config.defaults.teamaiVersion) {
    fail(`TeamAI CLI ${config.defaults.teamaiVersion} is required; current version is ${installedVersion || 'unknown'}.`);
  }

  if (runtimePlatform.isWindows) {
    const longPaths = run('git', ['config', '--get', 'core.longpaths'], {
      cwd: workspaceRoot,
      capture: true,
      allowFailure: true
    });
    if (longPaths.status !== 0 || longPaths.stdout.trim().toLowerCase() !== 'true') {
      fail("Git long path support is required. Run 'git config --global core.longpaths true', then retry.");
    }
  }

  if (options.provider === 'github') {
    if (!commandAvailable('gh', workspaceRoot)) {
      fail("Provider 'github' requires GitHub CLI 'gh'. Install and authenticate gh, or rerun with --provider git.");
    }
    const auth = run('gh', ['auth', 'status'], { cwd: workspaceRoot, capture: true, allowFailure: true });
    if (auth.status !== 0) {
      fail("Provider 'github' requires an authenticated gh session. Run 'gh auth login', or use --provider git.");
    }
  }

  console.log(`Detected platform: ${runtimePlatform.label} (${runtimePlatform.id})`);
  console.log(`Workspace root: ${workspaceRoot}`);
  console.log(`Selected profile: ${selectedProfile.id} (${selectedProfile.name})`);
  console.log(`Role: ${selectedProfile.role}`);
  console.log(`Project: ${selectedProfile.project}`);
  console.log(`Provider: ${options.provider}`);
  console.log(`Agent: ${options.agent}`);
  console.log(`User scope inheritance: ${inheritance.enabled ? 'enabled' : 'disabled'}`);
  console.log(inheritance.notice);
}

async function selectProfile(config, profileMap) {
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answers = terminal[Symbol.asyncIterator]();
  const ask = async (prompt) => {
    process.stdout.write(prompt);
    const answer = await answers.next();
    if (answer.done) {
      fail('Input ended before a selection was completed. No TeamAI command was executed.', 2);
    }
    return answer.value.trim();
  };
  try {
    console.log('VibotCode TeamAI 工作场景：');
    config.menu.forEach((item, index) => console.log(`  ${index + 1}. ${item.name}`));
    console.log('  0. 取消');
    const rawTopLevel = await ask('请选择工作场景: ');
    if (rawTopLevel === '0' || rawTopLevel.toLowerCase() === 'q') {
      return null;
    }
    const topLevelIndex = Number.parseInt(rawTopLevel, 10) - 1;
    if (!Number.isInteger(topLevelIndex) || topLevelIndex < 0 || topLevelIndex >= config.menu.length) {
      fail(`Invalid menu option '${rawTopLevel}'. No TeamAI command was executed.`, 2);
    }

    const menuItem = config.menu[topLevelIndex];
    if (menuItem.profile) {
      return profileMap.get(menuItem.profile);
    }

    console.log(`${menuItem.name}：`);
    menuItem.profiles.forEach((profileId, index) => {
      console.log(`  ${index + 1}. ${profileMap.get(profileId).name}`);
    });
    console.log('  0. 取消');
    const rawProfile = await ask('请选择具体平台或服务: ');
    if (rawProfile === '0' || rawProfile.toLowerCase() === 'q') {
      return null;
    }
    const profileIndex = Number.parseInt(rawProfile, 10) - 1;
    if (!Number.isInteger(profileIndex) || profileIndex < 0 || profileIndex >= menuItem.profiles.length) {
      fail(`Invalid menu option '${rawProfile}'. No TeamAI command was executed.`, 2);
    }
    return profileMap.get(menuItem.profiles[profileIndex]);
  } finally {
    terminal.close();
  }
}

function buildCommands(options, profile, teamaiCommand, inheritance) {
  const initArgs = [
    'init',
    options.teamRepo,
    '--provider', options.provider,
    '--role', profile.role,
    '--project', profile.project,
    '--agent', options.agent,
    inheritance.enabled ? '--inherit-user-scope' : '--no-inherit-user-scope'
  ];
  if (options.reconfigure) {
    initArgs.push('--force');
  }
  return [
    [teamaiCommand, initArgs],
    [teamaiCommand, ['roles', 'set', profile.role]],
    [teamaiCommand, ['projects', 'set', profile.project]],
    [teamaiCommand, ['pull']],
    [teamaiCommand, ['doctor', '--json']],
    [teamaiCommand, ['hooks', 'list']],
    [teamaiCommand, ['status']],
    [teamaiCommand, ['status', '--all']],
    [teamaiCommand, ['recall', '--check', `${profile.name} ${profile.project} project module entry architecture`]],
    [teamaiCommand, ['roles', 'list']],
    [teamaiCommand, ['projects', 'list']]
  ];
}

function checkExistingPartition(workspaceRoot, options, teamaiCommand) {
  const status = run(teamaiCommand, ['status', '--all'], {
    cwd: workspaceRoot,
    capture: true,
    allowFailure: true
  });
  const output = `${status.stdout || ''}${status.stderr || ''}`.trim();
  if (!output) return null;

  let partition;
  try {
    partition = findWorkspacePartition(output, workspaceRoot, runtimePlatform.id);
  } catch (error) {
    fail(`TeamAI preflight partition check failed: ${error.message}`);
  }
  if (!partition || !partition.state.toLowerCase().startsWith('corrupt')) return null;
  if (!options.repairPartition) {
    fail(`The existing TeamAI partition '${partition.slug}' is corrupt (${partition.state}). Re-run with --repair-partition to create a recovery backup before reinitialization.`);
  }

  let recovery;
  try {
    recovery = recoverCorruptWorkspacePartition({
      statusOutput: output,
      workspaceRoot,
      platform: runtimePlatform.id,
      apply: !options.dryRun
    });
  } catch (error) {
    fail(`TeamAI partition recovery failed: ${error.message}`);
  }
  console.log(`Partition recovery action: ${recovery.action}`);
  console.log(`Recovery backup: ${recovery.backupDirectory}`);
  if (options.dryRun) {
    console.log('Dry run: the corrupt partition was inspected but not moved or copied.');
    return recovery;
  }
  console.log(`Recovery report: ${recovery.reportPath}`);
  if (!recovery.repaired) {
    fail('The corrupt partition contains pending, dirty, ahead, or unreadable Learning data. A recovery copy was created, the original partition was left intact, and automatic reinitialization stopped. A maintainer must reconcile that knowledge first.');
  }
  console.log(`Corrupt partition quarantined at: ${recovery.partitionBackupPath}`);
  return recovery;
}

const config = loadJson(profilesPath);
const { profileMap, combinationMap } = validateProfiles(config);
const options = parseArgs(process.argv.slice(2), config.defaults);

if (options.help) {
  printHelp();
  process.exit(0);
}
if (options.listProfiles) {
  for (const profile of config.profiles) {
    console.log(`${profile.id}\t${profile.role}\t${profile.project}\t${profile.name}`);
  }
  process.exit(0);
}

let selectedProfile;
if (options.profile) {
  selectedProfile = profileMap.get(options.profile);
  if (!selectedProfile) {
    fail(`Unknown profile '${options.profile}'. Use --list-profiles to see valid values.`, 2);
  }
} else if (options.role) {
  const profileId = combinationMap.get(`${options.role}\u0000${options.project}`);
  if (!profileId) {
    fail(`Role '${options.role}' and Project '${options.project}' are not a supported team scenario.`, 2);
  }
  selectedProfile = profileMap.get(profileId);
} else {
  selectedProfile = await selectProfile(config, profileMap);
  if (!selectedProfile) {
    console.log('Cancelled. No TeamAI command was executed.');
    process.exit(0);
  }
}

const workspaceRoot = resolveWorkspaceRoot();
const inheritance = resolveUserScopeInheritance(options.inheritUserScope, os.homedir());
runPreflight(workspaceRoot, options, config, selectedProfile, inheritance);
const teamaiCommand = platformCommand('teamai', runtimePlatform.id);
checkExistingPartition(workspaceRoot, options, teamaiCommand);
const commands = buildCommands(options, selectedProfile, teamaiCommand, inheritance);

if (options.dryRun) {
  console.log('Dry run: no TeamAI command will be executed.');
  for (const [command, args] of commands) {
    console.log(`  ${commandLine(command, args)}`);
  }
  process.exit(0);
}

for (const [command, args] of commands.slice(0, 4)) {
  console.log(`\n> ${commandLine(command, args)}`);
  run(command, args, { cwd: workspaceRoot });
}

const doctorCommand = commands[4];
console.log(`\n> ${commandLine(...doctorCommand)}`);
const doctorResult = run(doctorCommand[0], doctorCommand[1], {
  cwd: workspaceRoot,
  capture: true,
  allowFailure: true
});
const doctorOutput = `${doctorResult.stdout || ''}${doctorResult.stderr || ''}`.trim();
if (doctorOutput) console.log(doctorOutput);
let doctorReport;
try {
  doctorReport = parseDoctorReport(doctorOutput);
} catch (error) {
  fail(error.message);
}
const doctorProblems = validateDoctorReport(doctorReport);
if (doctorResult.status !== 0 || doctorProblems.length > 0) {
  fail(`TeamAI doctor validation failed: ${doctorProblems.join('; ') || `exit code ${doctorResult.status}`}.`);
}

for (const [command, args] of commands.slice(5, 7)) {
  console.log(`\n> ${commandLine(command, args)}`);
  run(command, args, { cwd: workspaceRoot });
}

const statusAllCommand = commands[7];
console.log(`\n> ${commandLine(...statusAllCommand)}`);
const statusAllOutput = capture(statusAllCommand[0], statusAllCommand[1], workspaceRoot);
console.log(statusAllOutput);
let activePartition;
try {
  activePartition = findActiveWorkspacePartition(statusAllOutput, workspaceRoot, runtimePlatform.id);
} catch (error) {
  fail(`TeamAI partition validation failed: ${error.message}`);
}

const recallCommand = commands[8];
console.log(`\n> ${commandLine(...recallCommand)}`);
const recallOutput = capture(recallCommand[0], recallCommand[1], workspaceRoot);
console.log(recallOutput);
let recallResult;
try {
  recallResult = validateRecallCheck(recallOutput);
} catch (error) {
  fail(`TeamAI recall validation failed: ${error.message}`);
}

for (const [command, args] of commands.slice(9)) {
  console.log(`\n> ${commandLine(command, args)}`);
  run(command, args, { cwd: workspaceRoot });
}

console.log('\nTeamAI workspace setup completed.');
console.log(`Workspace root: ${workspaceRoot}`);
console.log(`Role: ${selectedProfile.role}`);
console.log(`Project: ${selectedProfile.project}`);
console.log(`Provider: ${options.provider}`);
console.log(`Agent: ${options.agent}`);
console.log(`Partition: ${activePartition.slug} [${activePartition.state}]`);
console.log(`Recall smoke check: ${recallResult}`);
if (options.agent.split(',').map((value) => value.trim()).includes('codex')) {
  console.log('Next: trust this repository and the TeamAI hooks in Codex, then open a new session from this repository.');
}
