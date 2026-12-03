# UNIFIED7 Command & Control Tower — Progress Tracking

## Purpose

Give the principal one operational picture of projects, work items, workers, blockers, approvals, evidence, and verified milestones. This is an application control plane, not a claim that workers are currently running.

## Progress rules

- Project completion is calculated from weighted work items marked `COMPLETED`; cancelled work is excluded from the denominator.
- A task being planned, started, reviewed, or awaiting approval does not count as completed.
- Blocked tasks require a reason and remain visible in the blocker register.
- Every task has an accountable owner (worker or human identity).
- Evidence is recorded with a reference, type, timestamp, and verification flag. An unverified commit, test, build, deployment, or runtime claim must never be displayed as verified.
- A milestone counts as complete only when it has a completion timestamp and every required evidence type is present and verified.
- A project with no active weighted work has 0% completion, not an invented 100%.
- The percentage is a delivery-progress measure, not a financial, deployment, or production-readiness score.

## Control tower panels

1. **Portfolio:** project status, evidence-backed progress percentage, milestone completion, last update.
2. **Work queue:** ready, in-progress, review, approval-required, completed, and cancelled work.
3. **Worker operations:** registered role, assigned work, heartbeat age, lease, attempts, and last outcome. A role definition is not a live worker.
4. **Blocker board:** blocker owner, reason, age, dependency, and resolution evidence.
5. **Approval desk:** requested scope, risk class, requester, approver, decision, timestamp, and immutable approval reference. No placeholder or generated UUID may represent approval.
6. **Evidence ledger:** commit, PR, test run, build, deployment, runtime check, artifact, and approval references with verified/unverified state.
7. **Timeline:** append-only project events with actor, correlation ID, timestamp, and outcome.

## Data and safety boundaries

- Progress records are operational metadata; they must not contain wallet keys, credentials, private identity documents, or financial payloads.
- Existing financial ledger, balances, transaction history, wallet state, identity/KYC state, and secret material are outside this feature and remain untouched.
- Event history is append-only. Corrections are new events, not silent rewrites.
- The progress model is pure and storage-agnostic. Durable event-store wiring and API/UI integration are separate implementation steps; do not claim this contract alone provides live persistence or a running dashboard.
- Production status is shown only from deployment/runtime evidence, not from a PR merge, code commit, or worker role catalog.

## Initial implementation status

The progress calculation and validation contract is implemented in `src/lib/unified7-progress-tracker.ts`. It has not yet been connected to the SQLite queue, a durable event store, API routes, or an operator UI. Tests and build verification remain required before merge or deployment.
