# UNIFIED7 Data Ownership & Evidence Map — 2026-11-28

Read-only source inspection. This is a preliminary map, not a data migration plan or certification.

## Current ledger implementation
Inspected `src/db/ledger.ts` on main:
- Current application ledger is a JSON-backed state store, not PostgreSQL.
- Core collections: users, wallets, transactions, audit logs; optional bank accounts and yield destinations.
- Configurable file path: `SOVEREIGN_DB_FILE_PATH`; default is repository-relative `src/db/database.json`.
- `EncryptedStorage` is used for encrypted-file operations. Inspecting this file does not establish which encryption key is configured in production or whether the production file is encrypted.
- The ledger implementation contains normalization/bootstrap behavior. Do not run it against production data as a discovery shortcut; inspect code paths and fixtures only.

## Identity and authorization
Inspected `api/auth-session.ts`:
- Session tokens are verified with `JWT_SECRET`.
- User identity is looked up from the ledger by token subject.
- Session revocation uses an in-memory `activeSessions` Set. This is process-local and does not by itself prove revocation state survives restarts or is shared across multiple instances.
- Invalid/missing tokens continue as unauthenticated; protected route handlers must enforce authorization independently.
- No change was made. Core owns the remediation and must preserve existing session/identity behavior during review.

Inspected `src/lib/auth-security.ts`:
- JWT-like session tokens use HMAC-SHA256 and verify signature/expiry.
- A follow-up security review should confirm strict claim typing, issuer/audience expectations, future-issued token rejection, and session-registry persistence/semantics. This report does not assert exploitable behavior.

## Evidence classification recommendation
Every material transaction/asset record should keep separate fields or linked evidence for:
1. Local ledger event/posting (what UNIFIED7 recorded).
2. Provider request/submission (what was sent and when).
3. Provider acknowledgement/status (what the provider returned).
4. External institution/chain evidence (independent confirmation, with source and timestamp).
5. Reconciliation outcome (matched, pending, exception, reversed).

Never infer step 3 or 4 from step 1. Keep raw provider payloads access-controlled and redact credentials/personal data from logs.

## Ownership/provenance rules
- Wallet address ownership requires an authenticated owner binding or cryptographic proof; public explorer labels are not ownership proof.
- Asset observations should include chain/network, address reference, contract/mint, block/slot, observed time, source/provider, completeness/pagination state, and freshness.
- Provider credentials belong in a secret manager and are referenced by identifier only. Never store secret values in ordinary metadata or reports.
- Financial amounts require currency/asset units and precision; avoid JavaScript floating-point as the authoritative accounting representation.

## Risks / unknowns requiring separate verification
- Production ledger path, mount and durability need direct confirmation against active Render disk settings.
- No Render Postgres instance was found in the inspected workspace; PostgreSQL schema files remain design-only.
- A passing integrity report would not, by itself, prove double-entry balancing, external settlement or recoverability.
- Backup existence is not equivalent to a verified restore.
- Existing production records, credentials, wallet addresses and secrets were not read or changed in this audit.

## Next actions
1. Core: verify persistent session revocation and strict token claim validation with focused tests.
2. Core + Data Governance: define non-breaking evidence/provenance fields before any schema migration.
3. Treasury: specify balanced posting invariants and reconciliation evidence states.
4. Reliability: prove mounted durable storage and backup restore path before calling ledger storage durable.
5. Lead: reconcile overlapping PRs and require CI evidence before merge.

## Safety record
Read-only source inspection only. No production API calls that mutate data; no ledger execution, migration, restore, key rotation, secret readout, signing, broadcast, transfer, merge or deployment.
