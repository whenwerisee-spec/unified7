# AutoSort / File Organizer Workstream

## Purpose
Integrate a secure, owner-scoped document organizer into UNIFIED7 without replacing the financial application, wallet, ledger, identity, KYC, secrets, or audit systems.

This is a fifth, cross-cutting workstream alongside the four bounded agent workstreams. It is not evidence that an autonomous fifth agent has been provisioned.

## Source recovery and architecture boundary
- Recovered Library archive: `autosort-file-organizer.zip`.
- SHA-256 verified: `8c47f3d23c384a03d960bb55089dc64c96a44cebdea4d605e52e01312bb15cc4`.
- The duplicate Library upload has the same size and SHA-256; ZIP CRC check passed.
- The archive is a standalone app snapshot with its own Express entry point, SQLite bootstrap/database, financial modules, plaintext vault-file service, client-side Google OAuth helper, and FolderVaultPage. It is not a drop-in library.
- Do not overlay its server, DB bootstrap, seed data, financial ledger, banking/trading/payment/signing code, worker, or database file. Its delayed-withdrawal settlement behavior is not acceptable as settlement evidence.
- Current main has a GoogleDriveFolderHub with simulated Drive status/files and a simulated sync-success route. PR #138 removes that false success and stages an encrypted AutoSort sidecar/API, but it is not merged or deployed.
- The existing `src/lib/vault-storage.ts` is a separate client-side encrypted wallet-key vault; it is not a generic document-ingestion store. Keep organizer metadata/files outside the financial ledger and wallet-key vault.

## Required data flow
1. Authenticate the owner and enforce route-scoped rate/size limits before parsing request bodies.
2. Ingest to an encrypted quarantine area; never trust client filename, relative path, MIME, size, classification, or source metadata.
3. Canonically validate base64, byte limits, file count and batch limits; sniff MIME and verify supported signatures/text encoding. Reject mismatches and unsupported formats.
4. Compute SHA-256; preserve source provenance, owner ID, original path/name, source/provider ID, source modification time, ingestion timestamp, and classifier version. Deduplicate only within the same owner.
5. Classify/index metadata without putting full document contents, credentials, banking identifiers, or wallet secrets in UI/API previews. Preview is opt-in, private, redacted, bounded, and disabled by default.
6. Owner explicitly approves a quarantined item before it becomes an ordinary vault item. Explicit owner confirmation is required for wallet-address import, file deletion, bulk changes, or other destructive actions.
7. Wallet-address import is watch-only. It never proves ownership, authorizes deposits, affects valuation eligibility, grants signing authority, or changes wallet keys.
8. Verify storage configuration and restart/restore durability before claiming persistence. A mount path or filesystem probe alone is not a durability/backup proof. Production ingestion must fail closed or remain clearly disabled when durable storage is not verified.
9. Audit ingestion, classification, approval, download, export, address-import, recategorization, version creation, and deletion. Audit history must not silently truncate or be rewritten. File versioning, key-version identity, re-encryption/restore, and orphan recovery must have explicit tested contracts before production reliance.

## Integration map
| Source capability | UNIFIED7 destination / current state |
|---|---|
| Archive `FolderVaultPage` | Standalone UI; its upload flow and wallet import/delete controls are not copied wholesale. PR #138 stages a new organizer UI in `src/components/GoogleDriveFolderHub.tsx`. |
| Archive `server/services/vault.ts` | Standalone plaintext file storage and separate SQLite metadata. Not safe to transplant; current main has no generic AutoSort API yet. PR #138 adds encrypted file blobs and encrypted metadata/audit sidecar. |
| Archive `src/lib/googleDrive.ts` | Firebase Google OAuth with `drive.readonly`, token kept in memory, first-page listing and client-side downloads bounded to 40 items/15 MiB each. This is not a production integration proof. |
| Main Google Drive routes | `GET /api/drive/folder` currently contains fake-file fallback and claims linked status; `POST /api/drive/sync` returns simulated success. These are false-positive connectivity claims on main and must not be treated as provider evidence. |
| PR #138 Drive behavior | Listing requires a real Google bearer token; import endpoint intentionally returns 501. The new UI does not establish a connected OAuth account or live Drive import. |
| Wallet-key vault | `src/lib/vault-storage.ts` is a distinct encrypted private-key/mnemonic vault. No organizer document is automatically imported there. |

## Coordination and ownership
- Core owns authentication/session, storage boundaries, encryption-key lifecycle, ledger/DB isolation, and recovery.
- Integrations owns Google OAuth/provider verification, Drive API contract, webhook/provider provenance, and external connector status.
- Wallet owns address-import provenance and watch-only registration/valuation eligibility.
- Application & Quality owns upload/preview UX, truthful status, explicit confirmation, and regression/E2E coverage.
- Lead Integrator owns conflict resolution, shared API contracts, status, and release gate.
- Branch prefix: `agent/autosort/`; isolated PRs only. No self-merge or production deployment.

## Acceptance tests (synthetic only)
- Valid canonical base64 and byte counts; malformed/noncanonical base64; max file, batch, count and JSON-body limits.
- MIME mismatch, spoofed extension, known magic signatures, malformed text, NUL-containing text, unsupported binary, active-content attachment handling.
- Path traversal, owner isolation, duplicate hash within owner vs cross-owner, safe download headers.
- Quarantine state, owner approval/rejection, preview disabled by default, redaction of secret-like strings and sensitive financial identifiers.
- Wallet import requires explicit confirmation and registers watch-only; no balance/ownership/signing side effects.
- Delete/recategorize/version/export confirmations and audit invariants.
- Concurrent writes, crash between blob/index commit, orphan recovery, restart readback, key-version mismatch, restore verification, and durable-storage gating.
- Google Drive pagination, read-only scope, selected-file provenance, size limits, OAuth expiry, 401/403/503/empty responses; never display CONNECTED without an authenticated provider response.

## Release gate
PR #138 remains blocked pending the security and persistence gates above, executable API tests, lint/build, CI, and an isolated upload/download/restart/restore test. The live Render Free service currently has no verified persistent disk. No production merge/deploy, DB/ledger change, key rotation, credential change, wallet import, or money movement is authorized by this charter.
