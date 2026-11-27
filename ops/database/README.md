# UNIFIED7 owned database plan

## Decision
Target an owner-controlled PostgreSQL database for the long-lived relational core, with encrypted backups and tested restore. Keep the current JSON-backed ledger as the source of truth until a separately approved, reversible migration is proven. This repository currently contains a JSON-backed `src/db/ledger.ts`; the presence of PostgreSQL and SQLite packages does not mean either is currently the authoritative production database.

## Scale and layout
- Relational core: principals, ledger accounts, immutable journal transactions/entries, provider connections, evidence and audit events.
- Chain index: networks, wallet addresses, asset registry and append-only balance observations.
- Work engine: durable idempotent job queue, retries, leases and dead-letter states.
- Blob/evidence storage: encrypted, content-addressed artifacts with integrity hashes; keep large raw payloads outside hot relational tables.
- Read models: indexed portfolio snapshots and reporting projections, rebuildable from source observations.
- Partition high-volume observations/events by time when measured volume justifies it; archive cold records without deleting authoritative financial history.

## Capacity
No arbitrary application-level record ceiling. PostgreSQL NUMERIC types are used for raw chain quantities and minor-unit ledger amounts; do not use floating-point for money. Capacity is ultimately bounded by hardware, disk, backup bandwidth, I/O and maintenance windows. Measure and alert on these before claiming a specific scale.

## Ownership and safety
- Database owner controls host, encryption keys, backups, retention and restore authorization.
- Application roles use least privilege; schema migrations use a separate migration role.
- Provider credentials and signing material remain in a secrets manager or hardware-backed key store; tables store references only.
- Append-only audit trail; ledger entries are immutable and reversals are new entries.
- Every financial workflow has idempotency keys and explicit lifecycle/evidence states.
- Separate local ledger state, provider acknowledgement and external confirmation.
- No transaction signing, broadcast, withdrawal, or movement of funds as part of database setup.

## Free-first hosting
Run PostgreSQL on owner-controlled equipment at no hosting fee. If the selected machine is Android/Termux only, treat it as development/testing and not the authoritative database host unless its OS, storage, backup and uptime properties are independently validated. A home-hosted database needs local firewall rules, private-network access (prefer VPN), encrypted off-device backups, UPS/clean shutdown and restore drills. Do not expose PostgreSQL directly to the public internet.

## Migration gates
1. Inventory current live database path, mount, file size, encryption-key source and backup destination without changing them.
2. Produce a verified encrypted backup and restore it into an isolated test environment.
3. Map existing user, wallet, transaction, bank, yield and audit records; report counts and hashes before/after.
4. Implement dual-read/compare in staging only; no production dual-write until failure behavior is proven.
5. Obtain explicit owner approval for a maintenance window and rollback plan.
6. Migrate transactionally, verify invariants and balances, then cut over. Keep rollback copy immutable.
7. Only after repeated restore and integrity tests may PostgreSQL become authoritative.

## Schema draft
`postgres-schema.sql` is a design-only schema. It is not applied to any database and must be reviewed against the current application interfaces before migration.
