@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Please install the current Node.js LTS release.
  pause
  exit /b 1
)
node scripts/video-compressor/launch.mjs
if errorlevel 1 pause
