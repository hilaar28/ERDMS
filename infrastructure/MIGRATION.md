# Docker host migration

The PowerShell scripts in this folder automate a database and uploaded-file backup, then restore them on a fresh host.

## Source host

From the repository root, run this in PowerShell:

```powershell
& .\infrastructure\backup-for-migration.ps1
```

The script briefly stops the frontend and backend, creates `erdms.dump` and `erdms-uploads.tar.gz` in a timestamped folder under the system temporary directory, then restarts the services that were running. It does not include `.env` files or MinIO data. Current ERDMS document uploads are stored in `backend/uploads`; if MinIO contains separately managed objects, back up that store separately.

Securely transfer the generated backup folder, `infrastructure/.env`, and `backend/.env` to the destination. The backup contains records and uploaded files. Do not commit any of these files to GitHub. Keep the same `JWT_SECRET` in `backend/.env` if existing access tokens should remain valid.

For final cutover, run a final backup and leave the old app stopped:

```powershell
& .\infrastructure\backup-for-migration.ps1 -OutputDirectory 'C:\path\to\final-backup' -LeaveServicesStopped
```

The switch leaves the old frontend and backend stopped only after a successful backup; if the backup fails, services that were running are restarted. Any writes made to the old host after a backup will not be present on the new host.

## Destination host

Use a fresh checkout or copy of the same ERDMS code, restore the two `.env` files to their original locations, then run:

```powershell
& .\infrastructure\restore-from-migration.ps1 -BackupDirectory 'C:\path\to\ERDMS-migration-YYYYMMDD-HHMMSS'
```

The restore script starts only PostgreSQL first, refuses to restore into a database with existing tables, restores uploaded files and the PostgreSQL dump, then builds and starts the stack. It does not delete Docker volumes. Confirm the portal, document downloads, user logins, classifications, and approval workflows before changing the host address or directing users to the new server.

The bundled Compose file runs the Vite development server. Keep it restricted to the trusted LAN; use a production web server and HTTPS reverse proxy before internet exposure. Do not expose PostgreSQL, Redis, or MinIO ports publicly.
