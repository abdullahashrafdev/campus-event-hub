param(
    [int]$Port = 8000,
    [switch]$SkipDemo
)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Invoke-ProjectCommand {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program exited with code $LASTEXITCODE."
    }
}

Invoke-ProjectCommand docker @('compose', '--project-name', 'campus-event-hub', 'up', '-d', '--wait')
if (-not (Test-Path -LiteralPath '.venv\Scripts\python.exe')) {
    Invoke-ProjectCommand python @('-m', 'venv', '.venv')
}
$projectPython = (Resolve-Path -LiteralPath '.venv\Scripts\python.exe').Path
Invoke-ProjectCommand $projectPython @('-m', 'pip', 'install', '--disable-pip-version-check', '-r', 'backend\requirements.txt')

Push-Location -LiteralPath 'frontend'
try {
    $installedLock = Get-Item -LiteralPath 'node_modules\.package-lock.json' -ErrorAction SilentlyContinue
    $projectLock = Get-Item -LiteralPath 'package-lock.json'
    if (-not $installedLock -or $projectLock.LastWriteTimeUtc -gt $installedLock.LastWriteTimeUtc) {
        Invoke-ProjectCommand npm.cmd @('ci', '--no-audit', '--no-fund')
    }
    Invoke-ProjectCommand npm.cmd @('run', 'build')
} finally {
    Pop-Location
}

if (-not $SkipDemo) {
    Invoke-ProjectCommand $projectPython @('-m', 'backend.seed')
}
Write-Host "Campus Event Hub | http://127.0.0.1:$Port"
Invoke-ProjectCommand $projectPython @('-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', "$Port")
