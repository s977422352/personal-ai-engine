@echo off
setlocal
set "BIN_DIR=%~dp0"
if defined PDE_HOME (
  set "ROOT_DIR=%PDE_HOME%"
) else (
  for %%I in ("%BIN_DIR%..") do set "ROOT_DIR=%%~fI"
)
node "%ROOT_DIR%\scripts\lib\cli.js" %*
exit /b %ERRORLEVEL%
