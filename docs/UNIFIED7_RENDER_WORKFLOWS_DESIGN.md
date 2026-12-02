# UNIFIED7 Render Workflows Design

Status: design-only. This document does not create a Render service, connect credentials, run a workflow, or change production data.

## Purpose

Use Render Workflows for bounded, retryable background computation while PostgreSQL remains the authoritative record for financial state. Workflows are execution infrastructure, not a ledger, wallet, custody provider, bank rail, exchange, or settlement authority.

## Workload allocation

| Workload | Execution model | Financial side effects |
|---|---|---|
| Provider and chain evidence polling | Workflow task | Read-only; append evidence only |
| Ledger-to-provider reconciliation | Workflow task/flow | Read-only comparison; create discrepancy case, never auto-credit |
| Backup manifest and checksum verification | Workflow task | Read-only; write recovery-check metadata |
| Restore rehearsal verification | Isolated workflow run | Isolated test database only |
| Historical data import | Bounded workflow | Staging tables first; operator-reviewed cutover |
| Scheduled reconciliation | Render Cron Job triggers workflow | No money movement |
| Payment, trade, withdrawal, FX or crypto swap | Not a workflow retry target | Must use separately authorized, provider-specific command path |

## Retry and idempotency contract

1. Every run receives a stable operation ID and a deterministic idempotency key.
2. Before work, claim the operation in PostgreSQL using a unique constraint and transaction.
3. Reuse the same idempotency key on retries; reject the same key with a different request hash.
4. Persist checkpoints and external evidence references in PostgreSQL. Never rely on workflow arguments or return values as the durable record.
5. Read-only tasks may retry with bounded exponential backoff and jitter.
6. If a provider response is ambiguous, record UNKNOWN / RECONCILIATION_REQUIRED and query provider status. Never issue a second financial command merely because a prior run timed out.
7. A workflow completion means only that the task code completed. It is not evidence that a transfer, conversion, trade, deposit, or withdrawal settled.

## Data handling and security

- Do not pass API keys, private keys, seed phrases, bank credentials, full account numbers, or unredacted personal data in workflow arguments or return values.
- Resolve credentials at runtime from the existing approved secret source. Do not copy, rotate, print, or replace existing keys as part of workflow setup.
- Store only opaque record IDs and non-sensitive parameters in run arguments.
- Keep raw provider payloads encrypted in the database/object store; store a SHA-256 digest and provider event/reference identifiers in the evidence table.
- Enforce user/tenant authorization in the API before starting a run. A workflow argument containing a user ID is not proof of identity.
- Use least-privilege database roles, TLS, private networking, bounded concurrency, timeouts, and explicit retention policies.
- Do not place signing keys or money-movement capabilities in general-purpose reconciliation tasks.

## Initial TypeScript SDK skeleton (not yet added to runtime)

The first implementation should be a separate workflow service in the same region as the database. Pin the reviewed `@renderinc/sdk` version in its own lockfile and validate the SDK against the currently supported Render release before deployment.

```ts
import { task, type TaskContext } from '@renderinc/sdk/workflows';

type ReconcileArgs = {
  operationId: string;
  requestedBySessionRef: string;
  scope: 'provider-evidence' | 'chain-evidence';
};

export const reconcileEvidence = task(
  { name: 'reconcileEvidence', maxDurationSeconds: 300 },
  async function reconcileEvidence(ctx: TaskContext, args: ReconcileArgs) {
    // Resolve operationId in PostgreSQL; never trust requestedBySessionRef as identity.
    // Claim with a unique idempotency key and persist the request hash.
    // Perform read-only provider/RPC queries.
    // Persist timestamped, source-attributed evidence and discrepancies.
    // Return only opaque IDs and a summary; never return secrets or raw PII.
    return { operationId: args.operationId, outcome: 'PENDING_IMPLEMENTATION' as const };
  }
);
```

This skeleton is intentionally non-operational. Do not register or deploy it until the database adapter, authorization model, evidence schema, retry semantics, and tests are implemented.

## Scheduling

Render Workflows do not provide native scheduling in the documented feature set. Use a Render Cron Job only as a trigger for a workflow run. Cron execution must itself be idempotent so overlapping or retried schedules cannot duplicate work.

## Required acceptance gates

- Confirm Render billing and service plan; estimate compute and run-retention costs.
- Provision PostgreSQL with backup/PITR appropriate to the selected plan and complete an isolated restore rehearsal.
- Implement and test a database-backed operation/idempotency repository.
- Add tenant isolation/RLS or an equivalently enforced authorization layer, least-privilege roles, and audited access.
- Add provider-specific evidence adapters with source, timestamp, request/response identifiers, chain ID/block metadata, and signature verification where applicable.
- Test duplicate runs, concurrent claims, worker termination, retry exhaustion, ambiguous provider responses, database outage, and replay.
- Keep workflow deployment separate from the production web-service deploy.
- No production cutover until all migration and recovery gates in the financial database architecture are satisfied.

## Explicit non-goals

This design does not certify provider connectivity, custody, ownership of assets, balances, regulatory authorization, or settlement. It does not enable any money movement. Those require independent provider/bank/chain evidence and transaction-specific authorization.
