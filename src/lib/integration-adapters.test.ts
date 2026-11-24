import { describe, expect, it } from 'vitest';
import express from 'express';
import crypto from 'node:crypto';
import { createServer } from 'node:http';
import { integrationsWebhookRouter, integrationsWorkerRouter, getIntegrationInventory } from './integration-adapters.js';

describe('integration adapters and webhook ingress', () => {
  it('reports provider configuration without claiming authentication or health', () => {
    const inventory = getIntegrationInventory();
    expect(inventory.some((item) => item.id === 'wise' && item.kind === 'external')).toBe(true);
    expect(inventory.some((item) => item.id === 'internal-ledger' && item.kind === 'internal')).toBe(true);
    expect(inventory.every((item) => item.state === 'configured' || item.state === 'unconfigured')).toBe(true);
  });

  it('rejects an unsigned webhook before touching durable storage', async () => {
    const previousAllowlist = process.env.INTEGRATION_GENERIC_HMAC_PROVIDERS;
    process.env.INTEGRATION_GENERIC_HMAC_PROVIDERS = 'test-provider';
    const app = express();
    app.use(express.json({ verify: (req: any, _res, buf) => { req.rawBody = buf; } }));
    app.use('/', integrationsWebhookRouter);
    const server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server failed to bind.');
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/test-provider`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: 'evt_unsigned', type: 'balance.updated' })
      });
      expect(response.status).toBe(401);
      expect((await response.json()).error).toBe('INVALID_WEBHOOK_SIGNATURE');
    } finally {
      if (previousAllowlist === undefined) delete process.env.INTEGRATION_GENERIC_HMAC_PROVIDERS;
      else process.env.INTEGRATION_GENERIC_HMAC_PROVIDERS = previousAllowlist;
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  it('rejects an invalid HMAC signature', async () => {
    const previousSecret = process.env.TEST_PROVIDER_WEBHOOK_SECRET;
    const previousAllowlist = process.env.INTEGRATION_GENERIC_HMAC_PROVIDERS;
    process.env.TEST_PROVIDER_WEBHOOK_SECRET = 'test-only-secret';
    process.env.INTEGRATION_GENERIC_HMAC_PROVIDERS = 'test-provider';
    const app = express();
    app.use(express.json({ verify: (req: any, _res, buf) => { req.rawBody = buf; } }));
    app.use('/', integrationsWebhookRouter);
    const server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server failed to bind.');
    try {
      const body = JSON.stringify({ id: 'evt_bad_signature', type: 'balance.updated' });
      const signature = crypto.createHmac('sha256', 'wrong-secret').update(body).digest('hex');
      const response = await fetch(`http://127.0.0.1:${address.port}/test-provider`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-webhook-signature': `sha256=${signature}` },
        body
      });
      expect(response.status).toBe(401);
    } finally {
      if (previousSecret === undefined) delete process.env.TEST_PROVIDER_WEBHOOK_SECRET;
      else process.env.TEST_PROVIDER_WEBHOOK_SECRET = previousSecret;
      if (previousAllowlist === undefined) delete process.env.INTEGRATION_GENERIC_HMAC_PROVIDERS;
      else process.env.INTEGRATION_GENERIC_HMAC_PROVIDERS = previousAllowlist;
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
  it('keeps Wise and Stripe on their provider-native signature paths', async () => {
    const app = express();
    app.use(express.json({ verify: (req: any, _res, buf) => { req.rawBody = buf; } }));
    app.use('/', integrationsWebhookRouter);
    const server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server failed to bind.');
    try {
      for (const provider of ['wise', 'stripe']) {
        const response = await fetch(`http://127.0.0.1:${address.port}/${provider}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: 'evt_native_guard', type: 'test.event' })
        });
        expect(response.status).toBe(409);
        expect((await response.json()).error).toBe('PROVIDER_NATIVE_WEBHOOK_REQUIRED');
      }
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  it('parses a valid Bearer token before attempting durable worker storage', async () => {
    const previousToken = process.env.INTEGRATION_WORKER_TOKEN;
    const previousDatabaseUrl = process.env.DATABASE_URL;
    process.env.INTEGRATION_WORKER_TOKEN = 'test-worker-token-with-at-least-32-characters';
    delete process.env.DATABASE_URL;
    const app = express();
    app.use(express.json());
    app.use('/', integrationsWorkerRouter);
    const server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server failed to bind.');
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/process`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer test-worker-token-with-at-least-32-characters' },
        body: JSON.stringify({ limit: 1 })
      });
      // Authentication must pass; storage is deliberately unavailable in this test.
      expect(response.status).toBe(503);
      expect((await response.json()).error).toBe('WEBHOOK_WORKER_UNAVAILABLE');
    } finally {
      if (previousToken === undefined) delete process.env.INTEGRATION_WORKER_TOKEN;
      else process.env.INTEGRATION_WORKER_TOKEN = previousToken;
      if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDatabaseUrl;
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

});

import { DEFAULT_AUTOPILOT_RULES, evaluateTreasuryAutopilotRules } from './treasury-autopilot.js';

describe('treasury autopilot safety gate', () => {
  it('does not debit local balances or report an unverified sweep as completed', async () => {
    expect(DEFAULT_AUTOPILOT_RULES.every((rule) => rule.isEnabled === false)).toBe(true);
    const result = await evaluateTreasuryAutopilotRules('test-user');
    expect(result.executed).toBe(0);
    expect(result.log.join(' ')).toContain('No balances were changed');
  });
});
