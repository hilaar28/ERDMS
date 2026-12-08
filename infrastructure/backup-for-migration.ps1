[CmdletBinding()]
param(
  [string]$OutputDirectory,
  [switch]$LeaveServicesStopped
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $PSScriptRoot '.env'
$composeFile = Join-Path $PSScriptRoot 'docker-compose.yml'
$composeArgs = @('--env-file', $envFile, '-f', $composeFile)

if (-not (Test-Path $envFile)) {
  throw "Missing $envFile. Copy infrastructure/.env.example to infrastructure/.env and configure it first."
}
if (-not (Test-Path (Join-Path $repoRoot 'backend/.env'))) {
  throw 'Missing backend/.env. This file contains runtime settings such as the JWT secret; transfer it securely.'
}
if (-not $OutputDirectory) {
  $tempRoot = if ($env:TEMP) { $env:TEMP } else { [System.IO.Path]::GetTempPath() }
  $OutputDirectory = Join-Path $tempRoot ("ERDMS-migration-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
}
$OutputDirectory = [System.IO.Path]::GetFullPath($OutputDirectory)
$tarCommand = if ($env:OS -eq 'Windows_NT') { 'tar.exe' } else { 'tar' }

$confirmation = Read-Host 'This briefly stops the ERDMS frontend and backend to make a consistent backup. Continue? (y/N)'
if ($confirmation -notin @('y', 'Y', 'yes', 'YES')) {
  Write-Host 'Backup cancelled.'
  exit 1
}

New-Item -ItemType Directory -Force $OutputDirectory | Out-Null
$backupPath = Join-Path $OutputDirectory 'erdms.dump'
$uploadsArchive = Join-Path $OutputDirectory 'erdms-uploads.tar.gz'
$frontendWasRunning = $false
$backendWasRunning = $false
$backupCompleted = $false

try {
  $frontendId = (& docker compose @composeArgs ps -q frontend | Out-String).Trim()
  if ($LASTEXITCODE -ne 0) { throw 'Could not query Docker Compose frontend status.' }
  $frontendWasRunning = -not [string]::IsNullOrWhiteSpace($frontendId)

  $backendId = (& docker compose @composeArgs ps -q backend | Out-String).Trim()
  if ($LASTEXITCODE -ne 0) { throw 'Could not query Docker Compose backend status.' }
  $backendWasRunning = -not [string]::IsNullOrWhiteSpace($backendId)

  & docker compose @composeArgs stop frontend backend
  if ($LASTEXITCODE -ne 0) { throw 'Could not stop the ERDMS frontend and backend.' }

  & docker compose @composeArgs exec -T postgres-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/erdms.dump'
  if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL backup failed.' }

  & docker compose @composeArgs cp postgres-db:/tmp/erdms.dump $backupPath
  if ($LASTEXITCODE -ne 0) { throw 'Could not copy the database backup from Docker.' }

  $uploadsPath = Join-Path $repoRoot 'backend/uploads'
  if (-not (Test-Path $uploadsPath)) {
    New-Item -ItemType Directory -Force $uploadsPath | Out-Null
  }
  & $tarCommand -czf $uploadsArchive -C (Join-Path $repoRoot 'backend') uploads
  if ($LASTEXITCODE -ne 0) { throw 'Uploaded document archive failed.' }

  if ((Get-Item $backupPath).Length -eq 0 -or (Get-Item $uploadsArchive).Length -eq 0) {
    throw 'A backup file is empty; do not use this backup.'
  }

  @(
    "Created: $(Get-Date -Format o)"
    'Contents: erdms.dump, erdms-uploads.tar.gz'
    'Configuration files are not included; transfer infrastructure/.env and backend/.env securely.'
  ) | Set-Content -Encoding utf8 (Join-Path $OutputDirectory 'migration-info.txt')

  $backupCompleted = $true
  Write-Host "Migration backup created at: $OutputDirectory"
  Write-Host 'The database dump and uploaded documents contain ERDMS data. Protect and securely transfer this directory.'
}
finally {
  $servicesToStart = @()
  if ($backendWasRunning) { $servicesToStart += 'backend' }
  if ($frontendWasRunning) { $servicesToStart += 'frontend' }
  $shouldRestartServices = -not $LeaveServicesStopped -or -not $backupCompleted
  if ($servicesToStart.Count -gt 0 -and $shouldRestartServices) {
    & docker compose @composeArgs start @servicesToStart
    if ($LASTEXITCODE -ne 0) {
      Write-Warning 'Could not restart one or more ERDMS services. Start them with docker compose when ready.'
    }
  }
}
