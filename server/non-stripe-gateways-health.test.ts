import { describe, it, expect } from 'vitest';
import { checkAllNonStripeGateways } from './non-stripe-gateways-health.js';

describe('Non-Stripe Gateways Health & Integration Audit', () => {
  it('does not claim provider account connectivity without authenticated probes', async () => {
    const health = await checkAllNonStripeGateways();
    expect(health).toHaveLength(12);

    const accountProviders = health.filter((provider) => provider.gateway !== 'shakepay');
    expect(accountProviders).toHaveLength(11);
    for (const provider of accountProviders) {
      expect(provider.status).toBe('unverified');
      expect(provider.evidence).toBe('not_probed');
    }
  });

  it('labels Shakepay status-page evidence separately from account authentication', async () => {
    const health = await checkAllNonStripeGateways();
    const shakepayHealth = health.find((provider) => provider.gateway === 'shakepay');

    expect(shakepayHealth).toBeDefined();
    expect(['operational', 'degraded']).toContain(shakepayHealth?.status);
    expect(shakepayHealth?.evidence).toBe('public_status_page');
  });
});
