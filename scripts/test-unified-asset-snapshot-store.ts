import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readEncryptedUnifiedAssetSnapshot, saveEncryptedUnifiedAssetSnapshots } from '../src/lib/unified-asset-snapshot-store';

async function main() {
  const directory = await mkdtemp(join(tmpdir(), 'unified7-asset-cache-'));
  const path = join(directory, 'snapshot.enc');
  process.env.ASSET_SYNC_SNAPSHOT_PATH = path;
  process.env.SOVEREIGN_ENCRYPTION_KEY = 'test-only-key-material-that-is-not-a-production-secret';
  try {
    const payload = { generatedAt: new Date().toISOString(), users: { userA: { success: true, observations: [{ symbol: 'ETH', amount: '1.25' }] } } };
    await saveEncryptedUnifiedAssetSnapshots(payload);
    const stored = await readFile(path, 'utf8');
    assert.equal(stored.includes('userA'), false, 'Persistent file must not expose user IDs or snapshot plaintext.');
    assert.equal(stored.includes('1.25'), false, 'Persistent file must not expose balances in plaintext.');
    const userA = await readEncryptedUnifiedAssetSnapshot('userA');
    assert.equal(userA?.snapshot.success, true);
    assert.equal(userA?.snapshot.observations[0].amount, '1.25');
    assert.equal(await readEncryptedUnifiedAssetSnapshot('userB'), null, 'A user must not read another user snapshot.');

    await saveEncryptedUnifiedAssetSnapshots({
      generatedAt: new Date(Date.now() - 21 * 60 * 1000).toISOString(),
      users: { userA: { success: true, observations: [] } }
    });
    assert.equal(await readEncryptedUnifiedAssetSnapshot('userA'), null,
      'Snapshots older than the 20-minute default freshness window must be rejected.');

    await saveEncryptedUnifiedAssetSnapshots({
      generatedAt: new Date(Date.now() + 60 * 1000).toISOString(),
      users: { userA: { success: true, observations: [] } }
    });
    assert.equal(await readEncryptedUnifiedAssetSnapshot('userA'), null,
      'Future-dated snapshots must be rejected.');

    await saveEncryptedUnifiedAssetSnapshots(payload);
    const validRecord = await readFile(path, 'utf8');
    const tampered = JSON.parse(validRecord);
    tampered.ciphertext = (tampered.ciphertext[0] === 'A' ? 'B' : 'A') + tampered.ciphertext.slice(1);
    await writeFile(path, JSON.stringify(tampered), { mode: 0o600 });
    assert.equal(await readEncryptedUnifiedAssetSnapshot('userA'), null,
      'Authenticated-encryption tampering must never return a snapshot.');

    console.log('PASS: encrypted snapshots isolate users, enforce freshness and reject tampering.');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
void main();
