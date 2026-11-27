# UNIFIED7 Owner-Controlled Database Architecture

## Decision

UNIFIED7 owns its data model and database operations. The preferred self-hosted relational engine is PostgreSQL. SQLite remains useful for local development, offline tests, and a single-process installation. Neither requires a database subscription or license fee; hardware, electricity, network availability, backups, and maintenance still have real costs.

This is an architecture plan, not evidence that a database server has been installed or production data migrated.

## Non-negotiable preservation rules

- Do not overwrite, delete, rename, recreate, or migrate the existing ledger file or database.
- Do not run schema changes against production until data sources, database path, encryption behavior, row counts, and recovery procedure have been inspected and independently backed up.
- Never seed balances or manufacture transactions to make the database appear populated.
- Never put wallet seed phrases, private keys, API secrets, passwords, or raw bank credentials in ordinary tables, logs, test fixtures, or backups without a separately reviewed encryption design.
- Preserve user identity locks, KYC state, account links, audit records, transaction evidence, and the distinction between internal ledger status and external provider/bank confirmation.
- Financial writes must be authenticated, authorized, idempotent, audited, and transactionally consistent. Read-only chain observations must not create spendable balances.

## Deployment modes

### Mode A: Owner's computer (zero database-license cost)

Run PostgreSQL on a computer the owner controls, on a private network. Keep the database bound to localhost/private interfaces; do not expose port 5432 directly to the public internet. Use a private authenticated network tunnel for remote access. Add a UPS if available, automatic restart, disk health checks, and a separate backup destination.

This is the recommended owner-controlled database host if a suitable always-on computer already exists.

### Mode B: Android / Termux development node

Use Termux for Git, Node.js, local tests, schema development, and optionally local database experiments. Do not designate a phone as the only authoritative production database: Android can terminate processes, storage can fail, the device can be lost, and battery/network policies can interrupt service. Do not expose the phone's database port to the internet.

### Mode C: Existing app host

The existing Render Free service may run the application within its limits, but its ephemeral filesystem and sleep behavior make it unsuitable as the only durable database host. It should connect to an owner-controlled database over a private secure route only if that route is configured and tested. Do not assume a free hosted PostgreSQL tier is permanent, unlimited, or suitable for financial records.

## Logical data domains

Use separate schemas or clearly separated bounded modules with stable IDs and foreign keys:

1. Identity and access: users, sessions, roles, grants, authentication events, identity locks, KYC references.
2. Wallet registry: owner-bound wallet identities, addresses, chain/network registry, ownership proofs, watch-only/import status.
3. Asset observations: token metadata, balances observed at a specific block/slot, source provider, observation time, confidence, and sync run. Observations are not ledger cash.
4. Financial ledger: accounts, journal entries, debit/credit lines, currency, immutable posting references, reversals rather than destructive edits.
5. Transactions and settlement: intent, provider submission, provider acknowledgement, external confirmation, reconciliation, and separate status/evidence timestamps.
6. Banking and providers: institution/account references, provider connections, webhook receipts, idempotency keys, reconciliation state. Sensitive account values must be tokenized or field-encrypted.
7. Audit and compliance: append-only actor/action/time/result records, correlation IDs, integrity hashes, retention rules.
8. Jobs and orchestration: durable job records, attempts, leases, retry schedule, dead-letter reason, worker heartbeat.
9. Documents and evidence: metadata, cryptographic digest, storage location, access policy; keep large files outside relational rows.
10. Configuration and secrets references: secret identifiers and version metadata only; actual secret values remain in a dedicated secret store or protected runtime environment.

## Scale and performance design

- PostgreSQL with normalized relational tables, foreign keys, check constraints, and explicit indexes for user, account, wallet, network, asset, transaction time, provider reference, and idempotency key.
- Use NUMERIC or integer base units for money and token quantities; never binary floating-point for authoritative financial amounts.
- Store chain identifiers and token contract/mint addresses as canonical identifiers; keep decimals and metadata separately.
- Partition only when measurements justify it (for example, large append-only observations/audit tables by time). Avoid premature partitioning.
- Paginate large result sets; never load all wallet observations or transaction history into memory for a dashboard request.
- Use connection pooling and bounded worker concurrency.
- Record schema versions and apply additive, reversible migrations after backups and staging tests.
- Use unique constraints for idempotency and provider event IDs to prevent duplicate processing.
- Define retention and archival policy before high-volume chain scans begin.

## Durability, backup, and recovery

- Database data directory on persistent owner-controlled storage with filesystem permissions restricted to the database service account.
- PostgreSQL WAL and scheduled logical/base backups; encrypt backup files before they leave the host.
- Keep at least one backup on a physically separate device or owner-controlled location. A backup on the same disk is not sufficient.
- Test restore into an isolated empty instance and verify row counts, constraints, ledger balances, and integrity checks before calling a backup usable.
- Monitor free disk space, database health, failed backups, and last successful restore drill.
- Never claim a backup is valid based only on successful file creation.

## Security baseline

- Private network only; TLS for connections crossing device boundaries.
- Separate application roles for migrations, runtime reads/writes, background workers, and read-only reporting.
- Least privilege, prepared statements, parameterized queries, and secret handling through approved processes.
- Encrypt disks/backups and sensitive columns; redact logs; never expose database credentials in frontend bundles.
- Enforce row ownership in the API even if database row-level security is also enabled.
- Rate-limit and audit privileged operations. No agent/worker receives authority to sign or broadcast transactions or move funds.

## Phased implementation

1. Inventory only: locate every current database/file store, storage path, encryption key source (never print key values), schema, callers, and backup scripts. Record counts and hashes without changing data.
2. Recovery gate: produce and verify an independent encrypted backup and perform a restore test in an isolated environment.
3. Database adapter: define typed repository interfaces and tests; preserve the existing ledger implementation as the compatibility source until parity is proven.
4. PostgreSQL schema: create additive migrations and staging fixtures with synthetic data only. Validate constraints, indexes, precision, isolation, and rollback.
5. Parity rehearsal: import a copy of the verified backup into staging, compare every record category and financial invariant, and reconcile counts/hashes.
6. Cutover only with explicit owner approval, a maintenance window, a fresh backup, a tested rollback path, and a documented source-of-truth switch.
7. Scale workers and chain observations after load tests; monitor database growth and backup/restore time.

## Acceptance criteria

- Owner can identify the physical host and storage location of the authoritative database.
- Database is not publicly exposed; app connectivity is authenticated and encrypted.
- Existing ledger and wallet data remain byte-for-byte recoverable from a verified backup before any migration.
- All existing records reconcile between source and staging, including transaction/ledger invariants.
- Duplicate webhook/job delivery cannot create duplicate financial postings.
- Restore drill succeeds and is documented.
- No production cutover, destructive migration, key rotation, or money movement occurs without explicit owner approval.