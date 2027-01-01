@echo off
cd /d "%~dp0"
node scripts\reglages-vercel.mjs
if errorlevel 1 goto fin
notepad reglages-vercel.env
exit /b
:fin
pause
