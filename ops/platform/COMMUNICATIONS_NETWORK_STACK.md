# UNIFIED7 communications and private-network stack

Status: selected candidates and staged design only. Nothing in this document is installed, exposed to the internet or connected to a production account.

## Design decision

Build private communications as an internal capability of UNIFIED7, not as a public telecom carrier and not as a resale service.

| Capability | Selected foundation | Licence / boundary | Initial use |
|---|---|---|---|
| Private chat and presence | Matrix Synapse | AGPL-3.0; review current release and all client licences | Private UNIFIED7 rooms, agent notifications and device-to-device messaging |
| Browser/mobile video meetings | Jitsi Meet | Apache-2.0 for the docker-jitsi-meet deployment repository; review all bundled components | Internal video rooms and support sessions |
| Mail, calendar and contacts protocols | Stalwart Community | AGPL-3.0 community edition; enterprise features separately licensed | Internal mailbox and service-notification pilot |
| Private device connectivity | WireGuard | GPL-2.0 kernel implementation; client/platform packaging varies | VPN access to private services; no public admin ports |

Sources:
- Matrix Synapse project and official deployment documentation: https://github.com/element-hq/synapse and https://matrix-org.github.io/synapse/latest/setup/installation.html
- Jitsi self-hosting guide: https://jitsi.github.io/handbook/docs/devops-guide/devops-guide-docker/
- Stalwart source and licence: https://github.com/stalwartlabs/stalwart
- WireGuard: https://www.wireguard.com/

## Why this combination

- Matrix gives UNIFIED7 a federated messaging protocol and a self-hostable homeserver. Start with federation disabled and invite-only rooms; consider federation only after a separate threat review.
- Jitsi is a focused video-conferencing layer with a documented Docker deployment and application embedding APIs. Keep meetings private and authenticated; do not publish anonymous rooms.
- Stalwart provides standard mail protocols plus calendar/contact capabilities. Start with internal-only mail routing and local test domains. External mail delivery is a later phase.
- WireGuard provides a private route to services without exposing database, orchestration or admin ports to the public internet.

## Mail delivery is not just installing a server

Do not promise reliable public email until all of the following are verified:
- A domain the owner controls and permission to create DNS records.
- Static/reachable public IP and provider permission for inbound/outbound SMTP.
- Correct PTR/reverse DNS, MX, SPF, DKIM and DMARC records.
- TLS certificates, spam/abuse handling, monitoring, queue retention and restore tests.
- Independent deliverability tests to multiple major mailbox providers.

Home internet providers may block port 25 or have changing IP/reverse DNS. In that case, keep the mailbox and storage self-hosted but use an explicitly selected SMTP relay for outbound delivery; this is an external dependency and may have fees or limits.

## Network zones

1. **Public edge:** only the chosen reverse proxy and explicitly required public endpoints.
2. **Private application:** UNIFIED7 API, Matrix, Jitsi control services and mail application services.
3. **Data plane:** PostgreSQL, Valkey/Redis, object storage and backups; no public listener.
4. **Worker plane:** integration/agent workers with per-service egress allowlists; no direct route to financial signing material.
5. **Management plane:** SSH/admin interfaces reachable only over WireGuard from owner-approved devices.

Use separate Docker networks and service identities. A shared Docker host is not a trust boundary by itself.

## Integration points

- UNIFIED7 authenticates users and maps them to internal principal IDs.
- Chat room membership is derived from explicit UNIFIED7 authorization, not from arbitrary email addresses or room names.
- Agent notifications are outbound-only initially. Agents cannot read private messages or send messages as the owner by default.
- Meeting creation is a reversible R2 action; inviting external participants or recording is a separately approved action.
- Mail access uses per-user delegated credentials. No mailbox-wide credential is placed in a worker or plugin manifest.
- Webhooks from these services follow `INTEGRATION_ADAPTER_CONTRACT.md`.

## Rollout gates

### Phase C0 — lab
- Install on a dedicated Linux host with Docker Compose.
- Private-only DNS names and local test accounts.
- Federation off; public SMTP off; anonymous video rooms off.
- Synthetic messages and test users only.
- Health checks, logs, backup and restore drill.

### Phase C1 — owner-only private use
- WireGuard access from explicitly enrolled devices.
- MFA for administration and user sign-in.
- Per-user data isolation, encryption at rest and retention settings.
- Verify mobile/browser compatibility and service restart recovery.

### Phase C2 — selected integrations
- UNIFIED7 notification adapter, calendar/contact adapter and meeting-room adapter.
- Read-only / outbound-only capabilities first.
- Webhook signatures, replay prevention and audit logs.

### Phase C3 — external mail and federation
- Requires domain/DNS/IP validation and abuse controls.
- Requires explicit owner approval of external exposure and any relay/provider cost.
- Reassess data residency, privacy, retention and licence obligations.

## Host sizing notes

Do not deploy the entire communications stack onto an unidentified Android phone or a low-memory free web instance. mailcow's documented minimum is 6 GiB RAM plus swap and 20 GiB disk before email storage; Stalwart is selected for evaluation as a lighter mail-core option, but actual capacity must be measured. Jitsi video quality and concurrency depend heavily on CPU, bandwidth and TURN/network topology.

## Non-goals and safety

- This is not a public telephone carrier, PSTN/SIP trunk or emergency calling service.
- No carrier-grade availability, emergency-call routing or number portability is claimed.
- No production mailbox, personal chat history, or provider credential is imported during the lab phase.
- No public federation, SMTP ingress, anonymous meetings or public admin ports are enabled by default.
- Communications are not a channel for financial authorization. Payment, signing and withdrawal approvals remain separate.
