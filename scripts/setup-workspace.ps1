[CmdletBinding()]
param(
  [string]$Profile,
  [string]$Role,
  [string]$Project,
  [string]$TeamRepo = 'git@github.com:PinkRainFlowerStone/vibotcode-teamai.git',
  [string]$Agent = 'codex',
  [ValidateSet('github', 'git')]
  [string]$Provider = 'github',
  [switch]$InheritUserScope,
  [switch]$NoInheritUserScope,
  [switch]$Reconfigure,
  [switch]$RepairPartition,
  [switch]$DryRun,
  [switch]$ListProfiles
)

$ErrorActionPreference = 'Stop'

if ($InheritUserScope -and $NoInheritUserScope) {
  throw 'Use either -InheritUserScope or -NoInheritUserScope, not both.'
}
if (($Role -and -not $Project) -or ($Project -and -not $Role)) {
  throw '-Role and -Project must be provided together.'
}
if ($Profile -and $Role) {
  throw 'Use either -Profile or -Role/-Project, not both.'
}

$node = (Get-Command node -ErrorAction Stop).Source
$entry = Join-Path $PSScriptRoot 'setup-workspace.mjs'
$arguments = @($entry, '--team-repo', $TeamRepo, '--agent', $Agent, '--provider', $Provider)

if ($Profile) {
  $arguments += @('--profile', $Profile)
}
if ($Role) {
  $arguments += @('--role', $Role, '--project', $Project)
}
if ($NoInheritUserScope) {
  $arguments += '--no-inherit-user-scope'
} elseif ($InheritUserScope) {
  $arguments += '--inherit-user-scope'
}
if ($Reconfigure) {
  $arguments += '--reconfigure'
}
if ($RepairPartition) {
  $arguments += '--repair-partition'
}
if ($DryRun) {
  $arguments += '--dry-run'
}
if ($ListProfiles) {
  $arguments += '--list-profiles'
}

& $node @arguments
exit $LASTEXITCODE
