# UNIFIED7 owner-hosted PostgreSQL starter

This is an isolated local PostgreSQL service scaffold for a computer you control. It is **not connected to production**, does not migrate the current ledger, and does not apply the proposed UNIFIED7 schema.

## Requirements
- Docker Engine + Compose plugin (or Docker Desktop)
- A supported Linux/Windows/macOS host; Android/Termux alone is not currently the recommended authoritative DB host
- Host disk encryption and a separate backup destination
- `age` installed on the host for encrypted backup creation and verification

## Safe first setup
1. Copy `.env.example` to `.env`.
2. Generate a long unique password locally (do not paste it into chat) and set `POSTGRES_PASSWORD`.
3. Generate an age key pair; keep the identity private/offline and put only its public recipient in `BACKUP_AGE_RECIPIENT`.
4. Review `compose.yaml`. The host port is bound to loopback by default.
5. Start: `docker compose --env-file .env -f compose.yaml up -d`.
6. Check: `docker compose --env-file .env -f compose.yaml ps` and `docker compose --env-file .env -f compose.yaml exec postgres pg_isready`.
7. Confirm the named volume `unified7_local_postgres_data` exists. It holds this standalone database only.

## Connection
Local applications may connect to `127.0.0.1:55432`. Container-to-container access should use the Compose network and service hostname `postgres:5432`. Do not expose this database port publicly or forward it from a router.

## Encrypted backup
Set `BACKUP_AGE_RECIPIENT` and `BACKUP_DIR` in `.env`, then run:
`./backup-encrypted.sh`

The script produces an age-encrypted custom-format PostgreSQL dump and a SHA-256 file for the encrypted artifact. It never deletes prior backups. Keep copies on a separate device/location.

## Verify backup (no restore)
`AGE_IDENTITY_FILE=/path/to/private-age-identity ./verify-backup.sh path/to/backup.dump.age`
This checks the encrypted artifact's checksum, decrypts to a temporary file, and runs `pg_restore --list` only. It does not restore into a database.

## What this does NOT do
- No production connection or credential is configured.
- No ledger records are imported.
- No schema/migration is automatically applied.
- No database port is exposed beyond localhost.
- No cloud/paid service is provisioned.
- A local DB is not a backup: make and verify encrypted off-host backups.

Do not adopt this as UNIFIED7's authoritative ledger until the current ledger source, owner-approved schema, compatibility mapping, verified backup/restore, test invariants and rollback plan are established.
