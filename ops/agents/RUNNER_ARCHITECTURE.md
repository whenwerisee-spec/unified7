# Persistent Agent Runner — Deployment Plan

## Goal
Provide a continuously available coordinator and four isolated work queues for UNIFIED7 development. A scheduled ChatGPT automation is a periodic trigger, not a 24/7 process. This document describes the infrastructure required before calling the system always-on.

## Queue implementation contract
See [`DURABLE_QUEUE_CONTRACT.md`](./DURABLE_QUEUE_CONTRACT.md) for the durable PostgreSQL job-state contract, claim/lease protocol, retry and dead-letter handling, security roles, and crash-recovery acceptance tests. It is a design specification only; no worker or database has been provisioned.

## Proposed topology
- **Coordinator API/worker:** long-running service that accepts work items, enforces ownership and policy, dispatches tasks and records run state.
- **Queue:** durable Redis-compatible queue (for example Render Key Value/Valkey) for retries, leases, dead-letter handling and task coordination.
- **Four isolated workspaces:** wallet, core/security, integrations/infrastructure, and app/QA. Each task uses a dedicated branch/worktree and cannot write directly to `main`.
- **Lead integrator:** validates dependencies, reviews PR metadata and test evidence, updates `STATUS.md`, and requests owner approval for merge/deploy.
- **Audit trail:** append-only run records with task ID, agent/workstream, branch, commit, tool actions, test results, timestamps and blockers.
- **Health monitoring:** worker heartbeat, queue depth, stuck leases, crash/restart counts, storage health and alerting.

## Deployment prerequisites
1. Confirm a paid always-on compute plan and budget. Render Free may sleep and is not an always-on guarantee.
2. Provision durable queue/state storage. Do not store authoritative ledger or wallet data in worker-local ephemeral files.
3. Create a dedicated least-privilege GitHub bot identity/token that can read the repository, create branches and PRs, and cannot bypass branch protections.
4. Keep production secrets out of agent workspaces. Use secret references only; never print secret values into logs or PRs.
5. Run generated/untrusted code in disposable sandboxes with network egress restrictions and resource/time limits.
6. Configure a manual approval gate for merge and production deployment. Keep signing, broadcasting, payments, transfers and other money-moving capabilities unavailable.
7. Add restart-safe idempotency, task leases, exponential backoff, bounded retries, cancellation and dead-letter review.
8. Add retention, encrypted backups and a tested restore procedure for the runner's own task metadata.

## Phased rollout
- **Phase 0 — Current:** workstream charters, status board, daily scheduled review. Not 24/7.
- **Phase 1 — CI coordination:** GitHub Actions validates PRs, posts check results and notifies the coordinator. CI is event-driven, not a continuously running coding agent.
- **Phase 2 — Persistent coordinator:** deploy a paid worker plus durable queue and status database; begin in read-only/PR-only mode.
- **Phase 3 — Four isolated coding workers:** add independent workspaces and bounded tool permissions; require PRs and test evidence.
- **Phase 4 — Reliability:** load/restart tests, queue recovery, monitoring, alerts and restore drills.

## Acceptance criteria for "24/7"
Do not claim always-on until all are demonstrated:
- Worker process remains available through a defined observation period and recovers after restart.
- Queue items survive worker restarts and are not lost or run twice unsafely.
- All four workstreams can execute independently without shared-worktree collisions.
- PRs are created with passing required CI checks and traceable run logs.
- Secrets are not exposed; production data and money-moving controls remain inaccessible.
- Alerting detects stale workers, failed jobs and storage/backup problems.

## Owner approvals required
The owner must approve paid hosting/budget and any external service billing. Production merge/deploy remains approval-gated. No credentials or payment permissions are to be created by guessing or copied into repository files.
