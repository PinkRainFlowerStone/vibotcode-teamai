import process from 'node:process';

const PLATFORM_DEFINITIONS = Object.freeze({
  win32: Object.freeze({ label: 'Windows', locatorCommand: 'where.exe' }),
  darwin: Object.freeze({ label: 'macOS', locatorCommand: 'which' }),
  linux: Object.freeze({ label: 'Linux', locatorCommand: 'which' })
});

export function detectRuntimePlatform(platform = process.platform) {
  const definition = PLATFORM_DEFINITIONS[platform] || {
    label: `Unix (${platform})`,
    locatorCommand: 'which'
  };

  return Object.freeze({
    id: platform,
    label: definition.label,
    locatorCommand: definition.locatorCommand,
    isWindows: platform === 'win32',
    isMacOS: platform === 'darwin'
  });
}

export function platformCommand(command, platform = process.platform) {
  return platform === 'win32' ? `${command}.cmd` : command;
}
