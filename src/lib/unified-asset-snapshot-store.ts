import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { secretsManager } from './secrets-manager';

interface EncryptedSnapshotFile {
  version: 1;
  algorithm: 'aes-256-gcm';
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

async function getEncryptionKey(salt: Buffer): Promise<Buffer> {
  const secret = await secretsManager.getSecret('SOVEREIGN_ENCRYPTION_KEY') ||
    await secretsManager.getSecret('SOVEREIGN_DB_ENCRYPTION_KEY');
  if (!secret || secret.length < 16) throw new Error('ASSET_SNAPSHOT_ENCRYPTION_KEY_NOT_CONFIGURED');
  return scryptSync(secret, Buffer.concat([Buffer.from('UNIFIED7-ASSET-SNAPSHOT:'), salt]), 32);
}

let activeSnapshotPath: string | null = null;

function snapshotPath(): string {
  return activeSnapshotPath || process.env.ASSET_SYNC_SNAPSHOT_PATH || '/data/unified7-asset-snapshots.enc';
}

function ephemeralSnapshotPath(): string {
  return '/tmp/unified7-asset-snapshots.enc';
}

function remoteSnapshotConfig(): { url: string; token: string } | null {
  const url = String(process.env.ASSET_SYNC_REMOTE_URL || '').trim().replace(/\/$/, '');
  const token = String(process.env.ASSET_SYNC_REMOTE_TOKEN || '').trim();
  if (!url && !token) return null;
  if (!url || !token) throw new Error('ASSET_SYNC_REMOTE_CONFIGURATION_INCOMPLETE');
  return { url, token };
}

async function remoteRequest(method: 'GET' | 'PUT', record?: EncryptedSnapshotFile): Promise<EncryptedSnapshotFile | void> {
  const config = remoteSnapshotConfig();
  if (!config) throw new Error('ASSET_SYNC_REMOTE_NOT_CONFIGURED');
  const response = await fetch(`${config.url}/snapshot`, {
    method,
    headers: {
      Authorization: `Bearer ${config.token}`,
      ...(record ? { 'Content-Type': 'application/json' } : {})
    },
    ...(record ? { body: JSON.stringify(record) } : {}),
    signal: AbortSignal.timeout(12_000)
  });
  if (response.status === 404 && method === 'GET') return;
  if (!response.ok) throw new Error(`ASSET_SYNC_REMOTE_HTTP_${response.status}`);
  if (method === 'GET') {
    const body = await response.json() as { record?: EncryptedSnapshotFile | null };
    return body.record || undefined;
  }
}

async function writeEncryptedRecord(path: string, record: EncryptedSnapshotFile): Promise<void> {
  const dir = dirname(path);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const tempPath = path + '.' + randomBytes(8).toString('hex') + '.tmp';
  await writeFile(tempPath, JSON.stringify(record), { encoding: 'utf8', mode: 0o600 });
  await chmod(tempPath, 0o600);
  await rename(tempPath, path);
  await chmod(path, 0o600);
}

/** Encrypts the per-user snapshot map before it leaves the application process. */
export async function saveEncryptedUnifiedAssetSnapshots(payload: unknown): Promise<string> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await getEncryptionKey(salt);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const record: EncryptedSnapshotFile = {
    version: 1, algorithm: 'aes-256-gcm', salt: salt.toString('hex'),
    iv: iv.toString('hex'), tag: cipher.getAuthTag().toString('hex'),
    ciphertext: ciphertext.toString('base64')
  };

  // D1 receives only the authenticated AES-256-GCM envelope, never plaintext balances.
  if (remoteSnapshotConfig()) {
    await remoteRequest('PUT', record);
    return 'cloudflare-d1://unified7-assets';
  }

  const path = snapshotPath();
  try {
    await writeEncryptedRecord(path, record);
    activeSnapshotPath = path;
    return path;
  } catch (error) {
    // Render Free has no persistent /data disk. This local fallback is ephemeral.
    if (process.env.ASSET_SYNC_SNAPSHOT_PATH || path !== '/data/unified7-asset-snapshots.enc') throw error;
    const fallback = ephemeralSnapshotPath();
    await writeEncryptedRecord(fallback, record);
    activeSnapshotPath = fallback;
    return fallback;
  }
}

/** Returns null for absent/expired snapshots; authentication failures never return plaintext. */
export async function readEncryptedUnifiedAssetSnapshot<T = any>(userId: string, maxAgeMs = 20 * 60 * 1000): Promise<{ snapshot: T; generatedAt: string; ageMs: number } | null> {
  try {
    let record: EncryptedSnapshotFile | undefined;
    if (remoteSnapshotConfig()) {
      record = await remoteRequest('GET') as EncryptedSnapshotFile | undefined;
      if (!record) return null;
    } else {
      let serialized: string;
      try {
        serialized = await readFile(snapshotPath(), 'utf8');
      } catch (primaryReadError) {
        if (process.env.ASSET_SYNC_SNAPSHOT_PATH || activeSnapshotPath) throw primaryReadError;
        serialized = await readFile(ephemeralSnapshotPath(), 'utf8');
      }
      record = JSON.parse(serialized) as EncryptedSnapshotFile;
    }

    if (record.version !== 1 || record.algorithm !== 'aes-256-gcm') return null;
    const salt = Buffer.from(record.salt, 'hex');
    const iv = Buffer.from(record.iv, 'hex');
    const key = await getEncryptionKey(salt);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(Buffer.from(record.tag, 'hex'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(record.ciphertext, 'base64')),
      decipher.final()
    ]).toString('utf8');
    const payload = JSON.parse(plaintext);
    const generatedAt = String(payload?.generatedAt || '');
    const ageMs = Date.now() - Date.parse(generatedAt);
    const snapshot = payload?.users?.[userId];
    if (!snapshot || !Number.isFinite(ageMs) || ageMs < 0 || ageMs > maxAgeMs) return null;
    return { snapshot: snapshot as T, generatedAt, ageMs };
  } catch {
    return null;
  }
}
