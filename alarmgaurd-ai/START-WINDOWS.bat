@echo off
cd /d "%~dp0"
title AlarmGaurd AI
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this file again.
  pause
  exit /b 1
)
if not exist node_modules\express (
  echo First start: installing. This needs internet and can take a few minutes.
  call npm install
  if errorlevel 1 (
    echo Installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
echo Open http://localhost:4000 in your browser. Keep this window open.
start "" /min cmd /c "timeout /t 4 >nul & start http://localhost:4000"
call npm start
pause
