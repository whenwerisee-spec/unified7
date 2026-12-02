# UNIFIED7 durable financial database: target architecture and release gates

## Status and safety

This document defines the production target. The accompanying SQL migration is additive and not wired to the live application. Do not apply it to production until the existing ledger has a verified off-instance backup, tested restore, and approved migration window. Do not overwrite, delete, reseed, or silently normalize existing ledger files, wallets, profiles, KYC locks, credentials, keys, balances, or transaction history.

The main-branch ledger is currently a synchronous JSON-file implementation. The PostgreSQL snapshot adapter is a persistence foundation, not a complete queryable financial database.

## Database layers

1. Managed PostgreSQL primary with TLS, private networking, least-privilege runtime role, connection pooling, automated backups, point-in-time recovery, and monitored capacity.
2. Relational double-entry journal: ledger_accounts, journal_entries, journal_lines. Use exact NUMERIC amounts, never JS floating point for money. Each posted entry must balance debit and credit independently for every asset. Corrections use compensating entries; posted lines are immutable.
3. Append-only audit events for authentication, security decisions, profile/KYC lock changes, wallet/address changes, ledger postings/reversals, provider configuration, transaction lifecycle, admin actions, and recovery operations. Do not log passwords, TOTP seeds, private keys, API tokens, full bank account numbers, tax IDs, or raw KYC documents.
4. Provider evidence: provider, external reference, network, transaction hash, block/confirmation metadata, observation time, payload digest, and encrypted raw evidence where justified. Local app status is never a substitute for bank/provider/explorer confirmation.
5. Webhook inbox and transactional outbox with unique provider event IDs, verified signature state, encrypted payload, lifecycle, retry/dead-letter status, and durable dispatch records. Verify webhook signatures before any ledger posting.
6. Idempotency registry scoped to authenticated actor and operation, bound to canonical request hash. Same key/same request returns recorded outcome; same key/different request is rejected.
7. Recovery evidence records backup identity, SHA-256, size, backup time, restore-test time, row counts, and integrity result. Backup metadata alone is not proof of successful restore.

## Transaction boundary

For each financial operation, one DB transaction must lock/version-check affected rows; claim the idempotency key; insert journal entry and balanced lines; append audit/evidence references; enqueue outbox events; and commit atomically. Do not hold SQL transactions open during external provider calls. Persist intent, call provider with provider idempotency key, record response/evidence, then post/reconcile only after required external proof. Timeouts remain UNKNOWN/PENDING_RECONCILIATION, never assumed success.

## Currency and conversion model

Support separate, explicitly typed balances for CAD, USD, and each crypto asset/network. Fiat balances must be backed by an authorized Canadian financial institution or regulated payment provider; an internal database balance is not proof of cash held at a bank. Maintain provider account references, currency, available/held/pending amounts, settlement state, and statement/reconciliation evidence. Never combine CAD and USD into one generic cash balance.

Currency conversion must be quote-first and auditable: source/target currency, exact source amount, quoted rate, provider, quote ID, quote expiry, spread/fees, expected target amount, user approval, provider execution ID, settlement status, and final booked amount. Reject expired quotes and mismatched execution details. Record FX as balanced journal postings in both currency denominations using explicit FX clearing accounts and a documented valuation/rate source.

Crypto conversion must identify asset, chain/network, token contract where applicable, exact quantity/precision, quote source, route, price impact, fees/gas, slippage limit, quote expiry, destination/custody account, transaction hash or provider execution ID, confirmations, and reconciliation. Do not assume same ticker means same asset across chains. No synthetic liquidity, prices, fills, cash, or balances.

Keep spot exchange, on-chain swap, bridge, custody transfer, and fiat on/off-ramp as distinct operation types and state machines. Disable execution until the authenticated provider adapter, permissions, quote/fill evidence, custody model, risk controls, and reconciliation are verified. A display price or public market-data endpoint does not authorize trading.

