# Integration Gateway Implementation Status

Reviewed: 2026-11-27
Branch: `ops/four-agent-workstreams-2026-11-27`
Scope: source-level review of the integration gateway, adapter policy, server mount and regression tests.

## Verified implementation

- `api/integration-gateway.ts` is mounted by `server.ts`.
- The router applies the existing authenticated-session middleware globally and rejects requests without an authenticated user ID.
- The registry exposes three implemented adapters: owner-bound, read-only Wise balance observations, Coinbase Advanced Trade account available-balance observations using CDP ES256 credentials, and Stripe platform-balance observations.
- The Wise route checks explicit owner binding and server-side credential presence, uses the fixed existing Wise client, returns no credential material, and fails closed when live observations are unavailable.
- The Coinbase route checks explicit owner binding, accepts only parsed CDP ES256 credentials (not legacy HMAC), makes fixed GET requests to the Advanced Trade accounts endpoint using cursor pagination (250 accounts per page, at most five pages per request), returns currency and available-balance observations without account identifiers, and reports `paginationComplete`, `hasMore`, and `pagesFetched` so capped results are never mistaken for exhaustive inventory. Missing, malformed, or repeated continuation cursors fail closed.
- All three provider routes require every configured owner binding (user ID and/or email) to match; a matching email cannot override a conflicting configured owner ID.
- The Stripe route checks explicit owner binding and a live server-side key, calls only the fixed `/v1/balance` GET endpoint, keeps available and pending currency balances separate, and fails closed on provider/schema errors.
- The registry entries report configuration metadata only; configured credentials are not proof of successful provider requests or independent ownership verification.
- A successful route response's `external*Verified` flag means the provider API returned a usable response under the configured credentials; it does not independently prove beneficial ownership, bank settlement, or chain finality.
- Static source-contract regression tests check router mounting, session authentication, all six owner-binding checks, CDP-only Coinbase credentials, fixed GET-only provider requests, bounded Coinbase pagination/completeness metadata and fail-closed generic dispatch.
- A live HTTP test starts the gateway on an ephemeral loopback port, redirects the ledger singleton to a fresh temporary file, and verifies that anonymous requests to the registry, Wise, Coinbase, Stripe and generic dispatch routes are rejected before provider access. It does not use production ledger data or provider credentials.
- Generic adapter operation POSTs return HTTP 501 with `executed: false`; no provider request is made.
- `api/integration-adapter-policy.ts` independently validates a narrow read-only action allowlist, service actor identity, resource types, request size, parameter shape, secret-like parameter keys, bearer-token format and canonical UTC-millisecond request timestamps. Calendar dates normalized by JavaScript date parsing are rejected.
- The policy test syntax was corrected in commit `f8d032ec186b1d78774ab459ee5e79e505d914f9`; timestamp parsing was subsequently corrected and hardened, with malformed-date regression cases added.

## Important integration gap

The adapter policy module is **not currently imported or called by** `api/integration-gateway.ts`. There is no HTTP endpoint in the reviewed gateway that accepts the Activepieces service envelope and invokes `authorizeIntegrationRequest`. The validator is therefore a tested-in-source policy component, not an active authorization boundary for inbound Activepieces requests.

Do not describe the Activepieces adapter bridge as connected or operational until this gap is closed and verified.

## Required work before enabling an Activepieces read-only bridge

1. Add a dedicated service-to-service route, separate from browser-session routes.
2. Require a server-side integration bearer secret of at least 32 characters; never accept a secret from the request body or query string.
3. Call `authorizeIntegrationRequest` before dispatch and keep the action allowlist read-only.
4. Bind every resource ID to the authenticated principal/service identity; the current validator only checks its syntax and type.
5. Implement durable idempotency with a persistent unique constraint on the idempotency key and a stored response/result. The current validator only checks key syntax; it does not prevent duplicate execution.
6. Persist an audit record for accepted and rejected requests without storing bearer tokens or sensitive payloads.
7. Add bounded request-body parsing before the route, explicit rate limits, and a kill switch.
8. Add route-level tests for missing/invalid credentials, malformed envelopes, cross-principal resource IDs, duplicate keys, replay, forbidden write actions, and unavailable persistence.
9. Keep all financial execution, signing, withdrawals and broadcast actions outside this bridge.

## Validation status

- Source review: completed for the files listed above.
- Policy test source: syntax defect corrected and re-fetched from GitHub to confirm actual line breaks.
- Test execution: **not verified**. The latest GitHub Actions run (`46028385159`) ended as `startup_failure` with zero jobs created; this is not a test assertion failure, and the available run metadata does not identify the runner/startup cause. No passing CI run is available for the latest branch commits.
- Production deployment: not performed.
- Activepieces service: not connected to the production ledger, wallet, secrets manager or financial execution paths.

## Safety boundary

Until the requirements above are implemented and tested, retain the current fail-closed HTTP 501 behavior for generic adapter operations. Do not weaken the placeholder to make an integration appear connected.
