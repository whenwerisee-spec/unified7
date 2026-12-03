# Cloudflare D1 encrypted asset snapshots

This Worker stores only the application's AES-256-GCM encrypted snapshot envelope. It does not receive plaintext balances, private keys, signing material, or ledger records.

## Cloudflare resources

- Worker: `unified7-asset-snapshots`
- D1 database: `unified7-assets`
- Binding: `UNIFIED7_ASSETS_DB`
- Required Worker secret: `ASSET_SYNC_TOKEN`

## Deploy

Deploy this directory from the repository root with Wrangler after connecting the Worker to the Git repository or using the Wrangler CLI:

```sh
npx wrangler deploy
npx wrangler secret put ASSET_SYNC_TOKEN
```

Use a newly generated high-entropy secret for `ASSET_SYNC_TOKEN`. Store the same value as the Render service environment variable `ASSET_SYNC_REMOTE_TOKEN`; never commit it to GitHub or put it in a client-side variable.

Set these Render environment variables (merge them with existing variables; do not replace the environment):

- `ASSET_SYNC_REMOTE_URL=https://unified7-asset-snapshots.whenwerisee.workers.dev`
- `ASSET_SYNC_REMOTE_TOKEN=<same secret as Worker ASSET_SYNC_TOKEN>`

The application must also retain its existing `SOVEREIGN_ENCRYPTION_KEY` or `SOVEREIGN_DB_ENCRYPTION_KEY`. Do not generate or rotate that key during this integration. Without the existing encryption key, the app intentionally refuses to create or decrypt snapshots.

## API

- `GET /snapshot`: authenticated read of the encrypted record.
- `PUT /snapshot`: authenticated write of an AES-256-GCM envelope only.
- All other paths/methods are rejected.
- Missing or invalid authorization returns 401.
