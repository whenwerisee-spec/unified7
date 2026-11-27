import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/coinbase-service.js', () => ({
  checkCoinbaseHealth: vi.fn(async () => ({
    isConfigured: false,
    isValid: false,
    keyType: 'invalid',
    error: 'not configured',
    accountsCount: 0
  })),
  parseCoinbaseCredentials: vi.fn(() => ({ isValid: false, keyType: 'invalid', apiKeyId: '', privateKeyPem: '' }))
}));

vi.mock('../src/lib/wise-env.js', () => ({
  getWiseApiToken: vi.fn(() => '')
}));

vi.mock('./shakepay-integration.js', () => ({
  fetchShakepayStatus: vi.fn(async () => ({
    status: { indicator: 'none', description: 'All systems operational' },
    components: [],
    lastChecked: Date.now()
  }))
}));

import { checkCoinbaseHealth } from '../src/lib/coinbase-service.js';
import { getWiseApiToken } from '../src/lib/wise-env.js';
import { checkAllNonStripeGateways } from './non-stripe-gateways-health.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('Non-Stripe gateway health audit', () => {
  it('distinguishes public API reachability from authenticated account access', async () => {
    vi.stubEnv('PLAID_CLIENT_ID', '');
    vi.stubEnv('PLAID_SECRET', '');
    vi.stubEnv('COINBASE_API_KEY_ID', '');
    vi.stubEnv('COINBASE_API_SECRET', '');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));

    const health = await checkAllNonStripeGateways();
    expect(health).toHaveLength(12);

    const byName = Object.fromEntries(health.map(item => [item.gateway, item]));
    expect(byName.binance.status).toBe('API_REACHABLE');
    expect(byName.kraken.status).toBe('API_REACHABLE');
    expect(byName.okx.status).toBe('API_REACHABLE');
    expect(byName.gemini.status).toBe('API_REACHABLE');

    expect(byName.plaid.status).toBe('UNKNOWN');
    expect(byName.coinbase.status).toBe('UNKNOWN');
    expect(byName.wise.status).toBe('UNKNOWN');
    expect(byName.shakepay.status).toBe('API_REACHABLE');
    expect(checkCoinbaseHealth).not.toHaveBeenCalled();
    expect(getWiseApiToken).not.toHaveBeenCalled();

    for (const item of health) {
      expect(item.status).not.toBe('connected');
      expect(item.authentication).toBeDefined();
      expect(item.details).not.toMatch(/secret|token|private.?key/i);
    }
  });

  it('runs credentialed read-only checks only when explicitly enabled', async () => {
    vi.mocked(checkCoinbaseHealth).mockResolvedValue({
      isConfigured: true,
      isValid: true,
      status: 200,
      keyType: 'cdp_ec',
      accountsCount: 2
    } as any);
    vi.mocked(getWiseApiToken).mockReturnValue('test-only-token');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[{"id":"discard-me"}]', { status: 200 })));

    const health = await checkAllNonStripeGateways({ includeAuthenticatedChecks: true });
    const byName = Object.fromEntries(health.map(item => [item.gateway, item]));

    expect(checkCoinbaseHealth).toHaveBeenCalledTimes(1);
    expect(byName.coinbase.status).toBe('AUTHENTICATED');
    expect(byName.wise.status).toBe('AUTHENTICATED');
    expect(byName.wise.details).not.toContain('discard-me');
  });

  it('reports an unreachable public endpoint without claiming authentication', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('network unavailable');
    }));

    const health = await checkAllNonStripeGateways();
    const binance = health.find(item => item.gateway === 'binance');
    expect(binance?.status).toBe('UNAVAILABLE');
    expect(binance?.authentication).toBe('PUBLIC_ENDPOINT_ONLY');
  });
});
