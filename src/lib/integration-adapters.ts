import crypto from 'node:crypto';
import express, { Request, Response, Router } from 'express';
import { Pool } from 'pg';
import { checkCoinbaseHealth } from './coinbase-service.js';

export type IntegrationKind = 'internal' | 'external';
export type IntegrationState = 'configured' | 'unconfigured' | 'degraded';

export interface IntegrationAdapter {
  id: string;
  kind: IntegrationKind;
  capabilities: string[];
  isConfigured(): boolean;
  healthCheck?(): Promise<{ ok: boolean; latencyMs?: number; detail?: string }>;
}

export interface IntegrationEvent {
  provider: string;
  eventId: string;
  eventType: string;
  receivedAt: string;
  payload: unknown;
}

type WebhookHandler = (event: IntegrationEvent) => Promise<void>;

const adapters = new Map<string, IntegrationAdapter>();
const webhookHandlers = new Map<string, WebhookHandler>();
let pool: Pool | null = null;
let schemaReady = false;

function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('INTEGRATION_DATABASE_UNAVAILABLE: DATABASE_URL is required for durable webhook delivery.');
  }
  if (!pool) {
    pool = new Pool({
      connectionString,
      ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true },
      max: Number(process.env.INTEGRATION_PG_POOL_MAX || 5),
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000
    });
  }
  return pool;
}

export function registerIntegrationAdapter(adapter: IntegrationAdapter): void {
  if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(adapter.id)) {
    throw new Error('Invalid integration adapter id.');
  }
  adapters.set(adapter.id, adapter);
}

export function registerWebhookHandler(provider: string, handler: WebhookHandler): void {
  webhookHandlers.set(provider.toLowerCase(), handler);
}

export function getIntegrationInventory() {
  return [...adapters.values()].map((adapter) => ({
    id: adapter.id,
    kind: adapter.kind,
    capabilities: adapter.capabilities,
    state: adapter.isConfigured() ? 'configured' as IntegrationState : 'unconfigured' as IntegrationState
  }));
}

