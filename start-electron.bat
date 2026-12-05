@echo off
setlocal
cd /d "%~dp0"

rem Preserve the profile used by the previous dev launcher.
set "MATH3D_DEV_USER_DATA_DIR=%TEMP%\math3d-electron-dev\C_Math3D"
set "ELECTRON_RUN_AS_NODE="
set "VITE_DEV_SERVER_URL="
set "MATH3D_E2E="

if not exist "%~dp0node_modules\electron\dist\electron.exe" goto missing_build
if not exist "%~dp0dist\main.js" goto missing_build
if not exist "%~dp0renderer\dist\index.html" goto missing_build
if not exist "%~dp0dist\build-identity.json" goto missing_build

start "" "%~dp0node_modules\electron\dist\electron.exe" . --user-data-dir="%MATH3D_DEV_USER_DATA_DIR%"
exit /b %errorlevel%

:missing_build
echo MATH3D build is missing. Run npm run build:core and try again.
pause
exit /b 1
