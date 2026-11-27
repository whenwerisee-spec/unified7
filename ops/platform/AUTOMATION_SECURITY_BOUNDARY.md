# UNIFIED7 automation security boundary

## Purpose

Define the boundary between the isolated Activepieces integration lab and the UNIFIED7 application before any connector is allowed to affect application or financial state.

## Trust zones

1. **Automation lab** — Activepieces app, a separate worker, and dedicated PostgreSQL/Redis volumes. The worker receives only its scoped worker token and internal app URL; it has no DB/Redis credentials and no network route to those data services. Treat every flow and connector package as executable third-party code.
2. **Adapter gateway (planned)** — a small UNIFIED7-owned API that authenticates service identities, validates schemas, enforces allowlists and records immutable request/response audit events.
3. **Application API** — existing UNIFIED7 application services. The automation lab must not connect directly to the ledger database, filesystem, wallet store or secrets vault.
4. **Financial execution boundary** — signing, withdrawal, transfer, payout, trading and cash-out operations. No automation flow may invoke these directly.

## Initial permitted capabilities

- Read-only health/status probes.
- Read-only provider metadata and connector capability discovery.
- Non-sensitive workflow notifications to explicitly configured destinations.
- Test-mode webhook intake using synthetic data.
- Reconciliation drafts that remain pending human review.

## Prohibited until separately designed and verified

- Wallet seed/private-key access or transaction signing.
- Broadcasting blockchain transactions.
- Bank transfers, payouts, withdrawals, cash-outs or trading.
- Ledger writes, balance adjustments or settlement-status promotion.
- Secrets export, credential reveal or broad provider scopes.
- Arbitrary shell, filesystem, Docker-socket or host-network access from flows.
- Unauthenticated inbound webhooks or public exposure of the Activepieces admin UI.

## Required adapter contract

Every adapter endpoint must have:

- Dedicated service identity and revocable credential.
- Explicit per-operation allowlist and least-privilege scope.
- Request schema validation, size limits and replay protection where applicable.
- Idempotency key for any operation that can create a record or provider request.
- Correlation ID and append-only audit event with actor, operation, timestamp and outcome.
- Strict timeout, retry budget and dead-letter handling.
- Separate statuses for local request, provider acknowledgement and independently verified external completion.
- Rate limits and bounded concurrency.
- No secrets or full financial account identifiers in routine logs.

## Approval model

The adapter must reject high-impact actions by default. A future approval service must bind an approval to the exact operation, amount, currency, destination, network, fees, expiry and idempotency key. Any change to those fields invalidates the approval. Approval must be checked server-side immediately before execution; a UI confirmation alone is not sufficient.

Standing permission to develop infrastructure is not a per-transaction approval and must never be interpreted as authorization to move funds.

## Network rules

- Keep PostgreSQL and Redis on the private data network shared only with the Activepieces app. The worker must remain on the separate worker-link network and must not receive an `.env` file or DB/Redis credentials.
- Bind the Activepieces UI to loopback until a hardened reverse proxy, TLS, MFA and access policy are in place.
- Do not mount the Docker socket into automation containers.
- Do not share host PID/network namespaces.
- Set Activepieces worker user-code egress to `AP_NETWORK_MODE=STRICT`; keep an explicit allowlist for any later internal integration exception. The worker must not reach cloud metadata endpoints, private control planes, loopback or link-local destinations from flow code.
- Keep production credentials out of the lab.

## Rollout gates

1. Adapter threat model and endpoint contract reviewed.
2. Synthetic-data integration tests pass.
3. Authentication, authorization, replay, rate-limit and audit tests pass.
4. Backup and restore drill passes.
5. Security review confirms no path from automation to ledger or signing keys.
6. Owner approves the exact connector scopes and environment before any production credential is added.

## Status

Design boundary only. No adapter endpoint, production credential, financial permission or signing integration is active.
