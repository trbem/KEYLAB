@echo off
setlocal
rem ============================================================
rem  KEYLAB LAN server setup
rem  Registers a scheduled task that starts the site at boot.
rem  Right-click this file -> "Run as administrator".
rem ============================================================

set "PS_ARGS=-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""C:\Users\user\Desktop\jianp\scripts\serve-service.ps1"""
set "TASK=KEYLAB Server"

net session >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Please right-click this file and choose "Run as administrator".
  echo.
  echo   Right-click  setup-server-task.cmd  --^>  Run as administrator
  echo.
  pause
  exit /b 1
)

schtasks /Create /TN "%TASK%" /TR "powershell.exe %PS_ARGS%" /SC ONSTART /RU "%USERNAME%" /RL LIMITED /F
if errorlevel 1 (
  echo [ERROR] Could not create the scheduled task.
  pause
  exit /b 1
)

schtasks /Query /TN "%TASK%" /FO LIST

echo.
echo Starting the task now...
schtasks /Run /TN "%TASK%"
if errorlevel 1 (
  echo [WARN] Task created but could not be started automatically.
  echo        It will start on the next reboot.
  pause
  exit /b 1
)

echo.
echo Waiting for http://localhost:3000 ...
powershell -NoProfile -Command "$ok=$false; for($i=0;$i -lt 90;$i++){ try { $r=Invoke-WebRequest -Uri 'http://127.0.0.1:3000/' -UseBasicParsing -TimeoutSec 3; if($r.StatusCode -eq 200){ $ok=$true; break } } catch {}; Start-Sleep -Seconds 2 }; if($ok){ Write-Host 'OK: KEYLAB is running on http://<this-PC-IP>:3000' } else { Write-Host 'TIMEOUT: check logs\server.log'; exit 1 }"

echo.
echo Done. The site will start automatically every time this PC boots.
echo Local:  http://localhost:3000
echo LAN:    http://10.1.41.99:3000
echo.
pause
exit /b 0