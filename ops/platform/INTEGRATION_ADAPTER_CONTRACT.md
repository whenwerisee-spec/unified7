# UNIFIED7 Integration Adapter Contract

Status: design contract; no production adapter is activated by this document.

## Purpose

Give every external provider, plugin, chain indexer, bank interface, messaging service and internal subsystem one predictable boundary. Integrations must not write directly to the financial ledger, access signing material, or bypass the principal's authorization policy.

## Required adapter metadata

Every adapter manifest must declare:

- `id`: stable reverse-DNS identifier (for example `com.example.provider`).
- `version`: semantic version of the adapter contract implementation.
- `displayName` and `description`.
- `capabilities`: explicit verbs such as `read.status`, `read.balance`, `submit.payment`; never infer capabilities from a provider name.
- `dataClasses`: categories read or emitted (public chain data, account metadata, transaction evidence, personal data).
- `requiredPermissions`: least-privilege scopes, each mapped to a policy decision.
- `credentialRefs`: secret-manager reference names only; never raw secret values.
- `networkEgress`: exact hostnames and ports required; deny all other egress by default.
- `webhook`: signature scheme, timestamp tolerance, replay protection and rotation procedure, if applicable.
- `healthCheck`: non-mutating probe and the exact claim it supports.
- `licence`, `source`, `versionPin` and `reviewedAt`.

Adapters without a manifest, licence review or explicit permission mapping remain disabled.

## Canonical event envelope

Events crossing the integration boundary use this logical envelope:

```json
{
  "eventId": "uuid",
  "eventType": "provider.status.observed",
  "schemaVersion": 1,
  "occurredAt": "2026-01-01T00:00:00Z",
  "receivedAt": "2026-01-01T00:00:01Z",
  "source": {
    "adapterId": "com.example.provider",
    "providerEventId": "opaque-provider-id"
  },
  "subject": {
    "principalId": "internal-principal-id",
    "resourceType": "provider-connection",
    "resourceId": "internal-resource-id"
  },
  "correlationId": "uuid",
  "idempotencyKey": "stable-operation-key",
  "classification": "confidential",
  "evidence": {
    "kind": "provider-acknowledgement",
    "verification": "signature-verified",
    "externalReference": "opaque-reference"
  },
  "payload": {}
}
```

The example is a schema illustration, not a real event or evidence record. Never place credentials, private keys, seed phrases, full payment-card data or raw bank authentication material in the event payload.

## Processing rules

1. Authenticate the caller before parsing privileged payloads.
2. Validate schema version, enforce a 64 KiB envelope limit, validate timestamp and source identity.
3. Verify webhook signatures over the exact raw request bytes; enforce a bounded timestamp window and replay/idempotency store.
4. Normalize provider status without upgrading evidence strength. A local request, provider acceptance, settlement instruction and externally confirmed settlement are distinct states.
5. Persist an immutable receipt/evidence record before acknowledging durable intake.
6. Use idempotency keys for retries. Duplicate delivery must return the original outcome and must not repeat a side effect.
7. Apply per-principal authorization and capability policy at execution time, not just at plugin installation.
8. Record an audit event for allow, deny, retry, timeout, cancellation and manual approval.
9. Fail closed when identity, signature, policy, credential reference or provider state cannot be verified.
10. Bound retries with exponential backoff, jitter, maximum attempts, deadlines and a dead-letter review queue.

## Capability risk classes

| Class | Examples | Default policy |
|---|---|---|
| R0 — public read | public prices, chain metadata, public status page | May run automatically with rate limits |
| R1 — private read | user-scoped balances, account status, private files | Explicit connection and scoped permission |
| R2 — reversible write | create draft, label, internal note, non-financial configuration | Explicit permission; audit and rollback |
| R3 — external side effect | send email, create external workflow, submit non-financial request | Per-action approval unless owner configures a narrow rule |
| R4 — financial/security critical | sign/broadcast, transfer, withdrawal, bank payout, key rotation, identity unlock | Disabled in agent/plugin runtime; separate owner-controlled approval and execution boundary |

Installing a plugin does not authorize every capability it exposes. A plugin may be enabled for read-only operations while its write capabilities remain disabled.

## Provider acknowledgement and settlement evidence

Use separate typed evidence states:

- `LOCAL_RECORDED`: recorded in UNIFIED7 only.
- `SUBMISSION_ATTEMPTED`: outbound request attempted; not proof of provider receipt.
- `PROVIDER_ACKNOWLEDGED`: authenticated provider response or signed callback accepted.
- `PROCESSING`: provider reports work in progress.
- `SETTLEMENT_REPORTED`: provider reports settlement; preserve provider and reference details.
- `EXTERNALLY_CONFIRMED`: independent authoritative external evidence has been validated.
- `REJECTED`, `FAILED`, `REVERSED`, `UNKNOWN`: explicit non-success or unresolved states.

Never infer `EXTERNALLY_CONFIRMED` from a local receipt, generated reference, HTTP 200, provider website reachability, or an unsigned callback.

## Operational isolation

- Run each adapter with a dedicated service identity and scoped secret references.
- Keep adapters off the production ledger's filesystem and database credentials.
- Route financial intents to a separate policy service; adapter workers cannot sign or broadcast.
- Use allowlisted egress, request/response size limits, timeouts and per-provider rate limits.
- Redact sensitive fields before logs, traces and error reporting.
- Keep test and production provider accounts, credentials and endpoints separate.
- Pin dependencies and container digests; record software bill of materials and licence notices.
- Provide a kill switch per adapter and per capability.

## Acceptance tests

An adapter is not production-ready until automated tests prove:

- invalid signature, stale timestamp and replay are rejected;
- duplicate event delivery is idempotent;
- schema drift and oversized payloads fail safely;
- timeout and retry cannot duplicate external side effects;
- secret values never appear in logs, errors or event payloads;
- revoked permissions block the next operation;
- provider acceptance is not mislabeled as external settlement;
- kill switch blocks new work and safely drains/cancels in-flight work;
- audit events cover allow, deny, retry, timeout and approval paths;
- the adapter works against a provider sandbox or deterministic contract test.

## Rollout sequence

1. Contract tests and fake adapter.
2. Read-only sandbox adapter.
3. Authenticated read-only production adapter with no financial write scopes.
4. Webhook intake with signature/replay validation.
5. Narrow reversible writes, each permission-gated.
6. Financial submission only through a separately reviewed owner-controlled execution service.

No adapter is enabled merely because its package has been installed.
