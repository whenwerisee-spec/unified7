# UNIFIED7 Live Diagnostic Snapshot — 2026-11-28

Read-only inspection of Render service `srv-dandh86gekts738k9tpg`.

## Latest deploy
- Deploy ID: `dep-dc52m53bc2fs73afm540`
- Commit: `0dc7a0d6737a78db896c176508512bd665440764` — “Register connected wallets for unified asset sync”
- Build succeeded; deploy reported live/succeeded.
- Start 2026-11-28 01:15 UTC; finish 01:17 UTC.

## Startup
Logs indicate production server on port 10000; Interac gateway initialization; unauthenticated Wise balance socket disabled; asset sync scheduled every 15 minutes; snapshot path `/data/unified7-asset-snapshots.enc`; SQLite vault schema initialization.

## Wallet sync status
One worker cycle reported `UNIFIED_ASSET_SYNC_NO_AUTHENTICATED_USERS` and retained its previous snapshot. This preserves prior observations rather than replacing them with an empty set, but it does **not** verify an authenticated live wallet scan. Next diagnostic should verify owner/session/address registrations without exposing credentials.

## Process signal
A later log recorded SIGTERM (“Polite quit request”). This alone does not establish a crash; correlate with deployment and service events.

## Limits
This confirms a successful deploy/startup and selected logs only—not full application health or external financial settlement. No signing/broadcast, ledger migration, database creation, service configuration change, or restart was performed.
