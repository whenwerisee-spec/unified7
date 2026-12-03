# UNIFIED7-Owned Cloud Foundation

## Objective

Build UNIFIED7's own application-level cloud platform: a principal-controlled control plane, encrypted object storage, durable metadata, event history, worker compute, service APIs, and recovery tooling. UNIFIED7 owns the contracts, data model, access policy, APIs, and operational records. Hosting providers are replaceable infrastructure underneath these services; this is not a claim that UNIFIED7 currently owns physical data centers or an independent global cloud network.

## Service map

1. **Cloud control plane** — service registry, tenants/owners, namespaces, policies, quotas, lifecycle state, and audit events.
2. **Object storage** — immutable object versions, authenticated encryption, content hashes, metadata manifests, retention and restore workflows.
3. **Metadata/catalog service** — object discovery, tags, ownership, provenance, retention class, and references. Secrets and private key material are never catalog values.
4. **Worker compute plane** — isolated workers, durable jobs, lease fencing, heartbeats, approvals, retries, and dead-letter queues.
5. **Event and audit plane** — append-only operational events with actor, action, target, timestamp, outcome, and correlation ID.
6. **API and identity plane** — versioned internal APIs, service identities, least privilege, owner scoping, and authenticated access.
7. **Backup and recovery plane** — independent encrypted backups, integrity verification, restore rehearsals, and recovery evidence.

## Data classes and boundaries

- **Operational records:** worker jobs, heartbeats, approvals, deployment evidence, service health, and audit events.
- **Application artifacts:** source snapshots, build outputs, reports, documents, and user-authorized uploads.
- **Financial records:** existing ledger, transactions, balances, payout/settlement records. These remain in their existing authoritative store and are not moved or rewritten by cloud onboarding.
- **Identity records:** user profile, KYC, owner bindings, recovery state. No replication until a separately reviewed access and encryption design exists.
- **Secrets and signing material:** remain in the existing secret/wallet boundary. Never copy into object metadata, logs, worker payloads, or ordinary backups.

Every object must have an owner, classification, provenance, encryption status, integrity hash, retention policy, and explicit access policy. Default access is deny.

## Persistence and durability rules

- No production persistence is enabled until the actual mounted volume, capacity, permissions, backup path, and restart behavior are verified.
- Never point cloud storage at the financial ledger path or reuse the ledger database.
- Use immutable object versions and atomic writes; never silently overwrite an existing object.
- Encrypt object bytes before persistence with an externally managed 32-byte key. The application must not generate, rotate, reveal, or replace production keys automatically.
- Store only non-secret metadata in the catalog. Redact credentials, tokens, personal data, and wallet secrets from operational logs.
- A successful write is not a backup. Backup status requires a separately stored copy, checksum verification, and a restore test.
- Do not delete, prune, migrate, or relocate existing user data as part of this project.

## Delivery sequence

1. Define storage, identity, metadata, and audit contracts.
2. Implement an encrypted immutable local-disk backend behind a provider-neutral interface; keep it opt-in.
3. Add synthetic-data unit and failure-injection tests.
4. Add a metadata catalog and object lifecycle APIs.
5. Add independent backup/restore verification.
6. Add object-store replication and a second failure domain only after provider and cost approval.
7. Integrate worker artifacts and operational history.
8. Build operator controls and service health views.
9. Verify deployment mount and runtime persistence before enabling production writes.

## Current status

This branch is a foundation proposal and code implementation. It does not provision cloud infrastructure, create credentials, migrate existing records, or enable production storage. The encrypted disk backend must remain opt-in until tests and the production mount are verified.
