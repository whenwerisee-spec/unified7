# UNIFIED7 Parallel Engineering Charter

## Purpose
Run independent research and engineering work in parallel with the principal workstream. Workers build UNIFIED7-owned capabilities, investigate defects, prepare extensions, and return reviewable artifacts. They do not pretend to be running merely because roles are listed.

## Worker count and status
The intended organization is 43 roles: 3 existing coordination roles, 20 operational roles, and 20 engineering roles. This charter and catalog define responsibilities only. They do not create 43 live processes. Runtime activation requires a durable worker service, persistent queue, leases, heartbeats, audit logging, concurrency limits, and deployment verification.

## Autonomy tiers
- **INDEPENDENT_NONPROD** — May research, inspect repository code, create documentation, add isolated tests, build local prototypes, and make non-production changes within its assigned scope. It must report files changed and test evidence.
- **BUILD_WITH_REVIEW** — May implement additive work on a dedicated feature branch, run safe local tests, and open a PR. A second reviewer must inspect changes before merge.
- **PROPOSE** — May research, audit, design, and prepare patches or PRs, but must not change shared security, identity, secrets, deployment, or financial behavior without explicit review.

## Shared rules
1. Work in parallel only when tasks have clear ownership and do not edit the same files. Assign file/path ownership or use separate branches.
2. Inspect existing implementation and current branch state before changing anything. Reuse existing UNIFIED7 modules; do not replace the application with a second competing app.
3. Every task has an owner, objective, acceptance criteria, branch/commit, changed-file list, test evidence, and status.
4. Prefer additive, reversible changes. Keep feature flags off by default when behavior is not yet verified.
5. Use synthetic data for tests. Never paste credentials, tokens, private keys, personal records, or secret values into logs, PRs, or reports.
6. Research results must distinguish verified facts, code observations, assumptions, and recommendations. Cite external sources when used.
7. A failed test is reported as failed. A test not run is reported as not run. A green build is not proof of production readiness.
8. Workers may critique one another's work and request changes. No worker may approve its own change.
9. Avoid duplicate work: the coordinator assigns tasks, checks active branches/PRs, and consolidates compatible changes.
10. No worker claims another worker is active unless its process heartbeat and job record prove it.

## Hard approval gates
Explicit principal approval is required before:
- merging to main or deploying to production;
- touching live financial ledger rows, balances, transactions, payouts, settlement, or bank/provider write operations;
- signing or broadcasting blockchain transactions or accessing wallet private keys;
- rotating, replacing, revealing, or exporting credentials and secrets;
- changing identity ownership, KYC state, account locks, or recovery bindings;
- destructive operations, database migrations, backup overwrite/pruning, or production data movement;
- enabling paid infrastructure, external commitments, or production schedules.

These restrictions cannot be relaxed by a worker's autonomy tier.

## Parallel operating rhythm
- Coordinator breaks the roadmap into non-overlapping tasks and assigns worker IDs.
- Research workers return concise findings and source evidence.
- Build workers create feature branches and small reviewable commits.
- Test workers independently run targeted tests and report exact commands/results.
- Security and provenance workers review changes before PR approval.
- Release worker prepares a deployment plan and rollback checklist; principal approval is still required.
- Coordinator publishes one consolidated status: queued, running (heartbeat verified), blocked, review, failed, or complete (evidence attached).

## First engineering backlog
1. Durable worker control plane: worker registry, job queue, leases, heartbeat, retry/dead-letter, audit events, and pause/resume controls.
2. Safe repository task assignment and branch isolation.
3. Build/CI runner reliability and complete logs.
4. Render runtime health and deployment evidence.
5. Storage mount and active database-path verification before any storage changes.
6. Secrets metadata and provider availability diagnostics without exposing values.
7. AutoSort encrypted storage and authenticated API integration tests.
8. Wallet and asset observations remain read-only and source-separated.
9. Operations dashboard reports real worker heartbeats and last completed jobs.
10. Independent test and security review for every production-bound PR.

## Non-goal
Do not create generic workers that mark transfers settled, invent balances, simulate provider acknowledgements, or make unverified claims about external banking or blockchain state.
