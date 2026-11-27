# UNIFIED7 Platform Bootstrap Plan

## Phase 0 — Host qualification (required)

Coolify is Linux-hosted software. Its current self-hosting guide lists a minimum of 2 CPU cores, 2 GB RAM and 10 GB disk, and recommends a fresh supported Linux server. These are minimum control-plane requirements, not a complete UNIFIED7 capacity plan.

Before installation, record:

- Host OS and version (supported Linux distribution)
- CPU architecture and available cores
- RAM and free disk space
- Persistent data disk and backup destination
- LAN address, public address (if any), firewall and router access
- Whether inbound ports 80/443 and the chosen administration port can be safely exposed
- Power, network uptime and recovery access

Do not treat an Android phone or Termux session as the production host for Docker/Coolify. It can be an administration client or development helper.

## Phase 1 — Isolated lab

1. Prepare a dedicated Linux host or VM, separate from the production UNIFIED7 service.
2. Install Docker Engine and Compose using the host distribution's official instructions.
3. Install Coolify from its official installation documentation after reviewing the installer.
4. Create the first administrator immediately; restrict the dashboard to a trusted private network or VPN.
5. Configure firewall rules and HTTPS before exposing any application publicly.
6. Deploy the existing Activepieces lab from `ops/platform/compose.yaml` and `.env.example`.
7. Validate the compose configuration, container health, persistence across restart, and restore from a test backup.
8. Record exact versions, image digests, ports, volumes, and health results.

Official installation guide: https://coolify.io/docs/installation

## Phase 2 — Platform services

Deploy one service at a time, with isolated networks and persistent volumes:

1. PostgreSQL for platform metadata only.
2. Valkey for cache/queue workloads.
3. Activepieces for approved integrations.
4. Temporal for durable workflows.
5. Keycloak for platform identity, after role mapping is reviewed.
6. OpenBao for new platform secrets, after security review.
7. Prometheus and Grafana for monitoring.
8. WireGuard for private server/device connectivity.

Do not expose database, cache, workflow-worker, or secret-management ports publicly.

## Phase 3 — UNIFIED7 integration

- Build a narrow authenticated adapter between UNIFIED7 and the platform.
- Use scoped service identities and least-privilege tokens.
- Keep financial ledger APIs read-only initially.
- Keep wallet signing keys inaccessible to the platform and its workers.
- Require human approval for production deployments, credential changes, money movement, and irreversible actions.
- Add idempotency keys, audit events, retry limits, dead-letter handling and explicit external-provider acknowledgements.

## Phase 4 — Production gate

Production use is blocked until all are true:

- Host capacity and storage are measured.
- Compose and service versions are pinned.
- Security and license reviews are complete.
- Health checks pass after a clean restart.
- Backup and restore are demonstrated.
- Admin access is private and protected.
- Monitoring and alert delivery are tested.
- Rollback has been exercised.
- The owner explicitly approves production connection.

## Current execution status

Planning and repository configuration only. No host has been selected or accessed by this workflow. No Coolify installer or application images have been downloaded to the user's hardware. No containers have been started. No production data has been migrated or modified.
