#!/usr/bin/env node

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { detectRuntimePlatform, platformCommand } from './platform-runtime.mjs';

const scriptPath = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(scriptPath);
const presetsPath = path.join(scriptDir, 'mcp-session-presets.json');
const runtimePlatform = detectRuntimePlatform();

function fail(message, exitCode = 1) {
  console.error(`Error: ${message}`);
  process.exit(exitCode);
}

function loadPresets() {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(presetsPath, 'utf8'));
  } catch (error) {
    fail(`Cannot read ${presetsPath}: ${error.message}`);
  }
  if (data.version !== 1 || !data.tools || typeof data.tools !== 'object') {
    fail('mcp-session-presets.json must define version 1 and a tools object.');
  }
  for (const [id, preset] of Object.entries(data.tools)) {
    const server = preset?.server;
    if (!preset.description || !server?.name || !['http', 'stdio'].includes(server.transport)) {
      fail(`MCP preset '${id}' is incomplete.`);
    }
    if (server.transport === 'http' && !server.url) {
      fail(`HTTP MCP preset '${id}' must define url.`);
    }
    if (server.transport === 'stdio' && !server.command) {
      fail(`stdio MCP preset '${id}' must define command.`);
    }
  }
  return data;
}

function parseArgs(argv, availableTools) {
  const options = {
    tools: [],
    prompt: null,
    interactive: false,
    dryRun: false,
    validate: false,
    list: false,
    help: false,
    codexArgs: []
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--') {
      options.codexArgs.push(...argv.slice(index + 1));
      break;
    }
    if (argument === '--tool' || argument === '--prompt') {
      if (index + 1 >= argv.length || argv[index + 1].startsWith('--')) {
        fail(`${argument} requires a value.`, 2);
      }
      const value = argv[index + 1];
      if (argument === '--tool') {
        options.tools.push(...value.split(',').map((item) => item.trim()).filter(Boolean));
      } else {
        options.prompt = value;
      }
      index += 1;
      continue;
    }
    switch (argument) {
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--interactive':
        options.interactive = true;
        break;
      case '--validate':
        options.validate = true;
        break;
      case '--list':
        options.list = true;
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
      default:
        if (argument.startsWith('-')) {
          fail(`Unknown option '${argument}'. Use --help for supported options.`, 2);
        }
        options.tools.push(...argument.split(',').map((item) => item.trim()).filter(Boolean));
    }
  }

  options.tools = [...new Set(options.tools)];
  for (const tool of options.tools) {
    if (!availableTools.has(tool)) {
      fail(`Unknown MCP tool '${tool}'. Valid tools: ${[...availableTools].join(', ')}.`, 2);
    }
  }
  return options;
}

function printHelp() {
  console.log(`VibotCode frontend MCP session launcher

Usage:
  vibotcode-teamai-mcp <tool> [tool...] [options]
  vibotcode-teamai-mcp --tool <tool[,tool]> [options]

Tools:
  context7          Framework and library documentation
  playwright        Browser interaction and flow verification
  chrome-devtools   Console, Network and runtime diagnostics

Options:
  --prompt <text>   Run the task non-interactively and print the final result
  --interactive     Start an interactive Codex session instead
  --dry-run         Print the generated Codex command without starting it
  --validate        Validate every preset and exit
  --list            List available MCP tools and exit
  --                Pass remaining arguments to Codex (interactive mode only)
  --help            Show this help

With --prompt, the helper runs ephemeral in a disposable workspace so an Agent
can call it from the current conversation and use its result. The business repo
is outside its writable root. No TeamAI project or persistent config is changed.`);
}

function run(command, args, { cwd, capture = false, allowFailure = false, ignoreStdin = false, env } = {}) {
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
    encoding: capture ? 'utf8' : undefined,
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : [ignoreStdin ? 'ignore' : 'inherit', 'inherit', 'inherit'],
    env,
    windowsHide: true,
    windowsVerbatimArguments
  });

  if (result.error && !allowFailure) {
    fail(`Could not run ${command}: ${result.error.message}`);
  }
  if (result.status !== 0 && !allowFailure) {
    const detail = capture ? `${result.stderr || result.stdout || ''}`.trim() : '';
    fail(`${command} failed with exit code ${result.status}.${detail ? ` ${detail}` : ''}`, result.status ?? 1);
  }
  return result;
}

function commandAvailable(command, cwd) {
  return run(runtimePlatform.locatorCommand, [command], { cwd, capture: true, allowFailure: true }).status === 0;
}

function commandPaths(command, cwd) {
  const result = run(runtimePlatform.locatorCommand, [command], { cwd, capture: true, allowFailure: true });
  if (result.status !== 0) return [];
  return result.stdout.split(/\r?\n/u).map((value) => value.trim()).filter(Boolean);
}

