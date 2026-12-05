# UNIFIED7 Specialist Workstreams

These four specialist roles extend (and do not replace) the four core workstreams and Lead Integrator.

| Specialist | Charter | Primary coordination |
|---|---|---|
| Data Governance & Records | [AGENT_DATA_GOVERNANCE.md](./AGENT_DATA_GOVERNANCE.md) | Core + Wallet |
| Reliability, Observability & Recovery | [AGENT_RELIABILITY.md](./AGENT_RELIABILITY.md) | Integrations + Core |
| Treasury, Settlement & Reconciliation | [AGENT_TREASURY_RECONCILIATION.md](./AGENT_TREASURY_RECONCILIATION.md) | Core + Integrations |
| Developer Experience & Build Systems | [AGENT_DEVELOPER_EXPERIENCE.md](./AGENT_DEVELOPER_EXPERIENCE.md) | App/QA + Integrations |

## Execution model
- These are role charters and ownership boundaries, not proof of four new autonomous processes.
- Each role works in a dedicated branch/PR, records evidence in the shared status board and requests lead review.
- Until a persistent coordinator and durable queue are provisioned and tested, work is triggered manually or by the existing scheduled automations.
- No additional scheduled automations are created here: the account currently has three scheduled tasks and the available task capacity is already used.
- Keep production access read-only; no merging/deploying, spending, migrations, signing, broadcasting or money movement without explicit owner approval.
- Specialists should use synthetic fixtures for tests and preserve all real user records, wallets, keys, secrets and identity/KYC locks.
