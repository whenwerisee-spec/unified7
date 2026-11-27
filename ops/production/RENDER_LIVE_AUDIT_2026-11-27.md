# Render live deployment and ledger-storage audit — 2026-11-27

## Scope and evidence

Read-only inspection of the connected Render workspace and service on 2026-11-27. No service settings, environment variables, deployments, disks, databases, credentials or production records were changed.

Service observed:
- Service ID: `srv-dandh86gekts738k9tpg`
- Name: `unified7`
- URL: `https://unified7-wszf.onrender.com`
- Workspace: `My Workspace`
- Runtime: Node
- Plan: `free`
- Branch: `main`
- Auto-deploy: enabled on commits
- Start command reported by Render: `bun run start`
- Build command reported by Render: `bun install`
- Service was not suspended at the time of inspection.

Latest successful deploy observed:
- Commit: `aaf40c9bfbffd4ed5355cd8ff3c958fd4ec70e94`
- Deploy finished: 2026-11-27 13:50:23 UTC
- The preceding deploy for commit `05364823e16872711881e9b37bfab65dd6022acc` failed at 13:46:22 UTC.

## Runtime storage diagnostic

The application emitted the following storage diagnostic at 13:50:15 UTC:

- Active JSON ledger path: `/opt/render/project/src/src/db/database.json`
- `storageMode`: `non_mount_path`
- `dataMountPresent`: `false`
- `fileExists`: `true`
- `fileBytes`: `124`
- `userCount`: `0`
- `walletCount`: `0`
- `transactionCount`: `0`

The application also logged that no users were available, owner identity was not configured, and no user, wallet, bank account, balance or address was seeded. This describes the active JSON ledger at that runtime startup. It does not establish that other backups, vault files, provider accounts or external records are empty.

The asset sync worker scheduled a 15-minute in-process interval. Its first snapshot log at 13:50:52 UTC reported one user-map entry and four observations, but the actual output path was `/tmp/unified7-asset-snapshots.enc`. That path is ephemeral and is not a durable backup. A later worker snapshot was logged at 14:05:22 UTC. A SIGTERM was logged at 14:05:49 UTC; the exact cause is not established by that log alone.

The backup watchdog reported a byte-for-byte backup at 13:55:21 UTC with size 3,600 bytes and a SHA-256 digest, and said no backups were pruned. The log excerpt did not identify the backup destination or prove that it survives an instance replacement. Do not treat this as a verified off-instance recovery copy.

## Secrets and standby state

At 13:50:21 UTC the Secrets Manager logged:
- Startup initialization loaded `0/23` configured operational secrets.
- The GCP Secret Manager client was not initialized because no explicit credential source was configured.
- The startup validation reported missing/weak `SOVEREIGN_ENCRYPTION_KEY` and `JWT_SECRET` and described self-bootstrapped fallback secrets.
- The app entered safe standby; money-moving features were logged as deactivated.

This is not evidence that existing provider credentials have been deleted. It is evidence that this deployed process did not load the configured operational-secret set through the current Secrets Manager path at that startup.

## Configuration mismatch

The checked-in `render.yaml` does not describe the live service observed above:
- It declares a different service name and a different Render service ID.
- It declares the Starter plan, while the live service reports Free.
- It declares `./render-build.sh` and `npm start`, while the live service reports `bun install` and `bun run start`.
- It contains repeated duplicate `disk` keys.
- It sets `LEDGER_DB_PATH=/data/ledger.sqlite`, but the JSON ledger implementation reads `SOVEREIGN_DB_FILE_PATH` and otherwise defaults to `src/db/database.json`.

The repository `.dockerignore` excludes `sovereigns_interbank_vault.db`, `data_ledger.json` and `etransfers.json` from Docker build context. Their presence in the repository does not prove that the running Render service can read them.\n\nThe JSON ledger and transactional SQLite ledger are separate code paths. The presence of `LEDGER_DB_PATH` does not redirect the JSON-backed user/wallet ledger. The live diagnostic confirms the JSON ledger was not on `/data` at the observed startup. The JSON ledger source also contains a legacy hardcoded fallback encryption key and a plaintext-read/plaintext-write fallback when configured encryption keys are absent. The production logs reported the encryption key missing/weak. This path requires a controlled recovery and encryption migration; do not rotate or replace keys until all existing encrypted/plaintext copies are inventoried and restorable.

## Recovery gates — do not skip

0. On the actual host, run `ops/production/collect-ledger-inventory.sh` from the repository root and retain its metadata-only output. It reports file sizes, timestamps, hashes, mount presence and environment-variable presence without printing values or modifying data.
1. Do not create, initialize, migrate, rename, truncate or overwrite either ledger to make the health check green.
2. Inventory every available source copy, backup, snapshot, Render disk, repository artifact and owner-controlled vault. Record exact paths, sizes, timestamps and hashes before any restore.
3. Identify which copy is authoritative with the owner; do not infer that the 124-byte runtime file is the only copy.
4. Obtain a verified off-instance backup and test its restore into an isolated staging environment. Reconcile user, wallet, transaction, audit and bank-account counts and record hashes.
5. Confirm the correct Render service and whether a persistent disk is already available. The observed Free service had no `/data` mount. Adding a persistent disk or changing to a paid plan has cost implications and was not authorized.
6. Only after a backup/restore drill and owner approval, configure both `SOVEREIGN_DB_FILE_PATH` and `LEDGER_DB_PATH` to explicit paths on the same verified persistent mount, if both engines are retained.
7. Configure strong, durable encryption and JWT secrets through the server-side secrets manager. Do not use generated fallback keys for production data and do not rotate or replace existing keys until the encrypted data and recovery path are verified.
8. Re-run startup diagnostics and health checks. Require both ledgers to resolve to the mounted volume and verify the secrets-loaded count before enabling any financial operation.

## Code hardening staged separately

PR #110 changes the transactional SQLite engine to preserve malformed/empty existing files, refuse implicit production bootstrap, require a real `/data` mount in production, and fail if atomic disk persistence fails. The explicit `ALLOW_EMPTY_LEDGER_BOOTSTRAP=true` override bypasses the missing-file guard and must remain unset in production unless the owner has approved a first-time bootstrap after a verified backup/restore drill. The health endpoint now requires a real `/data` mount and both ledger files to be located there before it reports persistent storage as mounted.

## Status

Read-only audit complete. No production repair, disk provisioning, secret configuration, ledger migration, backup restore, deployment or financial operation was performed.
