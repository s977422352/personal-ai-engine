@echo off
setlocal
set "BIN_DIR=%~dp0"
if defined DEVENGINE_HOME (
  set "ROOT_DIR=%DEVENGINE_HOME%"
) else (
  for %%I in ("%BIN_DIR%..") do set "ROOT_DIR=%%~fI"
)
node "%ROOT_DIR%\scripts\lib\cli.js" %*
exit /b %ERRORLEVEL%
