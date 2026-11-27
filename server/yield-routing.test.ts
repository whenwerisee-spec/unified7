import { describe, expect, it } from 'vitest';
import { usePortfolioStore } from '../src/store/portfolio-store';
import {
  getConfiguredLiveYieldSources,
  validateDestinationAddress,
  verifyEvmDestinationOwnership
} from '../src/lib/yield-routing';
import { deriveMarshallAddress, getMarshallConfigSnapshot } from '../src/lib/marshall-config';

describe('live-only yield routing configuration', () => {
  it('returns no sources when no provider configuration is present', () => {
    expect(getConfiguredLiveYieldSources({})).toEqual([]);
  });

  it('parses explicit configured sources without inventing defaults', () => {
    const sources = getConfiguredLiveYieldSources({
      YIELD_ROUTING_SOURCES_JSON: JSON.stringify([
        {
          id: 'kiln-eth-primary',
          provider: 'kiln',
          network: 'ethereum',
          assetSymbol: 'ETH',
          accountId: 'account-123',
          addressType: 'evm'
        }
      ])
    });

    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({
      id: 'kiln-eth-primary',
      provider: 'kiln',
      network: 'ethereum',
      assetSymbol: 'ETH',
      addressType: 'evm'
    });
  });

  it('rejects invalid permanent destination addresses and unverified signatures', () => {
    expect(validateDestinationAddress('not-an-address', 'evm')).toBe(false);
    expect(validateDestinationAddress('0x0000000000000000000000000000000000000001', 'evm')).toBe(true);
    expect(verifyEvmDestinationOwnership({
      userId: 'user-1',
      sourceId: 'source-1',
      address: '0x0000000000000000000000000000000000000001',
      signature: 'invalid-signature'
    })).toBe(false);
  });

  it('requires explicit runtime configuration instead of hardcoded Marshall defaults', () => {
    expect(deriveMarshallAddress({})).toBe('');

    const snapshot = getMarshallConfigSnapshot({});
    expect(snapshot.address).toBe('');
    expect(snapshot.ledgerBalance).toBeNull();
    expect(snapshot.baseline).toBeNull();
    expect(snapshot.status).toBe('UNCONFIGURED');
    expect(snapshot.hasPrivateKey).toBe(false);
  });

  it('flags a configured address that does not match the private-key-derived signer', () => {
    const privateKey = `0x${'11'.repeat(32)}`;
    const snapshot = getMarshallConfigSnapshot({
      MARSHALL_WALLET_PRIVATE_KEY: privateKey,
      MARSHALL_ADDRESS: '0x0000000000000000000000000000000000000001'
    });
    expect(snapshot.address).toBe('');
    expect(snapshot.status).toBe('MISMATCH');
    expect(snapshot.hasPrivateKey).toBe(false);
  });

  it('accepts matching private-key and address configuration', () => {
    const privateKey = `0x${'11'.repeat(32)}`;
    const expectedAddress = deriveMarshallAddress({ MARSHALL_WALLET_PRIVATE_KEY: privateKey });
    const snapshot = getMarshallConfigSnapshot({
      MARSHALL_WALLET_PRIVATE_KEY: privateKey,
      MARSHALL_ADDRESS: expectedAddress
    });
    expect(snapshot.address).toBe(expectedAddress);
    expect(snapshot.status).toBe('STABLE');
    expect(snapshot.hasPrivateKey).toBe(true);
  });

  it('does not turn malformed provider amounts into zero, but accepts an explicit zero', () => {
    const store = usePortfolioStore.getState();
    store.ingestGatewayPayload({ wise: { usdBalance: '17.25' } });
    expect(usePortfolioStore.getState().rawHoldings.WISE_USD.amount).toBe(17.25);

    usePortfolioStore.getState().ingestGatewayPayload({ wise: { usdBalance: 'not-a-number' } });
    expect(usePortfolioStore.getState().rawHoldings.WISE_USD.amount).toBe(17.25);

    usePortfolioStore.getState().ingestGatewayPayload({ wise: { usdBalance: 0 } });
    expect(usePortfolioStore.getState().rawHoldings.WISE_USD.amount).toBe(0);
  });
});
