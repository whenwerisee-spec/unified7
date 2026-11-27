# UNIFIED7 reusable platform foundations

This is a selection and integration plan, not a claim that services are installed or running.

## Candidate building blocks

| Capability | Project | Licence boundary | Role |
|---|---|---|---|
| Workflow integrations | Activepieces | MIT community core; enterprise folders/features separately commercial | Connector catalog, triggers and approved automation |
| Durable orchestration | Temporal | MIT | Long-running jobs, retries and workflow state |
| Relational database | PostgreSQL | PostgreSQL License | New platform metadata; not an automatic ledger replacement |
| Queue/cache | Valkey | BSD-3-Clause | Queue/cache, never authoritative financial storage |
| Identity | Keycloak | Apache-2.0 | Optional identity broker after security review |
| Secrets | OpenBao | MPL-2.0 | Optional secrets service after recovery design |
| Private network | WireGuard | GPL-2.0 kernel implementation; platform-specific tools vary | Encrypted private connectivity |
| Monitoring | Prometheus / Grafana | Apache-2.0 / AGPL-3.0 | Metrics and dashboards; check edition boundaries |

## First integration slice

Start with Activepieces Community Edition plus isolated PostgreSQL and Redis-compatible storage. The official Compose reference uses app, workers, PostgreSQL and Redis. Temporal is a separate next-stage candidate; do not run both systems for the same job until responsibilities are separated.

## Not included yet

- Mail server: requires domain ownership, static IP/reverse DNS assessment, SPF/DKIM/DMARC and abuse handling.
- VoIP: decide internal app-to-app calling versus public telephone connectivity first.
- Browser automation: use disposable sandboxes with restricted egress and per-task credentials.
- AI model gateway: self-hosting the gateway does not make model inference free; provider terms, privacy, rate limits and costs still apply.

## Safety gates

1. Development-only deployment; no production database mounts.
2. Generate unique secrets locally; never commit .env or secret values.
3. Bind admin ports to localhost/private network, not the public internet.
4. Pin versions and record image digests before production rollout.
5. Verify licences for the exact release and enabled features.
6. Add health checks, encrypted backups and a successful restore drill.
7. Require owner approval before production integration, merge or deployment.

## Current status

- [x] Candidate projects identified.
- [x] Isolated Compose skeleton drafted.
- [ ] Host device and Docker availability confirmed.
- [ ] Compose stack pulled and started on owner's host.
- [ ] Health checks and smoke tests passed on that host.
- [ ] Integration adapter and authentication boundary implemented.
- [ ] Security review, backup/restore test and owner approval completed.

## Important

These projects are reusable foundations, not a complete UNIFIED7 system by themselves. Preserve the current ledger, wallets, vault secrets and identity records. Do not mount production data into this lab.