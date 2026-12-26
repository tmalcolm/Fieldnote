@echo off
setlocal
set "BUNDLE_DIR=%~dp0"
set "SERVER=%BUNDLE_DIR%bin\bagpipe-server-windows-amd64.exe"
set "SITE=%BUNDLE_DIR%site"

if not exist "%SITE%\index.html" (
  echo The offline app is missing site\index.html.
  pause
  exit /b 1
)

if not exist "%SERVER%" (
  echo The bundled Windows server was not found.
  pause
  exit /b 1
)

"%SERVER%" --root "%SITE%" --open-browser
if errorlevel 1 (
  echo The offline app could not start.
  pause
)
