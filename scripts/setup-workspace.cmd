@echo off
setlocal
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 20 or newer is required. Install Node.js, then retry. 1>&2
  exit /b 1
)
node "%~dp0setup-workspace.mjs" %*
exit /b %errorlevel%
