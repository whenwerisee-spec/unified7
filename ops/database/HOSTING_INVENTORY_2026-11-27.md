# UNIFIED7 hosting inventory — 2026-11-27

This is a point-in-time inventory from the connected Render workspace. It is not a guarantee of current runtime health.

## Verified workspace inventory

Workspace: `My Workspace` (`tea-daak1pss728c738k7vag`).

- Existing `unified7` web service: `srv-dandh86gekts738k9tpg`
  - Repository: `whenwerisee-spec/unified7`
  - Branch: `main`
  - Plan: Free
  - Region: Oregon
  - Auto deploy: enabled on commits
  - URL: https://unified7-wszf.onrender.com
  - Dashboard: https://dashboard.render.com/web/srv-dandh86gekts738k9tpg
  - Service was listed as not suspended at inventory time.
- Existing UNIFIED6 services were also listed in the workspace; do not alter them as part of UNIFIED7 work without separate approval.
- No Render Postgres instances were found.
- No Render Key Value instances were found.

## Consequences

The existing UNIFIED7 Render service is a free web service. Its filesystem is ephemeral, it can spin down/restart, and it does not provide persistent disks. Do not use its local filesystem as the authoritative financial database.

Render's current free Postgres offer is limited to 1 GB, expires 30 days after creation, has no backups, and is explicitly not recommended for production. It is unsuitable as UNIFIED7's authoritative financial database. Free Key Value is in-memory and loses data on restart; do not use it for durable queues.

## Recommended $0-first deployment shape

1. Owner-controlled machine: authoritative PostgreSQL, encrypted data directory, separate encrypted backups, restore tests.
2. Render Free web service: stateless application/API only, connecting to the owner-hosted database through a private authenticated network path if the free service can reach it safely and reliably.
3. GitHub Actions: free-quota CI for lint, tests, build and schema validation.
4. Android Termux: optional developer/diagnostic helper, not the only production database or 24/7 worker.
5. ChatGPT scheduled tasks: periodic review/checklists, not persistent coding agents.

If the owner-controlled database cannot be reached safely from the Render free service, keep financial writes disabled and use the existing app in its currently supported safe/read-only mode until a secure connection is established. Do not expose PostgreSQL directly to the public internet.

## No actions taken

No new Render resources were created, no paid plan was selected, no existing service was modified, no production environment variables were read or changed, and no database was created or migrated.
