# KEYLAB 常驻服务器启动脚本
# 由计划任务 "KEYLAB Server" 在开机时调用，也可以手动运行：
#     powershell -ExecutionPolicy Bypass -File scripts\serve-service.ps1
#
# 行为：
#   1. 切换到项目目录；
#   2. 安装依赖（已安装时很快）；
#   3. 生产构建（构建失败时保留上一次可用的产物并继续启动）；
#   4. 以 0.0.0.0:3000 启动 Next.js 生产服务器；
#   5. 输出同时写入 logs\server.log，便于排查。

param(
  [int]$Port = 3000,
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Continue'

$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir 'server.log'

function Write-Log([string]$message) {
  $line = ('[{0}] {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $message)
  try { Add-Content -Path $log -Value $line -Encoding UTF8 -ErrorAction Stop } catch { }
  Write-Host $line
}

Set-Location $root
Write-Log ('KEYLAB server starting, cwd={0}, port={1}' -f $root, $Port)

# 清理过大的日志（超过 5 MB 时轮转一次）
if ((Test-Path $log) -and ((Get-Item $log).Length -gt 5MB)) {
  Move-Item -Path $log -Destination (Join-Path $logDir 'server.log.1') -Force
  Write-Log 'log rotated'
}

$pnpm = (Get-Command pnpm.cmd -ErrorAction SilentlyContinue).Source
if (-not $pnpm) { $pnpm = (Get-Command pnpm -ErrorAction SilentlyContinue).Source }
if (-not $pnpm) {
  Write-Log 'ERROR: pnpm not found in PATH'
  exit 1
}

if (-not (Test-Path (Join-Path $root 'node_modules\next\dist\bin\next'))) {
  Write-Log 'installing dependencies'
  & $pnpm install 2>&1 | ForEach-Object { Write-Log $_ }
}

if (-not $SkipBuild) {
  Write-Log 'production build'
  & $pnpm run build 2>&1 | ForEach-Object { Write-Log $_ }
  if ($LASTEXITCODE -ne 0) {
    if (Test-Path (Join-Path $root '.next\BUILD_ID')) {
      Write-Log 'build failed, continuing with previous build output'
    } else {
      Write-Log 'ERROR: build failed and no previous build output exists'
      exit 1
    }
  }
}

Write-Log ('starting next start on 0.0.0.0:{0}' -f $Port)
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
& $node (Join-Path $root 'scripts\next.mjs') start --hostname 0.0.0.0 --port $Port 2>&1 | ForEach-Object { Write-Log $_ }

Write-Log 'server process exited'
exit $LASTEXITCODE