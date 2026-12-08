[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$BackupDirectory
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $PSScriptRoot '.env'
$composeFile = Join-Path $PSScriptRoot 'docker-compose.yml'
$composeArgs = @('--env-file', $envFile, '-f', $composeFile)
$BackupDirectory = [System.IO.Path]::GetFullPath($BackupDirectory)
$tarCommand = if ($env:OS -eq 'Windows_NT') { 'tar.exe' } else { 'tar' }
$backupPath = Join-Path $BackupDirectory 'erdms.dump'
$uploadsArchive = Join-Path $BackupDirectory 'erdms-uploads.tar.gz'

if (-not (Test-Path $envFile)) {
  throw "Missing $envFile. Transfer the destination host's configured infrastructure/.env first."
}
if (-not (Test-Path (Join-Path $repoRoot 'backend/.env'))) {
  throw 'Missing backend/.env. Transfer the destination host runtime settings securely before starting ERDMS.'
}
if (-not (Test-Path $backupPath) -or -not (Test-Path $uploadsArchive)) {
  throw "Backup directory must contain erdms.dump and erdms-uploads.tar.gz: $BackupDirectory"
}

$uploadsPath = Join-Path $repoRoot 'backend/uploads'
if (Test-Path $uploadsPath) {
  $existingUploads = Get-ChildItem -Force $uploadsPath | Select-Object -First 1
  if ($existingUploads) {
    throw "Destination $uploadsPath is not empty. Restore to a fresh checkout so existing documents are not overwritten."
  }
}

Write-Host 'The database restore requires an empty ERDMS database. Existing tables will not be dropped.'
New-Item -ItemType Directory -Force $uploadsPath | Out-Null

# Start only PostgreSQL. The backend must not initialize a fresh schema before
# the backup is restored.
& docker compose @composeArgs stop frontend backend
if ($LASTEXITCODE -ne 0) { throw 'Could not stop the destination frontend and backend.' }
& docker compose @composeArgs up -d postgres-db
if ($LASTEXITCODE -ne 0) { throw 'Could not start destination PostgreSQL.' }

$databaseReady = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
  & docker compose @composeArgs exec -T postgres-db sh -c 'pg_isready -h localhost -U "$POSTGRES_USER" -d "$POSTGRES_DB"' *> $null
  if ($LASTEXITCODE -eq 0) {
    $databaseReady = $true
    break
  }
  Start-Sleep -Seconds 2
}
if (-not $databaseReady) { throw 'Destination PostgreSQL did not become ready.' }

$tableCountText = & docker compose @composeArgs exec -T postgres-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atqc "SELECT COUNT(*) FROM pg_tables WHERE schemaname = current_schema()"'
if ($LASTEXITCODE -ne 0) { throw 'Could not check whether the destination database is empty.' }
$tableCount = [int](($tableCountText | Select-Object -Last 1).ToString().Trim())
if ($tableCount -ne 0) {
  throw "Destination database already contains $tableCount tables. Restore stopped without dropping or overwriting them. Use a fresh destination database."
}

& $tarCommand -xzf $uploadsArchive -C (Join-Path $repoRoot 'backend')
if ($LASTEXITCODE -ne 0) { throw 'Could not extract uploaded documents.' }

& docker compose @composeArgs cp $backupPath postgres-db:/tmp/erdms.dump
if ($LASTEXITCODE -ne 0) { throw 'Could not copy the database backup into Docker.' }
& docker compose @composeArgs exec -T postgres-db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error /tmp/erdms.dump'
if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL restore failed. The backend has not been started.' }

& docker compose @composeArgs up -d --build
if ($LASTEXITCODE -ne 0) { throw 'Could not build or start the ERDMS services.' }

$apiReady = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
  try {
    $health = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/health' -TimeoutSec 3
    if ($health.status -eq 'OK') {
      $apiReady = $true
      break
    }
  } catch { }
  Start-Sleep -Seconds 2
}
if (-not $apiReady) { throw 'Restore completed, but the API health check did not pass. Check Docker Compose logs.' }

Write-Host 'ERDMS restore completed.'
Write-Host 'API: http://localhost:3000/health'
Write-Host 'Portal: http://localhost:5173'
Write-Host 'Confirm document downloads, users, classifications, and workflows before switching users over.'
