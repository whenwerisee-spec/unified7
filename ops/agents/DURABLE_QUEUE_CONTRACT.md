# UNIFIED7 durable worker queue — implementation contract

**Status: design specification only.** This document does not provision Redis/PostgreSQL, alter a database, or start a worker. The existing production ledger remains unchanged and authoritative.

## Decision

Use PostgreSQL as the durable source of truth for task state. Valkey may be introduced later as a wake-up/cache layer, but losing Valkey must not lose queued work. This avoids making a volatile cache the only record of pending jobs.

The existing `unified7.job_queue` table in `postgres-schema.sql` is a draft, not an applied schema. Review and version any changes as a migration; never run this design file against production.

## Job envelope

Persist only bounded, non-secret task metadata:

- `job_id`: UUID.
- `job_type`: registered task name from a server-side allow-list.
- `idempotency_key`: unique opaque key, scoped by the chosen principal/tenant policy.
- `payload`: versioned JSON containing opaque resource IDs and bounded parameters only.
- `job_status`: queued, leased, retry, succeeded, dead_letter or cancelled.
- `attempts`, `available_at`, `lease_until`, `lease_token`.
- `last_error_code`: stable non-sensitive code; never raw provider errors or secrets.
- `created_at`, `updated_at`, `completed_at`.

Do not place passwords, bearer tokens, API keys, OAuth refresh tokens, seed phrases, private keys, raw financial credentials, or full provider payloads in the job envelope. Store secret references only, resolved at execution time by a separately authorized worker.

## Claim protocol

A worker claims one ready job in a short transaction using row locking:

```sql
BEGIN;

WITH candidate AS (
  SELECT job_id
  FROM unified7.job_queue
  WHERE job_status IN ('queued', 'retry')
    AND available_at <= now()
    AND (lease_until IS NULL OR lease_until < now())
  ORDER BY available_at, created_at
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
UPDATE unified7.job_queue AS q
SET job_status = 'leased',
    attempts = attempts + 1,
    lease_until = now() + interval '60 seconds',
    updated_at = now()
FROM candidate
WHERE q.job_id = candidate.job_id
RETURNING q.*;

COMMIT;
```

Before adopting this query, add a cryptographically random lease token and return it to the worker once. Every heartbeat and completion must match both `job_id` and `lease_token`; stale workers must not complete jobs after a lease is reclaimed.

## Execution and completion

1. Validate the job type against a server-side registry. Never dynamically import a module or execute a command named by payload data.
2. Validate payload schema/version and resource ownership again at execution time.
3. Check idempotency in durable storage before any external side effect.
4. Resolve provider credentials by secret reference only at the last responsible moment.
5. Apply bounded network timeouts, per-provider concurrency limits and retry budgets.
6. Persist outcome metadata and append an audit event in the same database transaction where possible.
7. On success, set `succeeded` and `completed_at`.
8. On retryable failure, set `retry` and a bounded exponential `available_at`; cap attempts.
9. On exhausted or permanent failure, set `dead_letter` and require operator review.
10. On cancellation, use a durable state transition. A cancellation cannot undo a provider side effect already accepted.

## At-least-once delivery, not magical exactly-once

A worker may crash after a provider accepted a request but before the database records success. The system must assume at-least-once delivery. Use provider idempotency keys where supported, persist correlation IDs, and reconcile ambiguous outcomes before retrying. Never claim exactly-once external execution.

## Recovery rules

- Expired leases are reclaimable after a safety grace period.
- A reaper moves expired leased jobs back to retry or dead_letter based on attempt budget.
- Heartbeats extend leases only when the lease token still matches.
- Stale workers cannot write completion after losing their lease.
- Queue depth, oldest ready job, expired leases, retry rate and dead-letter count are monitored.
- A database outage pauses dispatch; workers do not silently fall back to in-memory-only queues.
- Restore drills verify that queued, leased, retry and dead-letter states recover coherently.

## Security and permissions

- API role: enqueue only approved job types; cannot update arbitrary job rows.
- Worker role: claim/heartbeat/complete jobs; cannot read ledger tables or secret values.
- Migration role: DDL only during an approved migration window.
- Operator role: inspect/retry/cancel dead-letter jobs with audited actions.
- No job type can sign, broadcast, transfer, withdraw, change beneficiaries, reveal secrets or deploy production without a separate capability and owner approval. Those capabilities are out of scope for the initial worker.
- Worker network egress is allow-listed per job type. Admin UIs and databases remain private.

## First safe worker types

Begin with read-only, low-risk jobs:
- `health.probe`
- `provider.status.refresh`
- `asset.observation.refresh` (read-only public-chain observation for already-authorized addresses)
- `report.generate` (from already-authorized read models)

Do not schedule trading, payment, settlement, withdrawal, wallet signing, key rotation or production deployment jobs.

## Acceptance tests

- Two workers racing for one job cannot both claim the same live lease.
- Expired lease can be reclaimed; previous lease token cannot heartbeat or complete.
- Duplicate enqueue with same idempotency key returns the existing job.
- Same idempotency key with a different payload digest is rejected.
- Worker crash after claim does not lose job; reaper recovers it.
- Max-attempt policy routes permanent/exhausted failures to dead_letter.
- Provider timeout and ambiguous response require reconciliation before unsafe retry.
- Secret-like fields and oversized payloads are rejected.
- Worker role cannot query ledger tables or read secret values.
- Database restore preserves job states and idempotency records.

## Rollout gates

1. Review schema against current application and database ownership model.
2. Implement versioned migration and least-privilege database roles in a disposable local database.
3. Implement claim/lease/reaper logic with concurrency and crash-injection tests.
4. Test restore from encrypted backup.
5. Run read-only synthetic jobs in staging.
6. Only then request owner approval for any live provider read integration.
