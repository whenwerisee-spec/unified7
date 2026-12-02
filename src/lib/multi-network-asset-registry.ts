/**
 * Universal multi-network identity and adapter registry.
 *
 * This module is intentionally read-only: it discovers the connected chain and
 * delegates balance/token discovery to chain-specific adapters. It never asks
 * for signing material and never broadcasts transactions.
 */

export type NetworkFamily =
  | 'evm'
  | 'bitcoin'
  | 'solana'
  | 'cosmos'
  | 'substrate'
  | 'other';

export interface NetworkDescriptor {
  /** CAIP-2 chain identifier, e.g. eip155:1 or solana:mainnet. */
  caip2: string;
  name: string;
  family: NetworkFamily;
  nativeAsset: string;
  chainId?: string;
  isTestnet?: boolean;
  explorerUrl?: string;
  enabled: boolean;
}

export interface DiscoveredAsset {
  /** CAIP-19 asset identifier; contract/mint address is part of identity. */
  assetId: string;
  chain: string;
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  standard: string;
  balanceRaw: string;
  balanceFormatted: string;
  verified: boolean;
  verificationSource: string;
  lastVerifiedAt: number;
}

export interface ReadOnlyWalletAdapter {
  readonly family: NetworkFamily;
  detect(provider: unknown): Promise<NetworkDescriptor | null>;
  discoverAssets(
    address: string,
    network: NetworkDescriptor
  ): Promise<DiscoveredAsset[]>;
}

/**
 * Seed only networks already configured by the app. Unknown chain IDs are
 * detected but remain disabled until trusted metadata and an adapter are added.
 */
const KNOWN_EVM: Record<string, NetworkDescriptor> = {
  '1': { caip2: 'eip155:1', name: 'Ethereum Mainnet', family: 'evm', nativeAsset: 'eip155:1/slip44:60', chainId: '1', explorerUrl: 'https://etherscan.io', enabled: true },
  '10': { caip2: 'eip155:10', name: 'Optimism', family: 'evm', nativeAsset: 'eip155:10/slip44:60', chainId: '10', explorerUrl: 'https://optimistic.etherscan.io', enabled: true },
  '137': { caip2: 'eip155:137', name: 'Polygon PoS', family: 'evm', nativeAsset: 'eip155:137/slip44:60', chainId: '137', explorerUrl: 'https://polygonscan.com', enabled: true },
  '8453': { caip2: 'eip155:8453', name: 'Base', family: 'evm', nativeAsset: 'eip155:8453/slip44:60', chainId: '8453', explorerUrl: 'https://basescan.org', enabled: true },
  '42161': { caip2: 'eip155:42161', name: 'Arbitrum One', family: 'evm', nativeAsset: 'eip155:42161/slip44:60', chainId: '42161', explorerUrl: 'https://arbiscan.io', enabled: true },
  '11155111': { caip2: 'eip155:11155111', name: 'Sepolia (testnet)', family: 'evm', nativeAsset: 'eip155:11155111/slip44:60', chainId: '11155111', explorerUrl: 'https://sepolia.etherscan.io', isTestnet: true, enabled: true }
};

export function normalizeEvmChainId(value: string | number | bigint): string {
  const raw = String(value).trim();
  if (/^0x[0-9a-f]+$/i.test(raw)) return BigInt(raw).toString(10);
  if (!/^\d+$/.test(raw)) throw new Error('Invalid EVM chain ID');
  return BigInt(raw).toString(10);
}

export function identifyEvmAsset(
  chainId: string | number | bigint,
  contractAddress?: string | null
): string {
  const chain = normalizeEvmChainId(chainId);
  if (!contractAddress || contractAddress.toLowerCase() === 'native') {
    return `eip155:${chain}/slip44:60`;
  }
  if (!/^0x[a-fA-F0-9]{40}$/.test(contractAddress)) {
    throw new Error('Invalid EVM token contract address');
  }
  return `eip155:${chain}/erc20:${contractAddress.toLowerCase()}`;
}

export async function detectConnectedEvmNetwork(
  provider: { request?: (args: { method: string }) => Promise<unknown> } | null | undefined
): Promise<NetworkDescriptor | null> {
  if (!provider || typeof provider.request !== 'function') return null;
  const result = await provider.request({ method: 'eth_chainId' });
  const chainId = normalizeEvmChainId(String(result));
  const known = KNOWN_EVM[chainId];
  if (known) return { ...known };

  // Recognition is not the same as support: do not invent RPC/explorer
  // endpoints or mark an unknown network transaction-ready.
  return {
    caip2: `eip155:${chainId}`,
    name: `Unregistered EVM network (${chainId})`,
    family: 'evm',
    nativeAsset: `eip155:${chainId}/slip44:60`,
    chainId,
    enabled: false
  };
}

export class MultiNetworkAssetRegistry {
  private readonly adapters = new Map<NetworkFamily, ReadOnlyWalletAdapter>();

  registerAdapter(adapter: ReadOnlyWalletAdapter): void {
    this.adapters.set(adapter.family, adapter);
  }

  getAdapter(family: NetworkFamily): ReadOnlyWalletAdapter | undefined {
    return this.adapters.get(family);
  }

  async discover(
    address: string,
    network: NetworkDescriptor
  ): Promise<DiscoveredAsset[]> {
    if (!network.enabled) {
      throw new Error(`Network ${network.caip2} is recognized but not enabled for discovery`);
    }
    const adapter = this.adapters.get(network.family);
    if (!adapter) {
      throw new Error(`No read-only discovery adapter registered for ${network.family}`);
    }
    const assets = await adapter.discoverAssets(address, network);
    return assets.map(asset => {
      if (asset.chain !== network.caip2) {
        throw new Error('Adapter returned an asset for a different chain');
      }
      if (!asset.assetId.startsWith(`${network.caip2}/`)) {
        throw new Error('Adapter returned an asset with an invalid CAIP-19 identity');
      }
      if (!Number.isInteger(asset.decimals) || asset.decimals < 0 || asset.decimals > 255) {
        throw new Error('Adapter returned invalid token decimals');
      }
      return { ...asset, lastVerifiedAt: asset.lastVerifiedAt || Date.now() };
    });
  }
}

export const multiNetworkAssetRegistry = new MultiNetworkAssetRegistry();
