# UNIFIED7 Asset-Movement Readiness Audit
Date: 2026-11-26
Baseline: 863c189cd8df2e7d627455d7a4b808858d831adf
Scope: Read-only source and production inspection. No secrets, balances, ledgers, or live transaction state accessed or modified.

## Confirmed production observations
- Render service `unified7` is live on the latest deployment at baseline commit.
- Runtime logs indicate safe standby: `MARSHALL_WALLET_PRIVATE_KEY`, exchange credentials, and `SOVEREIGN_ADMIN_EMAILS` are missing.
- Runtime logs report Secrets Manager client not initialized because no explicit credential source is configured.
- Public read-only health endpoint reports Wise integration disabled.
- No live secrets were read or revealed.


## Additional live-runtime evidence (2026-11-26 22:00–22:40 UTC)
- Render reports the production service is **not suspended**, on the Free plan, and currently tracks `main`; the latest live deploy is commit `863c189cd8df2e7d627455d7a4b808858d831adf`. The audit branch is not deployed.
- Application logs report **4 sovereign wallet balances loaded from the database**. This is a database-load count, not a complete multi-chain token scan or proof of spendable on-chain funds.
- The unified asset sync worker repeatedly failed to create `/data` with `EACCES: permission denied`; the previous encrypted snapshot was retained. The Render service detail returned no disk mount configuration, so persistent-disk availability/mounting needs operator verification before changing the storage path.
- Price polling returned no live provider data and used fallback reference rates. Those fallback rates must not be represented as live market quotes.
- The secrets manager again logged that its GCP client was not initialized because no explicit credential source was configured.
- The backup watchdog logged a byte-for-byte ledger backup verification (5,132 bytes) and no backup pruning. This log is evidence of that watchdog event only; it is not an independent restore test.
- The application process later received SIGTERM. The log alone does not establish whether this was a platform restart, deploy, or operator action.
- GitHub Actions run `45906192558` associated with the latest branch update ended in `startup_failure` and returned no jobs. No CI test/build result is available yet.

## Google Secret Manager readiness logic
- The audit branch now recognizes a Google project ID together with an explicit ADC file, credentials source, `GOOGLE_CLOUD_USE_ADC=true`, or `GCP_WORKLOAD_IDENTITY_PROVIDER`.
- Integration status remains `UNKNOWN` when configuration is present until an authenticated read-only Secret Manager request succeeds. Environment-variable presence is not treated as proof of authentication.
- Regression assertions cover project-only rejection and ADC/WIF configuration recognition. They are committed but have not yet been executed in CI.

## Source-level findings requiring remediation
1. Generic EVM send path uses native-coin amount encoding; token selections must not be routed through native ETH send. Add asset-type-specific transfer construction and fail-closed guards.
2. Network and chain-id validation must be mandatory before any signing or broadcast.
3. Bitcoin native broadcast is explicitly gated by `BTC_ENABLE_BROADCAST=true` and requires `BTC_SIGNING_WIF` and `BTC_SOURCE_ADDRESS`; source address is checked against the key.
4. Secret inventory and startup count were inconsistent (23 startup keys versus 18 displayed keys); this branch now uses one 30-key canonical registry and returns metadata only, without masked value fragments.
5. The original Secrets UI was a static placeholder backed by INITIAL_SOVEREIGN_SECRETS. This branch replaces it with an authenticated metadata-only view backed by /api/secrets/inventory; no reveal/copy/rotation of credential values is offered.
6. Production secret bootstrap can fall back to a deterministic seed for missing encryption/JWT keys. Ledger encryption also falls back to plaintext when its key is absent, and decryption tries hard-coded fallback keys. This is a critical custody/data-confidentiality issue requiring a separately planned, state-preserving remediation. Do not rotate keys or alter encrypted ledger state as part of this audit.
7. Wise adapter currently reports disabled in production.
8. Withdrawal/provider requests must be labeled pending until provider response and independent reconciliation evidence establish completion.
9. Address Hub browser-local key/seed storage must not be used for production custody; remove/disable unsafe key export/storage paths and recommend hardware-backed or server-side custody.
10. Bitcoin address generation must be reviewed against standard derivation and tested vectors before production deposit use.

## Non-goals for this audit branch
- No live transaction signing or broadcast.
- No real provider payout/withdrawal.
- No secret rotation or replacement.
- No ledger/database migration, reset, or balance edit.
- No production deployment or merge.

