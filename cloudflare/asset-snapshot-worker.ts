interface Env {
  UNIFIED7_ASSETS_DB: D1Database;
  ASSET_SYNC_TOKEN: string;
}

interface EncryptedSnapshotRecord {
  version: 1;
  algorithm: 'aes-256-gcm';
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });

function isEncryptedRecord(value: unknown): value is EncryptedSnapshotRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return record.version === 1 &&
    record.algorithm === 'aes-256-gcm' &&
    typeof record.salt === 'string' && /^[a-f0-9]{32}$/i.test(record.salt) &&
    typeof record.iv === 'string' && /^[a-f0-9]{24}$/i.test(record.iv) &&
    typeof record.tag === 'string' && /^[a-f0-9]{32}$/i.test(record.tag) &&
    typeof record.ciphertext === 'string' && record.ciphertext.length > 0 &&
    record.ciphertext.length <= 12_000_000;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/snapshot') return json({ error: 'NOT_FOUND' }, 404);
    if (request.method !== 'GET' && request.method !== 'PUT') {
      return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
    }
    if (!env.ASSET_SYNC_TOKEN ||
      request.headers.get('Authorization') !== `Bearer ${env.ASSET_SYNC_TOKEN}`) {
      return json({ error: 'UNAUTHORIZED' }, 401);
    }

    await env.UNIFIED7_ASSETS_DB.prepare(
      'CREATE TABLE IF NOT EXISTS asset_snapshots (snapshot_key TEXT PRIMARY KEY, record_json TEXT NOT NULL, updated_at TEXT NOT NULL)'
    ).run();

    if (request.method === 'GET') {
      const row = await env.UNIFIED7_ASSETS_DB.prepare(
        'SELECT record_json, updated_at FROM asset_snapshots WHERE snapshot_key = ?'
      ).bind('unified7-current').first<{ record_json: string; updated_at: string }>();
      if (!row) return json({ record: null }, 404);
      try {
        const record = JSON.parse(row.record_json);
        if (!isEncryptedRecord(record)) return json({ error: 'INVALID_STORED_RECORD' }, 500);
        return json({ record, updatedAt: row.updated_at });
      } catch {
        return json({ error: 'INVALID_STORED_RECORD' }, 500);
      }
    }

    const contentLength = Number(request.headers.get('Content-Length') || '0');
    if (contentLength > 16_000_000) return json({ error: 'PAYLOAD_TOO_LARGE' }, 413);
    let record: unknown;
    try {
      record = await request.json();
    } catch {
      return json({ error: 'INVALID_JSON' }, 400);
    }
    if (!isEncryptedRecord(record)) return json({ error: 'INVALID_ENCRYPTED_RECORD' }, 400);

    const updatedAt = new Date().toISOString();
    await env.UNIFIED7_ASSETS_DB.prepare(
      'INSERT INTO asset_snapshots (snapshot_key, record_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(snapshot_key) DO UPDATE SET record_json = excluded.record_json, updated_at = excluded.updated_at'
    ).bind('unified7-current', JSON.stringify(record), updatedAt).run();
    return json({ success: true, stored: true, encrypted: true, updatedAt });
  }
};
