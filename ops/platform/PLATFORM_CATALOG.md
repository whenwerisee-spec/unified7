# UNIFIED7 Self-Hosted Platform Catalog

This catalog defines the selected upstream projects for a self-hosted UNIFIED7 platform. It is an integration plan, not evidence that any service has been downloaded, installed, or started.

## Operating model

- UNIFIED7 remains the control plane and application owner.
- Upstream projects remain independently versioned dependencies; do not copy unreviewed source trees into the production application.
- Deploy each service from its official repository or published image, pinned to a reviewed release or digest.
- Start in an isolated lab. Do not mount the production ledger, wallet signing material, identity/KYC records, or production secrets into the lab.
- No paid infrastructure, external account creation, DNS changes, public exposure, production migration, or financial action without explicit approval.

## Selected projects

| Capability | Project | Upstream | License / boundary | Initial role |
|---|---|---|---|---|
| Self-hosted application platform | Coolify | https://github.com/coollabsio/coolify | Apache-2.0 | Deploy and operate apps, databases and services on owner-controlled Linux servers |
| Workflow automation / connectors | Activepieces | https://github.com/activepieces/activepieces | MIT community core; separately licensed enterprise features | Approved plugin and API workflows |
| Durable workflow orchestration | Temporal | https://github.com/temporalio/temporal | MIT | Long-running, retryable jobs and workflow state |
| Primary relational database | PostgreSQL | https://github.com/postgres/postgres | PostgreSQL License | New platform metadata and service data; not a replacement for the existing ledger until separately approved |
| Cache / queue backend | Valkey | https://github.com/valkey-io/valkey | BSD-3-Clause | Cache and ephemeral queue workloads |
| Identity and access | Keycloak | https://github.com/keycloak/keycloak | Apache-2.0 | Platform identity and role-based access |
| Secrets management | OpenBao | https://github.com/openbao/openbao | MPL-2.0 | Future secret broker after security review; never import or rotate existing production secrets automatically |
| Private networking | WireGuard | https://www.wireguard.com/ | GPL-2.0 kernel implementation; userspace/tool licensing varies | Private device/server connectivity |
| Metrics | Prometheus | https://github.com/prometheus/prometheus | Apache-2.0 | Metrics collection |
| Dashboards | Grafana | https://github.com/grafana/grafana | AGPL-3.0 | Observability UI; review AGPL obligations before distribution or modification |

## Explicitly deferred

- Mail server: defer until domain ownership, inbound/outbound delivery, spam controls, IP reputation, backups and abuse handling are specified.
- Voice/video: evaluate a self-hosted communications stack only after host bandwidth, TURN/STUN reachability and user/device requirements are known.
- Local AI inference: defer until CPU/GPU/RAM capacity is measured. A self-hosted gateway does not make hosted model inference free.
- Kubernetes: not selected for the first deployment. Start with Docker Compose and Coolify; add orchestration only when multiple hosts and workload scale justify it.
- n8n: not selected as the default because its Sustainable Use License is not OSI-approved open source.

## Version and supply-chain policy

1. Record the upstream repository, release tag, commit SHA or immutable image digest.
2. Review the exact license for the selected version and any bundled plugins.
3. Generate an SBOM and scan images before production use.
4. Do not run unpinned `latest` images in production.
5. Store configuration separately from secrets; use placeholders in Git.
6. Require health checks, backup/restore tests, resource limits and rollback instructions.
7. Review upstream security advisories before upgrades.

## Safety boundaries

- Existing UNIFIED7 production ledger and wallet state remain authoritative and untouched.
- No database reset, schema migration, key rotation, credential replacement, KYC/profile reset, or wallet re-import is part of this platform bootstrap.
- Financial signing and transaction broadcasting stay outside general-purpose build/deploy workers.
- Production deployment requires a reviewed PR, successful checks, backup verification and explicit owner approval.
- “Installed”, “healthy”, “backed up”, and “deployed” may only be reported after the corresponding checks actually pass.
