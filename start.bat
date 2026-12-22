@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js from https://nodejs.org and run again & pause & exit /b)
start "" http://localhost:3000
node server.mjs
pause