function selectCodexCommand(workspaceRoot, nonInteractive) {
  const candidates = [];
  if (process.env.CODEX_BIN) candidates.push(process.env.CODEX_BIN);
  if (runtimePlatform.isWindows) {
    candidates.push(...commandPaths('codex.exe', workspaceRoot));
    candidates.push(...commandPaths('codex.cmd', workspaceRoot));
    candidates.push(...commandPaths('codex', workspaceRoot));
  } else {
    candidates.push(...commandPaths('codex', workspaceRoot));
  }

  for (const candidate of [...new Set(candidates)]) {
    const result = run(candidate, ['exec', '--help'], {
      cwd: workspaceRoot,
      capture: true,
      allowFailure: true
    });
    if (result.status !== 0) continue;
    if (!nonInteractive) return candidate;
    const help = `${result.stdout || ''}\n${result.stderr || ''}`;
    if (help.includes('--ephemeral') && help.includes('--approve-for-me')) return candidate;
  }

  if (nonInteractive) {
    fail('Natural-language MCP calls require a Codex build whose exec command supports --ephemeral and --approve-for-me. Update Codex Desktop/CLI or set CODEX_BIN to a compatible executable.');
  }
  fail('Codex CLI is required but was not found on PATH.');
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

function supportsChromeDevtools(nodeVersion) {
  const [major, minor = 0] = nodeVersion.split('.').map((value) => Number.parseInt(value, 10));
  if (major === 20) return minor >= 19;
  if (major === 22) return minor >= 12;
  return major >= 23;
}

function chromeAvailable(workspaceRoot) {
  const configured = process.env.CHROME_PATH;
  if (configured && fs.existsSync(configured)) return true;

  if (runtimePlatform.isWindows) {
    const candidates = [
      process.env.PROGRAMFILES,
      process.env['PROGRAMFILES(X86)'],
      process.env.LOCALAPPDATA
    ].filter(Boolean).map((root) => path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    return candidates.some((candidate) => fs.existsSync(candidate)) || commandAvailable('chrome.exe', workspaceRoot);
  }
  if (runtimePlatform.isMacOS) {
    return fs.existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
  }
  return ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser']
    .some((command) => commandAvailable(command, workspaceRoot));
}

function playwrightBrowserExecutable(workspaceRoot) {
  const configured = process.env.PLAYWRIGHT_BROWSER_PATH;
  if (configured && fs.existsSync(configured)) return path.resolve(configured);

  if (runtimePlatform.isWindows) {
    const roots = [
      process.env.PROGRAMFILES,
      process.env['PROGRAMFILES(X86)'],
      process.env.LOCALAPPDATA
    ].filter(Boolean);
    const candidates = roots.flatMap((root) => [
      path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    ]);
    return candidates.find((candidate) => fs.existsSync(candidate)) || null;
  }
  if (runtimePlatform.isMacOS) {
    const candidates = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
    ];
    return candidates.find((candidate) => fs.existsSync(candidate)) || null;
  }
  for (const command of ['google-chrome-stable', 'google-chrome', 'microsoft-edge', 'chromium', 'chromium-browser']) {
    const [candidate] = commandPaths(command, workspaceRoot);
    if (candidate) return candidate;
  }
  return null;
}

function expandPreset(value) {
  if (typeof value === 'string') {
    return value.replaceAll('${SCRIPT_DIR}', scriptDir);
  }
  if (Array.isArray(value)) return value.map(expandPreset);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, expandPreset(item)]));
  }
  return value;
}

function tomlString(value) {
  return JSON.stringify(String(value));
}

function tomlArray(values) {
  return `[${values.map(tomlString).join(', ')}]`;
}

function tomlInlineTable(entries) {
  return `{ ${Object.entries(entries).map(([key, value]) => `${tomlString(key)} = ${tomlString(value)}`).join(', ')} }`;
}

function tomlKeySegment(value) {
  return /^[A-Za-z0-9_-]+$/u.test(value) ? value : tomlString(value);
}

