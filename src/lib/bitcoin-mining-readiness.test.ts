import { describe, expect, it } from 'vitest';
import { getBitcoinMiningReadiness } from './bitcoin-mining-readiness.js';

describe('Bitcoin solo-mining readiness', () => {
  it('defaults to disabled and never implies mining income', () => {
    const result = getBitcoinMiningReadiness({});
    expect(result.enabled).toBe(false);
    expect(result.state).toBe('DISABLED');
    expect(result.blockers[0]).toContain('remains disabled');
    expect(result.warnings.join(' ')).toContain('not proof of connectivity');
  });

  it('reports missing configuration without leaking credentials', () => {
    const result = getBitcoinMiningReadiness({
      BITCOIN_MINING_ENABLED: 'true',
      BITCOIN_MINING_RPC_USER: 'private-user',
      BITCOIN_MINING_RPC_PASSWORD: 'private-password',
    });
    expect(result.state).toBe('NOT_CONFIGURED');
    expect(JSON.stringify(result)).not.toContain('private-user');
    expect(JSON.stringify(result)).not.toContain('private-password');
  });

  it('requires a node, RPC credentials, Stratum endpoint, and payout address', () => {
    const result = getBitcoinMiningReadiness({
      BITCOIN_MINING_ENABLED: 'true',
      BITCOIN_MINING_NODE_URL: 'http://127.0.0.1:8332',
      BITCOIN_MINING_RPC_USER: 'operator',
      BITCOIN_MINING_RPC_PASSWORD: 'secret',
      BITCOIN_MINING_STRATUM_HOST: '127.0.0.1',
      BITCOIN_MINING_STRATUM_PORT: '3333',
      BITCOIN_MINING_PAYOUT_ADDRESS: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
    });
    expect(result.state).toBe('READY_FOR_OPERATOR_VALIDATION');
    expect(result.blockers).toHaveLength(0);
    expect(result.configuration.rpcCredentialsConfigured).toBe(true);
  });

  it('rejects invalid ports and malformed payout addresses', () => {
    const result = getBitcoinMiningReadiness({
      BITCOIN_MINING_ENABLED: 'true',
      BITCOIN_MINING_NODE_URL: 'http://127.0.0.1:8332',
      BITCOIN_MINING_RPC_USER: 'operator',
      BITCOIN_MINING_RPC_PASSWORD: 'secret',
      BITCOIN_MINING_STRATUM_HOST: '127.0.0.1',
      BITCOIN_MINING_STRATUM_PORT: '70000',
      BITCOIN_MINING_PAYOUT_ADDRESS: 'not-a-bitcoin-address',
    });
    expect(result.state).toBe('NOT_CONFIGURED');
    expect(result.configuration.stratumConfigured).toBe(false);
    expect(result.configuration.payoutAddressConfigured).toBe(false);
  });
});
