import { describe, expect, it } from 'vitest';
import {
  detectConnectedEvmNetwork,
  identifyEvmAsset,
  MultiNetworkAssetRegistry,
  normalizeEvmChainId,
  type ReadOnlyWalletAdapter
} from './multi-network-asset-registry';

describe('multi-network asset registry', () => {
  it('normalizes hexadecimal and decimal EVM chain IDs', () => {
    expect(normalizeEvmChainId('0xa')).toBe('10');
    expect(normalizeEvmChainId(8453)).toBe('8453');
    expect(() => normalizeEvmChainId('optimism')).toThrow();
  });

  it('identifies native and contract assets by chain', () => {
    expect(identifyEvmAsset(10)).toBe('eip155:10/slip44:60');
    expect(identifyEvmAsset('0x2105', '0x833589fCD6eDb6E08f4c7C32d4f71b54bdA02913'))
      .toBe('eip155:8453/erc20:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913');
    expect(() => identifyEvmAsset(1, 'not-a-contract')).toThrow();
  });

  it('recognizes configured EVM networks and fails closed on unknown chains', async () => {
    const provider = { request: async () => '0xa' };
    const known = await detectConnectedEvmNetwork(provider);
    expect(known?.caip2).toBe('eip155:10');
    expect(known?.enabled).toBe(true);

    const unknown = await detectConnectedEvmNetwork({ request: async () => '0xdeadbeef' });
    expect(unknown?.caip2).toBe('eip155:3735928559');
    expect(unknown?.enabled).toBe(false);
  });

  it('validates chain and asset identity returned by adapters', async () => {
    const registry = new MultiNetworkAssetRegistry();
    const adapter: ReadOnlyWalletAdapter = {
      family: 'evm',
      detect: async () => null,
      discoverAssets: async () => [{
        assetId: 'eip155:10/erc20:0x0000000000000000000000000000000000000001',
        chain: 'eip155:10',
        address: '0x0000000000000000000000000000000000000001',
        symbol: 'TEST',
        name: 'Test Token',
        decimals: 18,
        standard: 'ERC-20',
        balanceRaw: '1000000000000000000',
        balanceFormatted: '1',
        verified: true,
        verificationSource: 'test-rpc',
        lastVerifiedAt: 0
      }]
    };
    registry.registerAdapter(adapter);
    const network = await detectConnectedEvmNetwork({ request: async () => '0xa' });
    const assets = await registry.discover('0x0000000000000000000000000000000000000002', network!);
    expect(assets).toHaveLength(1);
    expect(assets[0].lastVerifiedAt).toBeGreaterThan(0);

    await expect(registry.discover('address', {
      caip2: 'eip155:999', name: 'Unknown', family: 'evm',
      nativeAsset: 'eip155:999/slip44:60', chainId: '999', enabled: false
    })).rejects.toThrow(/not enabled/);
  });
});
