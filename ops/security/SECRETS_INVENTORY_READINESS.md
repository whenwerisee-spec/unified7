# UNIFIED7 server-side secrets inventory readiness

## Current implementation

- The canonical non-secret key catalogue is `src/data/secret-catalog.ts` (23 expected keys).
- `src/lib/secrets-manager.ts` reads from Google Cloud Secret Manager when an explicit credential source is configured, then from server environment variables.
- `setSecretInMemory()` is process-local only. It is labelled `in_memory_override`; it is not a durable encrypted vault.
- The inventory returns key name, source, configured/missing status and refresh metadata only. It never returns secret values or partial prefixes/suffixes.
- `GET /api/secrets/inventory` requires an authenticated session and an explicit owner/admin identity binding. It returns metadata only and sets `Cache-Control: no-store`.
- The Secrets UI fetches this endpoint using the same-origin session. It does not read or write the legacy browser secrets localStorage key, and it has no reveal/copy/export/import/rotate capability.

## Live runtime finding — 2026-11-27

The connected Render process logged:
- Secrets Manager loaded `0/23` operational secrets at startup.
- GCP Secret Manager client was not initialized because no explicit credential source was configured.
- The app entered safe standby and logged money-moving features deactivated.

This means the current process did not load the operational secret set through the configured Secrets Manager path at that startup. It does not prove that provider credentials were deleted from other stores or accounts.

## Safe activation sequence

1. Identify the authoritative owner identity and configure the owner binding server-side. Do not put owner emails or credentials in browser code.
2. Choose the intended secret source: explicit GCP workload identity / Secret Manager, or server environment variables. Do not treat process-local overrides as durable.
3. Verify the 23-key metadata inventory reports the expected configured/missing states. Never export raw values to the UI.
4. For each provider, perform a read-only authentication/health probe and record its actual response. A configured key alone does not prove that a provider account is connected or authorized.
5. Confirm encryption and JWT keys are durable and backed up before enabling ledger writes or financial operations.
6. Keep all signing, bank-transfer, trading and cash-out actions disabled until the required provider, identity, storage and approval checks pass.

## Explicitly not done

No secret value was printed, copied, exported, rotated, deleted or moved. No GCP credential, service account key, workload identity binding, provider token or production environment variable was created or changed.