## Acceptance gates for subsequent implementation
- Unit tests for native EVM transfers and ERC-20 transfers (including decimals and wrong-chain rejection).
- Tests that token transfer requests cannot reach native-coin handler.
- Signing key never returned by any UI/API/log.
- Secret inventory returns metadata only, uses one canonical key registry, and reconciles source and missing status.
- Secrets UI reads the authenticated server inventory and never renders credential values.
- Missing production encryption/authentication keys cannot silently fall back to deterministic or plaintext behavior; any remediation must preserve access to existing encrypted data.
- Withdrawal status state machine distinguishes requested, provider-accepted, submitted, confirmed, failed, and externally settled.
- Bitcoin transaction test vectors and testnet-only integration tests; broadcast remains disabled by default.
- Independent review of all changes before merging or deployment.


## Follow-up repair (2026-11-26)
- Commit `7add2c6fe63becc4ed13fdebefe8544334a8ee5f` removes the baked-in `0x742d35…f44e` fallback from the browser live-portfolio polling hook. Polling now requires an explicitly connected wallet, selected vault, or configured `VITE_MARSHALL_ADDRESS`. This prevents silent observation of an address that has not been explicitly selected/configured in that client session.
- This change is limited to read-only balance polling. It does not establish address ownership, signing authority, asset spendability, or completeness of token discovery.
- Existing Address Hub browser storage and signing-key custody remain unresolved; no stored key material was read, migrated, deleted, or rewritten.
- No CI result is available for this follow-up commit yet. Production `main` remains unchanged.

## Follow-up UI truthfulness repairs (2026-11-26)
- Commit `90deae9` changes the wallet header from the unsupported green `Key Authority Active` claim to an amber `Signer Status Unverified` label. The label no longer implies a verified signer merely because the wallet component is mounted.
- Commits `49d857c` and `ee0c1d9` rename Address Hub's address action from `Promote` / `Main Signer Authority` to `Select` / `address display`. The confirmation now explicitly says that selecting an address does not verify signing authority. The existing selected-address override behavior is preserved.
- These are presentation/truthfulness changes only. No key material or stored wallet records were read, migrated, deleted, or rewritten. No signing or transaction was attempted.

## Production persistence re-check (2026-11-26 23:45 UTC)
- Re-inspected Render service `unified7` (`srv-dandh86gekts738k9tpg`): it is running and not suspended, but the service is on the Free plan. The service metadata response did not expose a persistent-disk mount configuration.
- Queried service logs for 2026-11-26 22:30–23:50 UTC. The worker was scheduled at 23:26:43, 23:38:47, and 23:41:16 UTC; each corresponding cycle failed with `EACCES: permission denied, mkdir '/data'` at 23:27:13, 23:39:17, and 23:41:47 UTC. No successful snapshot-persisted event was returned in that query.
- Queried Render service events from 2026-09-01 through 2026-11-26 for disk create/update/delete/restore events; the result was empty. This is not proof that no disk exists, but the available service metadata and event history do not establish a mounted writable persistent disk.
- No storage path was redirected to `/tmp`, no disk was created/attached, and no database path or ledger file was modified. Those would require explicit confirmation of the existing disk and its mount configuration.
- Current blocker is an infrastructure mount/permission mismatch, not a demonstrated application encryption failure. Keep the previous encrypted snapshot intact; the worker's error path reports that the previous snapshot is retained.


## Read-only unified asset endpoint repair (2026-11-26 23:55 UTC)
- Production probe of `GET /api/assets/unified` returned HTTP 404. Source tracing showed the handler existed in `api/custom-api.ts`, but the production `server.ts` did not mount that legacy catch-all router.
- Extracted the read-only observation logic into `api/unified-assets-api.ts` so it can be mounted without mounting unrelated legacy auth, trade, and withdrawal routes.
- `server.ts` now mounts only `GET /api/assets/unified` behind the server's canonical `requireAuth` middleware. The existing `custom-api.ts` route delegates to the same handler for compatibility.
- The handler continues to use the authenticated user's wallet rows, owner-binding checks for imported addresses and Wise balances, source-separated observations, and explicit non-assertions of ownership/signing/spendability. No client-supplied user ID or address was introduced.
- Static source verification confirms one production route mount and the isolated handler import. This is not a runtime or build test.
- The latest GitHub Actions run for the branch head ended in `startup_failure` with zero jobs created; no passing CI result is available. The draft PR remains unmerged. No production deployment, ledger edit, wallet/key operation, provider transfer, or transaction was performed.
