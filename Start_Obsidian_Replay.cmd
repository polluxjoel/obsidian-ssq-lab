@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 22 or newer is required: https://nodejs.org/
  pause
  exit /b 1
)
set HOST=127.0.0.1
set PORT=4192
echo Obsidian Replay V4.4.2-r2 is starting at http://127.0.0.1:4192/
echo Close this window to stop Obsidian Replay V4.4.2-r2.
if not "%OBSIDIAN_NO_OPEN%"=="1" start "" /b powershell.exe -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 35;$i++){try { $r=Invoke-RestMethod 'http://127.0.0.1:4192/healthz' -TimeoutSec 1;if($r.ready){Start-Process 'http://127.0.0.1:4192/';exit} } catch {}; Start-Sleep -Milliseconds 400}"
node.exe server\index.mjs
if errorlevel 1 pause
