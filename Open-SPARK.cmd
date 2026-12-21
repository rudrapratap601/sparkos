@echo off
setlocal
cd /d "%~dp0"
if not exist "dist\index.html" call npm.cmd run build:web
if not exist "dist\index.html" goto :error
node preview.mjs --open
if errorlevel 1 goto :error
exit /b 0
:error
echo SPARK OS could not start. Check that Node.js and the local dependencies are installed.
pause