## Security and isolation

Every user-owned record is scoped to the authenticated server-side user ID; never trust request-body userId for authorization. Add PostgreSQL row-level security and use a non-superuser runtime role that cannot bypass it. Use separate migration/runtime roles. Encrypt sensitive provider payloads with the existing Secrets Manager-managed key; keep keys outside DB and source control. Do not rotate existing keys as part of migration.

## Backups and disaster recovery

- Managed PostgreSQL automated backups and PITR with approved retention.
- Scheduled encrypted logical backups exported to off-instance object storage in a separate failure domain; never rely on Render service filesystem or attached service disk as the only backup.
- SHA-256 manifest, object versioning/immutability where available, encryption at rest/in transit, restricted backup-reader role, and alerts on missed/late backups.
- Restore into an isolated DB; verify schema version, decryptability, row counts, journal balance, audit hash-chain continuity, webhook uniqueness, and provider evidence hashes.
- Rehearse at least quarterly and after major schema/storage changes. Record measured RPO/RTO. Backup is not accepted until restore passes.
- Keep original ledger file byte-for-byte and read-only during migration/rollback window.

## Observability

Emit structured, redacted logs for request start/end, auth decisions, DB latency/errors, transaction state transitions, provider calls, webhook processing, retries, reconciliation variances, backup age, restore tests, and integrity failures. Include correlation IDs and stable entity references. Send logs to platform stream and durable centralized sink; local files alone are not durable on ephemeral hosts.

## Migration sequence

1. Inventory actual production DB path, file format, active key source, Render DB/disk resources, and every ledger caller. Never print secret values.
2. Create byte-for-byte source backup and export it to approved off-instance encrypted storage.
3. Verify backup SHA-256, decryptability with existing key, JSON parse, existing integrity report, and entity counts without modifying source.
4. Provision managed PostgreSQL separately; configure TLS, network rules, runtime/migration roles, automated backups, and PITR.
5. Apply additive schema in staging; run migration tests and restore rehearsal using synthetic fixtures only.
6. Build async repository boundary and convert every synchronous caller; add repository contract and route-level tests.
7. Import one validated snapshot in non-production; compare hash and entity counts. Run read-only shadow reads and reconciliation.
8. Perform controlled dual-read/write only with deterministic idempotency and conflict handling; reconcile every row and aggregate.
9. Cut over only after all checks pass and explicit operator approval. Keep legacy source immutable/read-only through rollback window.
10. Verify production reads/writes, audit completeness, external evidence, backup/PITR, and restore procedure.

## Release blockers

- Live synchronous JSON ledger is not yet replaced by PostgreSQL repository.
- Legacy loader contains committed fallback encryption key and plaintext fallback after decryption failure; establish actual on-disk format and verify backup before compatibility changes.
- Existing save path catches/logs persistence errors rather than propagating them; production writes must fail closed when durable commit fails.
- No confirmed production PostgreSQL instance, off-instance backup destination, PITR configuration, or successful restore rehearsal is evidenced by this review.
- Snapshot adapter is not normalized journal/event store and does not itself provide tenant isolation, append-only audit semantics, webhook inbox/outbox integration, or full repository wiring.
- Do not declare production readiness until all acceptance criteria and CI evidence are satisfied.

## Acceptance criteria

- Preserve and reconcile every existing record, wallet address, KYC/profile lock, provider connection, and encryption key.
- Every financial posting balances per asset; journal lines immutable; corrections are reversal entries.
- Duplicate/replayed operations cannot duplicate postings.
- User isolation enforced in API and PostgreSQL RLS.
- Provider/bank/blockchain evidence linked to every externally executed operation.
- DB failures cannot be reported as successful writes.
- Automated backups, PITR, off-instance encrypted backup, alerting, and successful restore drill demonstrated.
- Build, typecheck, migration, security, repository contract, route integration, and failure/recovery tests pass.
- No live funds moved as part of database migration or validation.