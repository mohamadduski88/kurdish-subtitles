@echo off
REM Kurdish Subtitles addon - Windows starter. Double-click this file.
cd /d "%~dp0"
echo Kurdish Subtitles addon
echo -----------------------
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is not installed yet. One-time setup:
  echo   1. Go to https://nodejs.org and download the LTS version.
  echo   2. Install it with the default options.
  echo   3. Double-click this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo First run: installing the addon's parts...
  call npm install
)
echo.
echo Starting the addon. Leave this window open while you watch.
echo In Stremio, paste this into the search bar at the top and press Enter:
echo.
echo     http://127.0.0.1:7000/manifest.json
echo.
echo Then click Install.
call npm start
pause