function serverOverrides(rawServer, { playwrightExecutable } = {}) {
  const server = expandPreset(rawServer);
  if (server.name === 'playwright' && playwrightExecutable) {
    server.args = [...(server.args || []), '--executable-path', playwrightExecutable];
  }
  const prefix = `mcp_servers.${tomlKeySegment(server.name)}`;
  const overrides = [`${prefix}.enabled=true`];

  if (server.transport === 'http') {
    overrides.push(`${prefix}.url=${tomlString(server.url)}`);
    const literalHeaders = {};
    const envHeaders = {};
    for (const [header, value] of Object.entries(server.headers || {})) {
      const match = String(value).match(/^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/);
      if (match) {
        if (process.env[match[1]]) envHeaders[header] = match[1];
      } else {
        literalHeaders[header] = value;
      }
    }
    if (Object.keys(literalHeaders).length > 0) {
      overrides.push(`${prefix}.http_headers=${tomlInlineTable(literalHeaders)}`);
    }
    if (Object.keys(envHeaders).length > 0) {
      overrides.push(`${prefix}.env_http_headers=${tomlInlineTable(envHeaders)}`);
    }
  } else {
    overrides.push(`${prefix}.command=${tomlString(server.command)}`);
    overrides.push(`${prefix}.args=${tomlArray(server.args || [])}`);
    if (server.env && Object.keys(server.env).length > 0) {
      overrides.push(`${prefix}.env=${tomlInlineTable(server.env)}`);
    }
  }

  if (server.timeout !== undefined) {
    overrides.push(`${prefix}.startup_timeout_sec=${Math.ceil(server.timeout / 1000)}`);
  }
  return overrides;
}

