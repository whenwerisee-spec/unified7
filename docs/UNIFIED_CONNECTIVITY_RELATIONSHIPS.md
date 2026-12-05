# UNIFIED7 Connectivity and Relationship Map

Status: architecture inventory and implementation contract. This document does not claim that any provider is connected, authenticated, capability-verified, or financially operational.

## 1. System relationship model

```text
Owner identity + authenticated session
              |
              v
       UNIFIED7 API boundary
              |
       +------+-------------------+
       |                          |
       v                          v
 Integration Registry       Account-scoped services
       |                          |
       |                          +--> Wallet records
       |                          |      |
       |                          |      v
       |                          |  Read-only chain observers
       |                          |  (EVM / Bitcoin / Solana)
       |                          |
       |                          +--> Wise account adapter
       |                          |
       |                          +--> Ledger + audit records
       |
       +--> Provider adapters (Wise / Stripe / bank rails / RPC)
                    |
                    v
            External provider APIs

Background execution:
 durable queue -> isolated worker -> adapter -> result/ack -> audit event
                       |
                       +-> retry / dead-letter / operator review

Observability:
 API probes + adapter evidence + worker heartbeat + persistence health
                       |
                       v
              Connections / telemetry UI
```

## 2. Existing code components and intended relationships

| Component | Current role in repository | Relationship to wire/verify |
|---|---|---|
| `src/lib/integration-registry.ts` | Provider catalog and 12-state status model | Single source of provider identity, declared capabilities, configuration state, and timestamped probe evidence |
| `api/sovereignUniversalGatewayApi.ts` | Authenticated gateway status and audit endpoints | Authenticated API boundary; status endpoint currently reports configuration summaries, not live provider handshakes |
| `src/components/ConnectionsTelemetryHub.tsx` | Connections and telemetry UI | Must display server-returned probe evidence and distinguish unavailable from unverified; must never fabricate latency or successful checks |
| `src/lib/live-connection-logger.ts` | Connection telemetry model | Persist probe results with provider ID, probe type, timestamp, duration, outcome, and safe error code |
| `src/lib/unified-asset-sync-worker.ts` | Read-only multi-source asset observations | Reads account-scoped wallet records and configured provider observations; writes asset snapshots separately from the financial ledger |
| `src/lib/persistent-queue-worker.ts` | Queue interface and retry model | Current implementation is process-memory only and its dispatcher marks jobs complete without executing adapters; it is not yet a durable operational queue |
| `src/db/ledger.ts` | Existing account/ledger persistence boundary | Remains authoritative for current app state; no migration, reset, or storage-path change is authorized by this document |

## 3. Required relationship contracts

1. **Identity -> resources:** every wallet, provider account, job, webhook, and audit event must be scoped to an authenticated owner/account ID. Never infer ownership from a public address or provider label.
2. **Registry -> adapter:** each registry entry resolves to one adapter implementation and a declared set of supported operations. Missing adapter means `NOT_CONFIGURED` or `UNAVAILABLE`, never success.
3. **Adapter -> provider:** outbound requests use the provider's documented authentication and signature rules. Secrets are read server-side from the existing secret-management boundary and never returned to the browser or logs.
4. **Provider -> evidence:** distinguish network reachability, authentication, permission, capability verification, provider acceptance/acknowledgement, and final external settlement as separate states.
5. **Queue -> worker:** jobs are durable before acknowledgement, idempotent, owner-scoped, bounded by retry/backoff, and recorded in a dead-letter queue on terminal failure. Financial execution requires explicit authorization and must not be triggered by a generic health probe.
6. **Worker -> ledger:** read-only observers may append observation records/snapshots in their own storage domain. They must not alter balances, transactions, or settlement state in the financial ledger.
7. **Telemetry -> UI:** UI status must come from real server evidence. No random latency, synthetic heartbeat, hard-coded active counts, or claims such as “connected” based only on environment-variable presence.
8. **Audit -> operator:** every connection change, provider response, webhook verification, retry, and manual approval has a timestamped audit record with secrets and sensitive account metadata redacted.

## 4. Implementation order

### Phase A — inventory and truthful status
- Enumerate every provider registry entry and find its adapter, route, auth source, health probe, and tests.
- Generate a machine-readable relationship matrix from code, not manually maintained UI labels.
- Replace simulated telemetry fallbacks with explicit `LOCAL_ONLY` / `BACKEND_UNAVAILABLE` states.
- Make configuration summaries explicitly non-healthcheck results.

### Phase B — internal connectivity
- Verify authenticated API routes and shared session handling.
- Connect registry reads and probe writes to the existing persistence layer.
- Connect telemetry UI to the authenticated audit endpoint.
- Add contract tests for owner isolation, missing credentials, invalid credentials, timeout, permission denied, and provider outage.

### Phase C — provider adapters
- Implement one provider adapter at a time using official provider APIs and current documented scopes.
- Separate read-only account/balance checks from payment creation, signing, and payout execution.
- Require verified webhook signatures and idempotency keys for inbound events.
- Do not claim bank-rail connectivity without provider-issued acknowledgement evidence.

### Phase D — durable background work
- Replace the in-memory queue stub with a durable queue only after selecting and provisioning an owner-controlled persistence/queue backend.
- Add worker leases, idempotency, retries, dead-letter inspection, heartbeat, and graceful shutdown.
- Preserve current ledger and wallet state; no destructive migration or key rotation.

### Phase E — end-to-end verification
- Test each edge in the relationship graph independently, then test the complete flow.
- Publish evidence per edge: request/response class, timestamp, latency, auth result, capability result, and correlation ID.
- Verify deployment and runtime behavior before calling any integration operational.

## 5. Safety and truthfulness gates

- Do not move funds, sign/broadcast transactions, create payouts, or change account credentials as part of connectivity testing.
- Do not mark a transfer settled based on a local ledger entry, generated receipt, HTTP 200 alone, or provider submission alone.
- Do not treat public wallet addresses as owner-controlled until ownership is verified.
- Do not run schema migrations, replace database files, rotate encryption keys, or overwrite production secrets without explicit owner approval.
- A service being deployed is not proof that its provider integrations or background workers are healthy.
