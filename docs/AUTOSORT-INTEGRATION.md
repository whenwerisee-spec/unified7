# UNIFIED7 AutoSort integration

**Branch:** `feature/autosort-organizer-integration-2026-11-28`  
**Source archive:** `autosort-file-organizer.zip`  
**Archive SHA-256:** `8c47f3d23c384a03d960bb55089dc64c96a44cebdea4d605e52e01312bb15cc4`  
**Archive integrity:** 69 ZIP entries; CRC validation passed; 57 extracted files. The duplicate Library upload has the same size and SHA-256.

## What the archive actually contains

The ZIP is a standalone UNIFIED7 application variant, not a small drop-in plugin. It has its own Express server, Node SQLite database, worker, financial modules, Google Drive OAuth helper, and a Folder Vault UI/service. It defines a separate `data/unified7.db` and `data/vault` storage layout.

The active `main` branch is a different application architecture: it uses the existing relational JSON ledger and its own API/session system. Replacing the whole Render application with the ZIP would replace the running application entry point and introduce a separate financial database. That is not an acceptable integration strategy for the existing principal-controlled system.

## Ported AutoSort capability in this branch

- Metadata classification for banking statements, wallet/address references, trading receipts, tax/cost-basis records, audit evidence, infrastructure/configuration, backups and general documents.
- SHA-256 content fingerprints and duplicate detection per authenticated user.
- Encrypted file blobs using AES-256-GCM, with the encryption key resolved through the existing Secrets Manager.
- Owner-scoped metadata and bounded audit events stored in a separate AES-256-GCM encrypted AutoSort index sidecar. The financial ledger state and schema are not modified.
- All mutating API requests are serialized through an exclusive lock file in the AutoSort storage root, preventing concurrent read-modify-write requests from overwriting one another when processes share that root. A lock collision returns HTTP 423 with `Retry-After`; a lock is never reclaimed automatically based only on age. If a process crashes while holding it, the status endpoint exposes the lock and an operator must verify the owner is gone before removing it.
- Authenticated API for status, upload, listing, category correction, download, manifest export, explicit delete, and explicit import of detected public addresses as watch-only.
- Strict server-side MIME allowlist/signature sniffing, canonical base64/byte-size checks, and rejection of active/executable signatures/extensions. Files remain quarantined by default; previews are suppressed while quarantined.
- Explicit owner approval is required by the API for quarantine release, watch-only address import, and deletion. The UI uses confirmation prompts and sends the server-checked approval flag.
- Upload is disabled unless the configured AutoSort root is under `/data` and `/proc/mounts` confirms an exact `/data` mount. Status reflects that check; app-local storage is not accepted as durable.
- Bounded upload limits: 5 MiB per file, 12 MiB per batch, 10 files per batch.
- The existing Google Drive UI placeholder is replaced with an AutoSort workspace. It no longer displays invented Drive files or a simulated successful sync.

## Important limitations and gates

- Google Drive folder listing is now read-only and requires an authenticated session plus a real OAuth bearer token. The former mock fallback has been removed.
- Importing selected Drive files directly into AutoSort is deliberately not enabled yet. The old `/api/drive/sync` endpoint now returns `501 GOOGLE_DRIVE_IMPORT_NOT_CONNECTED` instead of claiming success.
- The server reports storage verified only when `/data` is an actual mount in `/proc/mounts` and the configured AutoSort root is under it. Otherwise uploads return `503 AUTOSORT_DURABLE_STORAGE_UNVERIFIED` rather than writing to ephemeral storage.
- If no strong existing encryption secret can be resolved, upload and download fail closed. No secret value is returned to the client. Keep the encryption key stable; key rotation requires a separately tested re-encryption plan.
- The first UI/API pass uses small bounded base64 JSON uploads. Larger uploads should move to streaming multipart ingestion after the production storage boundary is confirmed.
- Public wallet addresses found in files require an explicit owner confirmation checked server-side and are registered as watch-only. No ownership, signing authority, balances or spendability are inferred.
- No AutoSort job worker is started yet. Classification and storage happen synchronously in a bounded request. A durable queue and backup/restore integration should be added only after the real persistent storage mount and restart behavior are verified.

## Financial and production safeguards

The ZIP's independent database and startup seeding are not copied. Its generic worker is not copied: its source automatically advances a withdrawal from provider-accepted to settled after a delay without an external bank settlement proof. That behavior is incompatible with UNIFIED7's evidence requirements and must never be deployed.

No financial ledger balances, transactions, wallet keys, identity/KYC locks, provider credentials or existing database files are rewritten by this integration. No production merge, Render configuration change, service restart, paid resource or deployment is included.

## Verification

- Archive CRC validation passed; duplicate uploads have identical SHA-256.
- Synthetic upload-security tests were added to `npm run test:autosort` for MIME allowlisting/signatures, active/executable rejection, canonical base64, size bounds and quarantine. A manual Node 22.16 run of a local mirrored synthetic validator test passed; the repository's committed script has not been executed from a checkout.
- Full repository lint/build and end-to-end API tests are still required in CI. The API's owner-approval/quarantine routes, persistent-mount gate and concurrent mutation-lock behavior remain unverified by runtime tests. The new cross-process mutation lock also needs concurrent-request and crash/stale-lock recovery tests before merge. The previously observed GitHub Actions runner startup issue means a green build/test result must not be assumed.
- Before relying on AutoSort as an authoritative archive: confirm the encryption secret exists, confirm a persistent mount, test encrypted upload/download and restart recovery on a non-production test file, and verify file metadata remains owner-scoped.

## Rollback

For this isolated draft, rollback is a normal Git revert of the AutoSort branch commits or closing the draft PR. No production database/schema rollback, secret/config change, or Render action is required because the branch has not merged or deployed.
