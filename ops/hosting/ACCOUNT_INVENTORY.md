# UNIFIED7 Hosting Account Inventory — 2026-11-28

Read-only snapshot of the Render workspace.

## Services
| Service | Branch | Runtime | Plan | Status | URL |
|---|---|---|---|---|---|
| unified7 | main | Node | Free | Not suspended | https://unified7-wszf.onrender.com |
| unified-ai-integration-hub | feature/unified-ai-integration-hub | Docker | Free | Not suspended | https://unified-ai-integration-hub.onrender.com |
| UNIFIED6 PR #1 | hardening/evidence-based-hardware-and-secrets-ui | Node | Free | Not suspended | https://unified6-pr-1.onrender.com |
| UNIFIED6 | main | Node | Free | Not suspended | https://unified6-10v1.onrender.com |

## UNIFIED7 configuration discrepancy
- Render service ID: `srv-dandh86gekts738k9tpg`
- Region: Oregon; auto-deploy enabled on commits to `main`.
- Render service settings: build command `bun install`, start command `bun run start`.
- Repository `render.yaml`: build `./render-build.sh`, start `npm start`, and repeated disk entries.
- This is configuration drift. Do not sync/change it until the active service, deployed build, and disk configuration are reconciled and explicitly approved.

## Database
- No Render Postgres instances found.
- Existing ledger remains JSON-backed in `src/db/ledger.ts`; PostgreSQL schema drafts are not applied.
- No DB creation or migration was performed.

## Safety
Do not copy secret values into this inventory. No service configuration, disk, credentials, data, or deployments were changed during inspection.
