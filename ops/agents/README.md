# UNIFIED7 Four-Agent Delivery Model + AutoSort Adjunct

This directory defines four bounded engineering agent workstreams, a cross-cutting AutoSort/File Organizer workstream, and their shared coordination contract. These are operating charters, not proof that autonomous agents or 24/7 compute have been provisioned.

## Workstreams
1. Wallet & Digital Assets — `AGENT_WALLET.md`
2. Core Banking & Security — `AGENT_CORE.md`
3. Integrations & Infrastructure — `AGENT_INTEGRATIONS.md`
4. Application & Quality — `AGENT_APP_QA.md`
5. AutoSort / File Organizer — `AGENT_AUTOSORT.md` (cross-cutting adjunct; not a fifth autonomous agent)

## Lead integrator
The lead integrator owns cross-workstream priorities, API/schema contracts, conflict resolution, release readiness, and the consolidated status report. It must not bypass the required review or financial safety boundaries.

## Collaboration protocol
- Each workstream uses a separate branch prefixed `agent/<workstream>/` and submits a pull request to `main`.
- PRs identify affected modules, dependencies, tests run, evidence, rollback plan, and unresolved risks.
- Shared contracts (database schema, auth/session, asset API, provider interfaces, secrets, deployment configuration, organizer storage/metadata) require explicit coordination before changes.
- AutoSort metadata/files must remain separate from the financial ledger and wallet-key vault; source archive code is reviewed for capability, not overlaid as a standalone app.
- No agent merges its own work or deploys production changes without explicit owner authorization.
- The lead integrator reviews CI, cross-module compatibility, migration safety, and production evidence before proposing release.
- Each run updates `ops/agents/STATUS.md` with UTC timestamp, workstream, branch/PR, evidence, blockers, and next action. Never claim work occurred without a commit, test result, or directly observed evidence.

## Non-negotiable safety
Preserve existing ledger/database data, wallet addresses, balances, private keys, credentials, secrets, KYC/profile locks, and audit history. No destructive resets, database recreation, unapproved migrations, fake wallet/balance seeding, secret exposure/rotation/replacement, signing, broadcasting, or money movement. All wallet inventory and balance work is read-only unless separately authorized.

## Execution reality
Scheduled runs can resume tasks periodically; they are not a continuously running 24/7 multi-agent runtime. A persistent agent host, durable workspace, explicit credentials, budget, and operational monitoring are required before claiming always-on execution.
