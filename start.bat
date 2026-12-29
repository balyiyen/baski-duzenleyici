@echo off
cd /d "%~dp0"
if exist "Baski-Duzenleyici.exe" (
  start "" "Baski-Duzenleyici.exe"
  exit /b
)
if exist "Baski-Duzenleyici.html" (
  start "" "Baski-Duzenleyici.html"
  exit /b
)
if not exist "node_modules" call npm.cmd install
powershell -NoProfile -Command "Start-Sleep -Seconds 3; Start-Process 'http://127.0.0.1:5173/'"
call npm.cmd run dev
pause
