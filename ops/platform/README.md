# UNIFIED7 local integration lab

## What it runs

- Activepieces Community Edition app plus a separate worker for approved connectors and workflows.
- Dedicated PostgreSQL database for Activepieces only.
- Dedicated Redis queue.

This stack is isolated from UNIFIED7 production and does not mount the app's ledger, vault, wallet files or secrets. It is a development integration lab, not a production deployment.

## Requirements

- Linux host or Windows with WSL2; Docker Engine and Docker Compose v2.17 or newer (for health-gated `up --wait`); OpenSSL; `git` checkout of this repository.
- Activepieces documents a minimum of 2 vCPU and 4 GB RAM for self-hosting. More headroom is needed for concurrent flows. See https://www.activepieces.com/docs/install/options/docker-compose.
- Stable internet connection for third-party connectors and webhook callbacks.
- Upstream design references: [separate worker authentication](https://www.activepieces.com/docs/install/configure-operate/separate-workers), [worker isolation and network controls](https://www.activepieces.com/docs/install/architecture/workers), and [network security mode](https://www.activepieces.com/docs/about/changelog).

## Install

From the repository root:

```sh
sh ops/platform/install.sh
```

The script checks Docker daemon access, creates a local `ops/platform/.env` with fresh secrets if it does not exist, pulls the pinned image, generates a worker JWT using the existing AP_JWT_SECRET only when no worker token is already configured, validates the Compose configuration, starts the stack and waits up to four minutes for health checks. Existing `.env` credentials and worker tokens are preserved. Secret values are never printed. The UI is bound to localhost at http://127.0.0.1:8080; no public webhook URL is configured.

After installation, run `./validate.sh` from `ops/platform` for a no-pull/no-start check of required environment keys, `.env` permissions and Compose syntax; it suppresses Compose output so secret values are not printed. Run `sh doctor.sh` for read-only container state/health checks and the local HTTP health probe; it does not start, stop, pull or modify containers.

The installer is safe to re-run: it preserves the existing `.env` and named volumes. It does not run `down -v`, reset databases or touch production data. Review the Compose file and image tags before running it.

After startup, run the local configuration validator and inspect service health:

```sh
cd ops/platform
bash validate.sh
sh doctor.sh
docker compose --env-file .env -f compose.yaml ps
curl --fail http://127.0.0.1:8080/api/v1/health
```

Create the first administrator account in the UI. Confirm the app health endpoint responds, verify the worker appears as connected, and run a harmless test flow.

## Security and recovery

- Never commit `.env`; it contains the database password, connection-encryption key, JWT secret and worker token.
- Back up `.env` and the PostgreSQL volume together. Without the encryption key, stored connector credentials cannot be decrypted.
- Restrict access to the host; do not expose port 8080 directly to the public internet.
- Webhooks need a properly configured public HTTPS URL and secure reverse proxy. Do not use an ad-hoc tunnel for production.
- This stack explicitly selects SANDBOX_CODE_ONLY execution. The worker receives only its scoped worker token and internal app URL; it has no environment file, database credentials, Redis credentials or network path to the data services. Flow execution uses SANDBOX_CODE_ONLY and AP_NETWORK_MODE=STRICT to block private, loopback, link-local and metadata egress from user code. The app and data services use a separate private network. Keep the lab isolated and only enable approved connectors. Do not let untrusted users create flows.
- Do not connect production financial credentials or permit financial actions until a separate approval gateway, audit trail and scoped service identities are implemented.
- Do not mount the existing UNIFIED7 ledger or production secrets into this stack. The one-shot token-generation container reads the local `.env` only to sign the worker token and exits; the worker itself never receives the app's JWT or database credentials.

## Stop / inspect

```sh
cd ops/platform
docker compose --env-file .env -f compose.yaml logs --tail=200
docker compose --env-file .env -f compose.yaml down
```

Do not use `down -v`; that deletes the lab's database and queue volumes.

## Integration security boundary

See [INTEGRATION_ADAPTER_CONTRACT.md](./INTEGRATION_ADAPTER_CONTRACT.md) for the required adapter manifest, permission classes, egress policy, audit fields and acceptance tests. See [INTEGRATION_GATEWAY_STATUS.md](./INTEGRATION_GATEWAY_STATUS.md) for the current code review: the browser-session gateway and Wise read-only route exist, but the Activepieces service-envelope policy is not yet wired into an inbound service route.

The contract is design guidance; no Activepieces service adapter API has been implemented or enabled yet.

## Next integration milestones

1. Implement a UNIFIED7 adapter API with per-connector allowlists and scoped credentials.
2. Add owner approval for every action that can move money, sign transactions, change access or alter production.
3. Add a durable workflow engine only when concrete UNIFIED7 workflows require it; Temporal is a candidate, not yet installed.
4. Add backup automation and perform a restore test before relying on this lab.
5. Select email, private networking, monitoring and voice/video components after host, domain and connectivity requirements are verified.

## Status

Files and Compose configuration are committed. Containers have not been started or health-tested on the owner's hardware yet.

## Platform stack decisions

See the following staged design records:
- [Open-source stack and licence boundaries](OPEN_SOURCE_STACK.md)
- [Integration adapter contract](INTEGRATION_ADAPTER_CONTRACT.md)
- [Adapter manifest schema](schemas/integration-adapter-manifest.v1.schema.json)
- [Private communications and network stack](COMMUNICATIONS_NETWORK_STACK.md)

The adapter contract and communications stack are design documents. They do not mean an adapter, mail server, messaging server, video service or VPN is installed or connected.