export async function initializeIntegrationInfrastructure(): Promise<void> {
  if (schemaReady) return;
  const db = getPool();
  await db.query(`
    CREATE TABLE IF NOT EXISTS integration_webhook_inbox (
      id BIGSERIAL PRIMARY KEY,
      provider TEXT NOT NULL,
      event_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload JSONB NOT NULL,
      state TEXT NOT NULL DEFAULT 'received'
        CHECK (state IN ('received','processing','processed','failed')),
      attempts INTEGER NOT NULL DEFAULT 0,
      received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      locked_at TIMESTAMPTZ,
      next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      processed_at TIMESTAMPTZ,
      last_error TEXT,
      UNIQUE(provider, event_id)
    )
  `);
  await db.query(`ALTER TABLE integration_webhook_inbox ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ`);
  await db.query(`ALTER TABLE integration_webhook_inbox ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
  await db.query(`
    CREATE INDEX IF NOT EXISTS idx_integration_webhook_pending
    ON integration_webhook_inbox(state, next_attempt_at)
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS integration_internal_events (
      id BIGSERIAL PRIMARY KEY,
      provider TEXT NOT NULL,
      event_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload JSONB NOT NULL,
      received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(provider, event_id)
    )
  `);
  await db.query(`
    UPDATE integration_webhook_inbox
    SET state = 'failed', locked_at = NULL,
        next_attempt_at = NOW() + INTERVAL '1 minute',
        last_error = 'Recovered stale processing lease after worker interruption.'
    WHERE state = 'processing' AND (locked_at IS NULL OR locked_at < NOW() - INTERVAL '5 minutes')
  `);
  schemaReady = true;
}

function safeEqualHex(expected: string, actual: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(expected) || !/^[a-f0-9]{64}$/i.test(actual)) return false;
  const left = Buffer.from(expected, 'hex');
  const right = Buffer.from(actual, 'hex');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function signatureSecret(provider: string): string {
  const envName = `${provider.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_WEBHOOK_SECRET`;
  return String(process.env[envName] || '').trim();
}

function isGenericHmacProviderEnabled(provider: string): boolean {
  const enabled = String(process.env.INTEGRATION_GENERIC_HMAC_PROVIDERS || '')
    .split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  return enabled.includes(provider) && provider !== 'wise' && provider !== 'stripe';
}

function extractEventId(req: Request, payload: any): string {
  const fromHeader = req.header('x-webhook-id') || req.header('x-event-id');
  const fromBody = payload?.id || payload?.eventId || payload?.event_id;
  const value = String(fromHeader || fromBody || '').trim();
  if (!value || value.length > 200) throw new Error('WEBHOOK_EVENT_ID_REQUIRED');
  return value;
}

function verifyWebhookSignature(req: Request, provider: string): boolean {
  const secret = signatureSecret(provider);
  if (!secret) return false;
  const raw = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!raw || raw.length === 0) return false;
  const supplied = String(req.header('x-webhook-signature') || req.header('x-provider-signature') || '')
    .replace(/^sha256=/i, '').trim();
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  return safeEqualHex(expected, supplied);
}

export const integrationsWebhookRouter = Router();

integrationsWebhookRouter.post('/:provider', async (req: Request, res: Response) => {
  const provider = String(req.params.provider || '').toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(provider)) {
    return res.status(400).json({ error: 'INVALID_PROVIDER' });
  }
  if (provider === 'wise' || provider === 'stripe') {
    return res.status(409).json({ error: 'PROVIDER_NATIVE_WEBHOOK_REQUIRED', message: provider === 'wise' ? 'Use the existing RSA-verified Wise receiver at /api/withdrawal/wise/webhooks. It is not yet wired into the durable inbox.' : 'Stripe must use Stripe SDK signature verification; generic HMAC ingress is disabled for Stripe.' });
  }
  if (!isGenericHmacProviderEnabled(provider)) {
    return res.status(404).json({ error: 'PROVIDER_WEBHOOK_NOT_ENABLED' });
  }
  if (!verifyWebhookSignature(req, provider)) {
    return res.status(401).json({ error: 'INVALID_WEBHOOK_SIGNATURE' });
  }

  const payload = req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ error: 'INVALID_WEBHOOK_PAYLOAD' });
  }

  let eventId: string;
  try {
    eventId = extractEventId(req, payload);
  } catch {
    return res.status(400).json({ error: 'WEBHOOK_EVENT_ID_REQUIRED' });
  }

  const eventType = String(payload.type || payload.eventType || payload.event_type || 'unknown').slice(0, 160);
  try {
    await initializeIntegrationInfrastructure();
    const result = await getPool().query(
      `INSERT INTO integration_webhook_inbox(provider,event_id,event_type,payload)
       VALUES($1,$2,$3,$4::jsonb)
       ON CONFLICT(provider,event_id) DO NOTHING
       RETURNING id`,
      [provider, eventId, eventType, JSON.stringify(payload)]
    );
    return res.status(202).json({
      accepted: true,
      duplicate: result.rowCount === 0,
      provider,
      eventId,
      state: result.rowCount === 0 ? 'already_received' : 'received'
    });
  } catch (error) {
    // A webhook must not be acknowledged when durable storage is unavailable.
    return res.status(503).json({ error: 'WEBHOOK_STORAGE_UNAVAILABLE', retry: true });
  }
});

/**
 * Durable inbox worker. Provider-specific modules register handlers.
 * Events without a handler remain received and are never marked processed.
 */
export async function processWebhookInboxBatch(batchSize = 20): Promise<{ processed: number; failed: number; skipped: number }> {
  const safeBatchSize = Math.max(1, Math.min(Math.trunc(batchSize), 100));
  await initializeIntegrationInfrastructure();
  const db = getPool();
  let processed = 0, failed = 0, skipped = 0;
  await db.query(`UPDATE integration_webhook_inbox SET state = 'failed', locked_at = NULL, next_attempt_at = NOW() + INTERVAL '1 minute', last_error = 'Recovered stale processing lease.' WHERE state = 'processing' AND (locked_at IS NULL OR locked_at < NOW() - INTERVAL '5 minutes')`);
  const registeredProviders = [...webhookHandlers.keys()];
  if (registeredProviders.length === 0) return { processed, failed, skipped };
  for (let index = 0; index < safeBatchSize; index++) {
    const client = await db.connect();
    let row: any;
    try {
      await client.query('BEGIN');
      const selected = await client.query(
        `SELECT id, provider, event_id, event_type, payload FROM integration_webhook_inbox WHERE state IN ('received','failed') AND attempts < 8 AND next_attempt_at <= NOW() AND provider = ANY($1::text[]) ORDER BY received_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED`
      , [registeredProviders]);
      row = selected.rows[0];
      if (!row) { await client.query('COMMIT'); break; }
      const handler = webhookHandlers.get(String(row.provider).toLowerCase());
      if (!handler) { skipped++; await client.query('COMMIT'); continue; }
      await client.query(`UPDATE integration_webhook_inbox SET state = 'processing', locked_at = NOW(), attempts = attempts + 1, last_error = NULL WHERE id = $1`, [row.id]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally { client.release(); }
    try {
      const handler = webhookHandlers.get(String(row.provider).toLowerCase());
      if (!handler) { skipped++; continue; }
      await handler({ provider: row.provider, eventId: row.event_id, eventType: row.event_type, receivedAt: new Date().toISOString(), payload: row.payload });
      await db.query(`UPDATE integration_webhook_inbox SET state = 'processed', locked_at = NULL, processed_at = NOW(), last_error = NULL WHERE id = $1`, [row.id]);
      processed++;
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 1000) : 'Provider webhook handler failed.';
      await db.query(`UPDATE integration_webhook_inbox SET state = 'failed', locked_at = NULL, next_attempt_at = NOW() + make_interval(secs => LEAST(3600, 5 * power(2, GREATEST(attempts - 1, 0)))::int), last_error = $1 WHERE id = $2`, [message, row.id]);
      failed++;
    }
  }
  return { processed, failed, skipped };
}
export const integrationsWorkerRouter = Router();

integrationsWorkerRouter.post('/process', async (req: Request, res: Response) => {
  const configured = String(process.env.INTEGRATION_WORKER_TOKEN || '');
  const supplied = String(req.header('authorization') || '').replace(/^Bearer\s+/i, '');
  const expectedBuffer = Buffer.from(configured);
  const suppliedBuffer = Buffer.from(supplied);
  const authorized = configured.length >= 32 && expectedBuffer.length === suppliedBuffer.length && crypto.timingSafeEqual(expectedBuffer, suppliedBuffer);
  if (!authorized) return res.status(401).json({ error: 'WORKER_UNAUTHORIZED' });
  try {
    const result = await processWebhookInboxBatch(Number(req.body?.limit || 20));
    return res.json({ success: true, ...result, timestamp: new Date().toISOString() });
  } catch {
    return res.status(503).json({ error: 'WEBHOOK_WORKER_UNAVAILABLE' });
  }
});
export const integrationsApiRouter = Router();

integrationsApiRouter.get('/status', async (_req: Request, res: Response) => {
  const inventory = await Promise.all([...adapters.values()].map(async (adapter) => {
    if (!adapter.healthCheck) return { ...adapter, kind: adapter.kind, capabilities: adapter.capabilities, configured: adapter.isConfigured(), connectivity: 'not_checked' };
    if (!adapter.isConfigured()) return { id: adapter.id, kind: adapter.kind, capabilities: adapter.capabilities, configured: false, connectivity: 'unconfigured' };
    try {
      const check = await adapter.healthCheck();
      return { id: adapter.id, kind: adapter.kind, capabilities: adapter.capabilities, configured: true, connectivity: check.ok ? 'connected' : 'degraded', latencyMs: check.latencyMs, detail: check.detail };
    } catch {
      return { id: adapter.id, kind: adapter.kind, capabilities: adapter.capabilities, configured: true, connectivity: 'degraded' };
    }
  }));
  const storageConfigured = Boolean(process.env.DATABASE_URL);
  res.json({ success: true, timestamp: new Date().toISOString(), storage: { connectionConfigured: storageConfigured, schemaReady, durableWebhookInbox: storageConfigured && schemaReady }, adapters: inventory });
});

integrationsApiRouter.post('/internal-events', async (req: Request, res: Response) => {
  const provider = String(req.body?.provider || '').toLowerCase();
  const eventId = String(req.body?.eventId || '').trim();
  const eventType = String(req.body?.eventType || '').trim();
  if (!provider || !eventId || !eventType || eventId.length > 200 || eventType.length > 160) {
    return res.status(400).json({ error: 'INVALID_INTERNAL_EVENT' });
  }
  const handler = webhookHandlers.get(provider);
  if (!handler) return res.status(404).json({ error: 'INTERNAL_EVENT_HANDLER_NOT_REGISTERED' });
  try {
    await handler({ provider, eventId, eventType, receivedAt: new Date().toISOString(), payload: req.body.payload ?? {} });
    return res.status(202).json({ accepted: true, provider, eventId });
  } catch {
    return res.status(503).json({ error: 'INTERNAL_EVENT_HANDLER_FAILED' });
  }
});

// Provider configuration and authenticated connectivity checks. Checks are read-only.
for (const [id, kind, keys, capabilities] of [
  ['wise', 'external', ['WISE_API_TOKEN'], ['profiles.read', 'balances.read', 'transfers.read', 'webhooks.receive']],
  ['stripe', 'external', ['STRIPE_SECRET_KEY'], ['balances.read', 'payouts.read', 'webhooks.receive']],
  ['coinbase', 'external', ['COINBASE_API_KEY_ID', 'COINBASE_API_SECRET_RAW'], ['accounts.read', 'orders.read']],
  ['kraken', 'external', ['KRAKEN_API_KEY', 'KRAKEN_API_SECRET'], ['balances.read', 'orders.read']],
  ['evm-rpc', 'external', ['VITE_RPC_ETHEREUM'], ['chain.read', 'balances.read', 'receipts.read']],
  ['bitcoin-rpc', 'external', ['BITCOIN_RPC_URL'], ['chain.read', 'utxos.read', 'transactions.read']],
  ['internal-ledger', 'internal', ['SOVEREIGN_DB_ENCRYPTION_KEY'], ['ledger.read', 'ledger.write', 'reconciliation']],
  ['internal-audit', 'internal', ['JWT_SECRET'], ['audit.write', 'events.read']],
] as Array<[string, IntegrationKind, string[], string[]]>) {
  const adapter: IntegrationAdapter = {
    id, kind, capabilities,
    isConfigured: () => keys.every((key) => Boolean(String(process.env[key] || '').trim()))
  };
  if (id === 'wise') {
    adapter.healthCheck = async () => {
      const started = Date.now();
      const response = await fetch('https://api.transferwise.com/v1/profiles', {
        headers: { Authorization: `Bearer ${process.env.WISE_API_TOKEN}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(5000)
      });
      return { ok: response.ok, latencyMs: Date.now() - started, detail: response.ok ? 'Wise profiles endpoint authenticated.' : `Wise API returned HTTP ${response.status}.` };
    };
  } else if (id === 'stripe') {
    adapter.healthCheck = async () => {
      const started = Date.now();
      const response = await fetch('https://api.stripe.com/v1/account', {
        headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` },
        signal: AbortSignal.timeout(5000)
      });
      return { ok: response.ok, latencyMs: Date.now() - started, detail: response.ok ? 'Stripe account endpoint authenticated.' : `Stripe API returned HTTP ${response.status}.` };
    };
  } else if (id === 'coinbase') {
    adapter.healthCheck = async () => {
      const started = Date.now();
      const result = await checkCoinbaseHealth();
      return { ok: Boolean(result.isValid), latencyMs: Date.now() - started, detail: result.isValid ? 'Coinbase accounts endpoint authenticated.' : 'Coinbase authentication or account request failed.' };
    };
  } else if (id === 'evm-rpc') {
    adapter.healthCheck = async () => {
      const started = Date.now();
      const response = await fetch(String(process.env.VITE_RPC_ETHEREUM), {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }),
        signal: AbortSignal.timeout(5000)
      });
      const data: any = await response.json().catch(() => ({}));
      const ok = response.ok && typeof data.result === 'string' && /^0x[0-9a-f]+$/i.test(data.result);
      return { ok, latencyMs: Date.now() - started, detail: ok ? `EVM RPC responded with chain ID ${data.result}.` : 'EVM RPC health request failed.' };
    };
  }
  registerIntegrationAdapter(adapter);
}

registerWebhookHandler('internal-audit', async (event) => {
  await initializeIntegrationInfrastructure();
  await getPool().query(
    `INSERT INTO integration_internal_events(provider,event_id,event_type,payload) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(provider,event_id) DO NOTHING`,
    [event.provider, event.eventId, event.eventType, JSON.stringify(event.payload ?? {})]
  );
});
