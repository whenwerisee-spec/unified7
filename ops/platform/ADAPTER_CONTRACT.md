# UNIFIED7 integration adapter contract

Status: design contract for the isolated integration lab. No production connector is authorized by this document.

## Boundary

All external providers are accessed through a UNIFIED7-owned adapter API. Workflow tools may request adapter operations, but they must not receive production database credentials, wallet seed phrases, private keys, signing keys, or unrestricted provider tokens.

Initial adapter mode is **read-only**. A provider-specific adapter must declare its capabilities and data classification before it can be enabled.

## Required adapter manifest

Each adapter must ship a reviewed manifest conforming to [`adapter-manifest.schema.json`](./adapter-manifest.schema.json). The schema is a metadata contract; it does not grant permissions or enable runtime execution. Each manifest must contain:

- Stable adapter ID and version; source repository and exact licence.
- Provider name, API base domains, documented authentication method and required scopes.
- Declared operations, each marked read-only or write-capable.
- Data collected, data emitted, retention period and jurisdiction considerations.
- Rate limits, timeout, retry policy, idempotency support and pagination behavior.
- Health probe that does not expose credentials or personal data.
- Redaction rules for logs and error messages.
- Test fixtures using synthetic data only.

## API shape

Use a versioned internal API. Example contract (illustrative, not an implemented endpoint):

```http
GET /internal/adapters/v1
GET /internal/adapters/v1/{adapterId}/health
POST /internal/adapters/v1/{adapterId}/operations/{operationId}
```

Every request must carry an authenticated workload identity, correlation ID, bounded deadline and an idempotency key for operations that can change external state. The gateway validates the adapter manifest and the caller's permission before dispatch.

## Permission classes

| Class | Examples | Default |
|---|---|---|
| R0 | Health, public metadata | Allow in lab |
| R1 | Read owner-authorized account data | Disabled until explicit account consent and scoped credentials |
| W1 | Create/update provider-side records | Deny; require explicit per-operation approval |
| M1 | Payments, withdrawals, transfers, signing, broadcasting | Deny in this platform slice; separate high-assurance authorization design required |

A broad instruction to automate integrations is not a provider credential, legal authority, or approval to move money.

## Reliability and audit

- Enforce allowlisted outbound domains; deny arbitrary URLs and private-network SSRF targets.
- Apply per-provider concurrency and rate limits.
- Use bounded exponential backoff with jitter; do not retry non-idempotent writes automatically.
- Persist operation metadata and status, not secrets or raw sensitive payloads.
- Record actor, adapter/version, operation, permission decision, correlation ID, timestamps and outcome.
- Redact authorization headers, cookies, tokens, personal identifiers and financial account details.
- Fail closed when authentication, policy, provider schema or audit persistence is unavailable.

## Acceptance tests before enabling any adapter

1. Manifest schema and licence review pass.
2. Synthetic read-only contract tests pass.
3. Egress policy blocks unapproved hosts and private IP targets.
4. Logs and traces contain no credentials or sensitive payloads.
5. Timeout, rate-limit, provider outage and malformed-response tests pass.
6. Permission denial is verified for every write and money-moving operation.
7. Owner explicitly approves the provider, scopes and environment.

## Production boundary

The integration lab remains separate from the existing UNIFIED7 ledger, wallet stores, identity/KYC records and secrets. No migration, production mount, key rotation, signing or money movement is part of this work.

## Implemented gateway surface

The application mounts `api/integration-gateway.ts` at the server level:

- `GET /api/integrations/registry` requires an authenticated UNIFIED7 session and reports adapter policy/configuration metadata only.
- `GET /api/integrations/wise/balances` is the first registered adapter operation. It is read-only, requires an explicit `WISE_OWNER_USER_ID` / `WISE_OWNER_EMAIL` (or the corresponding sovereign owner binding) and a server-side Wise token, and returns only profile type, currency, amount, and observation time. It never returns credentials or account identifiers. Empty or failed provider responses remain unavailable, not zero.
- `GET /api/integrations/coinbase/accounts` is the second registered adapter operation. It uses the existing Coinbase Advanced Trade client, requires an explicit `COINBASE_OWNER_USER_ID` / `COINBASE_OWNER_EMAIL` (or sovereign owner binding), and accepts only CDP ES256 credentials for this gateway. It performs GET-only cursor pagination with a 250-account page size and a strict five-page cap, returns currency plus available balance only, and omits account IDs and credentials. The response explicitly reports `paginationComplete`, `hasMore`, and `pagesFetched`; callers must not treat a capped partial result as an exhaustive account inventory. Repeated, missing, or malformed continuation cursors fail closed. The HTTP query string is appended separately while the CDP JWT signs only the documented request path. Legacy HMAC keys are not accepted by this read-only gateway.
- `GET /api/integrations/stripe/balance` is the third registered adapter operation. It requires an explicit `STRIPE_OWNER_USER_ID` / `STRIPE_OWNER_EMAIL` (or sovereign owner binding) and a usable live `STRIPE_SECRET_KEY`. It queries only Stripe's fixed platform `/v1/balance` endpoint, returns available and pending amounts grouped by currency, and does not aggregate connected accounts or invoke payout/transfer endpoints. Test keys are not accepted.
- `POST /api/integrations/:adapterId/operations/:operationId` is a fail-closed dispatch placeholder. Unregistered operations return HTTP 501 with `executed: false`.

A configured Wise token is reported as `CONFIGURED_UNVERIFIED` in the registry until a successful live balance request is made. No write, payout, signing, broadcast, or money-movement operation is enabled by this gateway. The remaining providers are not registered merely because their names appear elsewhere in the application.

## Provider not yet eligible: Plaid

Plaid is intentionally not registered in the gateway. Repository inspection found frontend flows that synthesize `public-sandbox-*` / `access-sandbox-*` tokens, and one modal can add a selected account's displayed balance to local holdings without a verified Plaid account response. The expected Link-token creation and public-token exchange calls appear in UI code, but a corresponding server-side Plaid client/exchange implementation and verified encrypted access-token persistence were not located in this review. Therefore UI presence, environment-variable presence, or a successful-looking modal transition must not be treated as a live Plaid connection or verified bank balance.

Before enabling Plaid, implement server-side Link token creation and public-token exchange with the official SDK, bind the resulting Item to the authenticated owner, encrypt access tokens using the existing approved secrets/storage mechanism, implement read-only `/accounts/balance/get` with pagination and freshness metadata, and remove all synthetic-token and local-balance-credit fallbacks. Do not import any UI-provided bank balance into holdings or the financial ledger.
