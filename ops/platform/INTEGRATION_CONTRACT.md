# UNIFIED7 integration adapter contract

## Purpose

Define the boundary between the existing UNIFIED7 application and the isolated Activepieces integration lab. This is a contract for the next implementation phase; it does not claim that an API adapter, webhook receiver, or connector is already deployed.

## Current implementation boundary (2026-11-27)

The application currently mounts an authenticated browser-session integration router. It exposes a metadata-only registry and three owner-bound, read-only provider routes: Wise balance observations, Coinbase Advanced Trade account available-balance observations using CDP ES256 credentials, and Stripe platform-balance observations. Generic adapter POST dispatch remains fail-closed with HTTP 501 and `executed: false`. The service-envelope validator in `api/integration-adapter-policy.ts` is not yet wired to an inbound Activepieces service route; it does not provide durable idempotency, resource ownership enforcement, or persistent audit by itself. Therefore, **Activepieces is not yet connected to this gateway**. See [INTEGRATION_GATEWAY_STATUS.md](./INTEGRATION_GATEWAY_STATUS.md) for the source-level review and outstanding gates.

The proposed API shape and permission identifiers below remain a design target for the separate service-to-service bridge, not an assertion that those endpoints are live.

## Authority and data ownership

- The existing UNIFIED7 ledger remains authoritative for current financial records.
- Activepieces is an orchestration and connector runtime only. It is not a ledger, wallet, identity provider, signing service, or source of settlement truth.
- Workflow runs may request a UNIFIED7 operation, but the UNIFIED7 API must independently authenticate, authorize, validate and record it.
- A connector response is evidence of that connector's response only. It must not be promoted to bank settlement or chain finality without independent evidence.
- Never copy private keys, seed phrases, signing shares, production database files, or long-lived provider secrets into workflow inputs, task payloads, logs, or repository files.

## Adapter API shape

The first adapter should be a small server-side module inside UNIFIED7, not a new public endpoint exposed by the lab.

A future internal request envelope:

```json
{
  "schema_version": "1",
  "request_id": "uuid",
  "idempotency_key": "opaque-unique-key",
  "actor": { "type": "service", "id": "activepieces-adapter" },
  "action": "provider.status.read",
  "resource": { "type": "provider_connection", "id": "opaque-id" },
  "requested_at": "RFC3339 timestamp",
  "parameters": {}
}
```

The envelope is illustrative. It is not an implemented route or an authorization grant.

## Required controls

1. **Private transport:** connect over loopback or a private VPN/network. Do not publish the integration API or PostgreSQL/Redis ports to the internet.
2. **Service identity:** use a dedicated, revocable service identity. Do not reuse a human session cookie or an administrator token.
3. **Allow-list:** map each service identity to explicit action names and resource scopes. Deny unknown actions by default.
4. **Idempotency:** persist an idempotency key and request hash before executing side effects. Replays return the original outcome; a changed payload with the same key is rejected.
5. **Validation:** validate schema version, actor, resource ownership, parameter bounds and request age. Reject oversized or malformed payloads.
6. **Audit:** record request ID, service identity, action, resource ID, decision, result class and timestamps. Never log secrets or full sensitive provider payloads.
7. **Webhook verification:** verify provider signatures against the raw request body, enforce timestamp tolerance, deduplicate event IDs and retain verification outcome.
8. **Timeouts and retries:** use bounded timeouts, exponential backoff with jitter, maximum attempts and a dead-letter state. Retry only operations documented as safe/idempotent.
9. **Human approval:** require owner approval for production changes, credential changes, money movement, signing, broadcasting, withdrawals, beneficiary changes and account linking.
10. **Kill switch:** support immediate revocation of the service identity and disabling of all integration dispatch.

## Initial permitted action set

The first release should be read-only:

- `system.health.read`
- `provider.status.read`
- `asset.observations.read`
- `workflow.run.status.read`

These are proposed permission identifiers, not existing routes. Do not expose transaction creation, signing, broadcasting, withdrawal, payout, beneficiary mutation, secret reveal, or production configuration mutation through this adapter.

## Event lifecycle

Use distinct states so a workflow cannot claim more than the evidence proves:

- `received`: request accepted by UNIFIED7.
- `validated`: authentication and policy checks passed.
- `submitted`: an external provider accepted a submission request.
- `acknowledged`: a provider returned a correlated acknowledgement.
- `confirmed`: independent provider/bank/chain evidence confirms the outcome.
- `failed` / `expired` / `reconciliation_required`: terminal or operator-review states.

A workflow completion event is not equivalent to `confirmed`.

## Acceptance tests before enabling a connector

- Invalid identity, expired timestamp, unknown action and out-of-scope resource are denied.
- Duplicate idempotency key does not execute a side effect twice.
- Same key with a different request hash is rejected.
- Invalid webhook signature and replayed event ID are rejected.
- Logs contain correlation IDs and decision metadata but no credentials or sensitive payloads.
- Revoking the service identity immediately blocks new requests.
- The adapter cannot access ledger storage directly and cannot invoke signing or money-movement code paths.

## Rollout sequence

1. Implement the adapter as a read-only module behind existing UNIFIED7 authentication and authorization conventions.
2. Add unit tests for policy, idempotency, webhook verification and redaction.
3. Run integration tests against synthetic records and a disposable local Activepieces instance.
4. Verify no production database, wallet, vault or signing material is mounted or reachable.
5. Review logs, network rules, backup and restore behavior.
6. Only then consider a narrowly scoped provider connector. Production write permissions remain separately approval-gated.
