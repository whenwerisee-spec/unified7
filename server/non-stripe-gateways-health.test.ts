import { describe, it, expect } from 'vitest';
import { checkAllNonStripeGateways } from './non-stripe-gateways-health.js';

describe('Non-Stripe provider evidence inventory', () => {
  it('does not label unverified provider APIs as connected', async () => {
    const health = await checkAllNonStripeGateways();
    expect(health.length).toBeGreaterThanOrEqual(12);

    const plaid = health.find(item => item.gateway === 'plaid');
    expect(plaid).toBeDefined();
    expect(plaid?.status).toBe('UNKNOWN');
    expect(plaid?.evidence).toContain('No authenticated');

    const wise = health.find(item => item.gateway === 'wise');
    expect(wise?.status).toBe('UNKNOWN');

    const shakepay = health.find(item => item.gateway === 'shakepay');
    expect(shakepay).toBeDefined();
    expect(['STATUS_PAGE_OPERATIONAL', 'DEGRADED', 'UNKNOWN']).toContain(shakepay?.status);
    expect(shakepay?.evidence).toContain('not an authenticated');
  });
});
