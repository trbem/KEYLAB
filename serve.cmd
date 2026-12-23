@echo off
setlocal
cd /d "%~dp0"

rem KEYLAB LAN server: build, then listen on all network interfaces.
rem Usage: serve.cmd          -> port 3000
rem        serve.cmd 8080     -> custom port

set PORT=%~1
if "%PORT%"=="" set PORT=3000

where pnpm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] pnpm not found. Install Node.js 20.9+ and pnpm first.
  pause
  exit /b 1
)

echo [1/3] Installing dependencies...
call pnpm install
if errorlevel 1 goto :fail

echo [2/3] Production build...
call pnpm build
if errorlevel 1 goto :fail

echo.
echo [3/3] Starting on port %PORT%
echo   Local:  http://localhost:%PORT%
echo   LAN:
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do echo          http://%%a:%PORT%
echo.
echo   If other computers cannot open it, run in an admin PowerShell:
echo   New-NetFirewallRule -DisplayName "KEYLAB %PORT%" -Direction Inbound -Protocol TCP -LocalPort %PORT% -Action Allow
echo.
start "" http://localhost:%PORT%
call node scripts\next.mjs start --hostname 0.0.0.0 --port %PORT%
exit /b 0

:fail
echo [FAILED] Install or build did not pass. See the output above.
pause
exit /b 1
