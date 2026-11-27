# UNIFIED7 open-source foundations

This catalogue records candidate open-source components and the adoption boundaries. It does not replace the existing UNIFIED7 application, ledger, authentication, secrets vault, Render service or production database. Do not install every candidate at once.

## First foundation: isolated Activepieces Community Edition lab

The consolidated, more restrictive lab is in `ops/platform/`:

- Compose: `ops/platform/compose.yaml`
- Installer: `ops/platform/install.sh`
- Pinned images: Activepieces `0.94.0`, PostgreSQL `16-alpine`, Redis `7-alpine`.
- The UI binds to loopback only. The worker is separate, uses a scoped worker token, runs code-only sandbox mode and has no database/Redis credentials or route to those services.
- Host baseline: Linux or Windows WSL2, Docker Engine/Desktop with Compose v2, OpenSSL, at least 2 vCPU and 4 GB RAM; more headroom is preferable.
- The installer refuses to overwrite an existing local `.env`, generates local-only secrets, waits for health checks and does not mount the UNIFIED7 ledger, wallet, vault or production secrets.
- This is a workflow automation engine, **not** an autonomous ChatGPT coding agent and not a model runtime. It does not provide free AI inference by itself.
- It is not a 24/7 service unless the chosen host remains powered, connected and maintained. A local phone helper is for manual checks only.

Use synthetic test data only. Do not connect financial APIs, grant ledger write access, or expose the UI publicly until authentication, TLS, VPN/reverse proxy and firewall policy are reviewed.

## Other candidates assessed — not installed

| Project | Potential role | Adoption decision |
|---|---|---|
| [Temporal](https://github.com/temporalio/temporal) | Durable workflows, retries, timers and long-running jobs | Candidate for later. Heavier operational footprint; do not run beside Activepieces until one system is explicitly assigned ownership of each job. |
| [LiteLLM](https://github.com/BerriAI/litellm) | Gateway to multiple model providers | Candidate only. It is a routing/proxy layer, not free inference; provider credentials and usage costs remain separate. |
| [Keycloak](https://github.com/keycloak/keycloak) | Identity federation and SSO | Candidate only after mapping existing UNIFIED7 authentication. Do not replace auth or migrate users in this phase. |
| [OpenBao](https://github.com/openbao/openbao) | Self-hosted secrets management | Candidate after vault compatibility and recovery design. Never import, rotate or experiment with existing production secrets. |
| [Mailcow](https://github.com/mailcow/mailcow-dockerized) | Self-hosted email/groupware | Requires domain control, static public IP, reverse DNS, MX/SPF/DKIM/DMARC and firewall work; plan at least 6 GiB RAM plus swap and 20 GiB disk before mail data. |
| [Matrix Synapse](https://github.com/element-hq/synapse) / [Element](https://github.com/element-hq/element-web) | Private messaging and federation | Candidate for internal communications; review federation, moderation, storage and the multi-service footprint before enabling. |
| [NetBird](https://github.com/netbirdio/netbird) | WireGuard-based private network control plane | Candidate for secure remote access; verify edition boundaries and self-hosted control-plane requirements. |
| [Asterisk](https://github.com/asterisk/asterisk) / [MikoPBX](https://mikopbx.com/) | PBX, extensions, voicemail and SIP integration | Candidate only if voice/PSTN is required; telephone-number connectivity still depends on a carrier/SIP provider contract. |

Open-source software may have no licence fee, but compute, storage, bandwidth, domains, provider accounts, model inference, backups and maintenance are not unlimited or automatically free.

## Integration contract

Every component must connect through an explicit UNIFIED7 adapter with:

- least-privilege service identity and scoped credentials;
- health/readiness checks and pinned, reviewed versions;
- audit records for requests and workflow outcomes;
- idempotency keys and bounded retries for financial events;
- no direct write access to the authoritative ledger;
- human approval for merge, deployment, credential changes, signing, transfers or money movement.

## Before production adoption

1. Review upstream release notes, security advisories, SBOM and complete licence text.
2. Run the lab on the actual host and capture health output.
3. Verify restart and restore from backups.
4. Set up private access, TLS and firewall policy.
5. Implement a narrow UNIFIED7 adapter and contract tests.
6. Test with synthetic data, then obtain explicit approval before any production connection.

## Official references

- [Activepieces Docker Compose installation](https://www.activepieces.com/docs/install/options/docker-compose)
- [Activepieces licence](https://www.activepieces.com/docs/about/license)
- [Temporal self-hosted guide](https://docs.temporal.io/self-hosted-guide)
- [LiteLLM documentation](https://docs.litellm.ai/docs/)
- [Keycloak project](https://github.com/keycloak/keycloak)
- [OpenBao project](https://github.com/openbao/openbao)