function configMcpNames(workspaceRoot) {
  const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
  const configPaths = [
    path.join(codexHome, 'config.toml'),
    path.join(workspaceRoot, '.codex', 'config.toml')
  ];
  const names = new Set();
  const sectionPattern = /^\s*\[\s*mcp_servers\.((?:"(?:\\.|[^"])*")|(?:'[^']*')|(?:[A-Za-z0-9_-]+))\s*\]\s*$/u;

  for (const configPath of configPaths) {
    if (!fs.existsSync(configPath)) continue;
    const content = fs.readFileSync(configPath, 'utf8');
    let currentName = null;
    for (const line of content.split(/\r?\n/u)) {
      const match = line.match(sectionPattern);
      if (match) {
        const rawName = match[1];
        if (rawName.startsWith('"')) currentName = JSON.parse(rawName);
        else if (rawName.startsWith("'")) currentName = rawName.slice(1, -1);
        else currentName = rawName;
        continue;
      }
      if (/^\s*\[/u.test(line)) {
        currentName = null;
        continue;
      }
      if (currentName && /^\s*(?:command|url)\s*=/u.test(line)) names.add(currentName);
    }
  }
  return names;
}

function isolationOverrides(workspaceRoot, selectedTools) {
  const selectedNames = new Set(selectedTools.map((tool) => presets.tools[tool].server.name));
  const dynamicBuiltInNames = new Set(['codex_app', 'codex_apps', 'cua_repl', 'node_repl']);
  const overrides = [
    'features.plugins=false',
    'features.remote_plugin=false',
    'features.hooks=false',
    'features.browser_use=false',
    'features.computer_use=false',
    'features.in_app_browser=false',
    'features.workspace_dependencies=false',
    'features.image_generation=false',
    'features.goals=false'
  ];
  for (const name of configMcpNames(workspaceRoot)) {
    if (!selectedNames.has(name) && !dynamicBuiltInNames.has(name)) {
      overrides.push(`mcp_servers.${tomlKeySegment(name)}.enabled=false`);
    }
  }
  return overrides;
}

function validateEnvironment(options, presets, workspaceRoot, playwrightExecutable) {
  for (const tool of options.tools) {
    const server = presets.tools[tool].server;
    for (const requirement of server.requires || []) {
      const command = requirement === 'npx'
        ? platformCommand('npx', runtimePlatform.id)
        : requirement;
      if (!commandAvailable(command, workspaceRoot)) {
        fail(`MCP tool '${tool}' requires '${requirement}' on PATH.`);
      }
    }
  }
  if (options.tools.includes('playwright') && !playwrightExecutable) {
    fail('Playwright MCP requires Chrome, Edge, or another compatible browser. Install one or set PLAYWRIGHT_BROWSER_PATH to its executable, then retry.');
  }
  if (options.tools.includes('chrome-devtools') && !supportsChromeDevtools(process.versions.node)) {
    fail(`Chrome DevTools MCP requires Node.js ^20.19.0, ^22.12.0, or >=23; current version is ${process.version}.`);
  }
  if (options.tools.includes('chrome-devtools') && !chromeAvailable(workspaceRoot)) {
    fail('Chrome DevTools MCP requires stable Google Chrome. Install Chrome or set CHROME_PATH to its executable, then retry.');
  }
}

function printableCommand(command, args) {
  const quote = (value) => /[\s"']/u.test(value) ? JSON.stringify(value) : value;
  return [command, ...args].map(quote).join(' ');
}

function helperPrompt(tools, userPrompt) {
  return [
    '你是 VibotCode 当前会话启动的临时隔离 MCP 辅助进程。',
    `本进程已经启用以下 MCP：${tools.join(', ')}。直接调用已启用的 MCP 完成任务。`,
    '禁止再次运行 vibotcode-teamai-mcp、teamai、codex，禁止启动新的代理或子会话。',
    '你的可写工作区是一次性临时目录。只收集资料、检查页面或诊断运行时，不修改业务仓库文件，不执行提交、推送或其他持久化操作。',
    '若需要登录、人工操作、缺失浏览器或缺少外部环境，停止并明确说明阻塞条件，不要猜测结果。',
    '最终只输出可供父会话使用的结论、关键证据、失败项和建议的下一步，不重复这些约束。',
    '',
    '任务：',
    userPrompt
  ].join('\n');
}

const presets = loadPresets();
const availableTools = new Set(Object.keys(presets.tools));
const options = parseArgs(process.argv.slice(2), availableTools);

if (options.help) {
  printHelp();
  process.exit(0);
}
if (options.list) {
  for (const [id, preset] of Object.entries(presets.tools)) {
    console.log(`${id}\t${preset.description}`);
  }
  process.exit(0);
}
if (options.validate) {
  for (const [id, preset] of Object.entries(presets.tools)) {
    const overrides = serverOverrides(preset.server);
    if (overrides.some((value) => value.includes('${'))) {
      fail(`MCP preset '${id}' left an unresolved placeholder in the Codex overrides.`);
    }
  }
  console.log(`Validated ${availableTools.size} MCP session presets.`);
  process.exit(0);
}
if (options.tools.length === 0) {
  printHelp();
  fail('Select at least one MCP tool.', 2);
}

const nonInteractive = options.prompt !== null && !options.interactive;
if (nonInteractive && options.codexArgs.length > 0) {
  fail('Codex argument passthrough after -- is disabled for non-interactive helpers. Use --interactive only when a separately controlled session is required.', 2);
}

const workspaceRoot = resolveWorkspaceRoot();
const codexCommand = selectCodexCommand(workspaceRoot, nonInteractive);
const playwrightExecutable = options.tools.includes('playwright')
  ? playwrightBrowserExecutable(workspaceRoot)
  : null;

if (!options.dryRun) validateEnvironment(options, presets, workspaceRoot, playwrightExecutable);

let resultDir = null;
let resultPath = null;
let executionRoot = workspaceRoot;
if (nonInteractive) {
  if (options.dryRun) {
    executionRoot = '<temporary-helper-workspace>';
    resultPath = '<temporary-last-message-file>';
  } else {
    resultDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibotcode-mcp-'));
    executionRoot = resultDir;
    resultPath = path.join(resultDir, 'last-message.txt');
  }
}

const codexArgs = ['-C', executionRoot];
if (nonInteractive) {
  for (const override of isolationOverrides(workspaceRoot, options.tools)) {
    codexArgs.push('-c', override);
  }
}
for (const tool of options.tools) {
  for (const override of serverOverrides(presets.tools[tool].server, { playwrightExecutable })) {
    codexArgs.push('-c', override);
  }
}
if (nonInteractive) {
  codexArgs.push('exec', '--ephemeral', '--approve-for-me', '--skip-git-repo-check', '--color', 'never');
  codexArgs.push('--output-last-message', resultPath);
  codexArgs.push(helperPrompt(options.tools, options.prompt));
} else {
  codexArgs.push(...options.codexArgs);
  if (options.prompt !== null) codexArgs.push(options.prompt);
}

console.log(`Detected platform: ${runtimePlatform.label} (${runtimePlatform.id})`);
console.log(`Selected MCP tools: ${options.tools.join(', ')}`);
console.log(`Mode: ${nonInteractive ? 'non-interactive isolated helper' : 'interactive session'}`);
if (options.dryRun) {
  console.log('Dry run: no Codex session will be started and no config will be written.');
  console.log(printableCommand(codexCommand, codexArgs));
  process.exit(0);
}

const result = run(codexCommand, codexArgs, {
  cwd: executionRoot,
  allowFailure: true,
  capture: nonInteractive,
  ignoreStdin: nonInteractive,
  env: nonInteractive ? { ...process.env, TEAMAI_HOOKS_DISABLED: '1' } : process.env
});

if (nonInteractive) {
  const finalMessage = resultPath && fs.existsSync(resultPath)
    ? fs.readFileSync(resultPath, 'utf8').trim()
    : '';
  if (resultDir) fs.rmSync(resultDir, { recursive: true, force: true });
  if (result.status === 0 && finalMessage) {
    console.log(finalMessage);
  } else {
    const detail = `${result.stderr || result.stdout || ''}`.trim();
    if (detail) console.error(detail);
  }
}
process.exit(result.status ?? 1);
