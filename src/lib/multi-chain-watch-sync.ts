/**
 * Read-only, multi-chain EVM watch scanner.
 *
 * This module never signs, broadcasts, approves, or transfers. It treats imported
 * U6 addresses as watch candidates only (not ownership/whitelist proof), requires
 * explicitly configured RPC URLs, verifies each endpoint's chain ID, and pins
 * every balance read to a single observed block per chain.
 */
import { Contract, JsonRpcProvider, isAddress } from 'ethers';
import { getSortedEndpointsForChain } from './rpc-fallback';
import { GITHUB_REAL_ADDRESSES } from '../data/github-unified6-data';

export type EvmChainId = 1 | 10 | 56 | 137 | 42161 | 8453;

export interface EvmWatchTarget {
  addressId: string;
  address: string;
  label: string;
  network: string;
  addressEvidence: 'IMPORTED_REGISTRY_UNVERIFIED' | 'AUTHENTICATED_USER_WALLET_RECORD' | 'USER_WALLET_AND_IMPORTED_REGISTRY' | 'USER_SUBMITTED_PUBLIC_ADDRESS_UNVERIFIED';
}

export interface EvmWatchToken {
  chainId: EvmChainId;
  address: string;
  symbol: string;
}

export interface EvmBalanceObservation {
  chainId: EvmChainId;
  chainName: string;
  addressId: string;
  address: string;
  asset: string;
  contractAddress: string | null;
  decimals: number;
  rawAmount: string;
  formattedAmount: string;
  blockNumber: number;
  blockHash: string;
  blockTimestamp: number;
  providerObservedAt: string; // server-side observation time, not a provider-supplied timestamp
  evidence: 'RPC_READ_AT_BLOCK';
  addressEvidence: EvmWatchTarget['addressEvidence'];
}

export interface EvmChainScanResult {
  chainId: EvmChainId;
  chainName: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED' | 'NOT_CONFIGURED';
  observations: EvmBalanceObservation[];
  errors: Array<{ addressId?: string; asset?: string; code: string; message: string }>;
}

const CHAINS: Record<EvmChainId, { name: string; rpcEnv: string; nativeSymbol: string; fallbackName: string }> = {
  1: { name: 'Ethereum', rpcEnv: 'EVM_RPC_URL_1', nativeSymbol: 'ETH', fallbackName: 'Ethereum' },
  10: { name: 'Optimism', rpcEnv: 'EVM_RPC_URL_10', nativeSymbol: 'ETH', fallbackName: 'Optimism' },
  42161: { name: 'Arbitrum One', rpcEnv: 'EVM_RPC_URL_42161', nativeSymbol: 'ETH', fallbackName: 'Arbitrum' },
  8453: { name: 'Base', rpcEnv: 'EVM_RPC_URL_8453', nativeSymbol: 'ETH', fallbackName: 'Base' },
  137: { name: 'Polygon', rpcEnv: 'EVM_RPC_URL_137', nativeSymbol: 'POL', fallbackName: 'Polygon' },
  56: { name: 'BNB Smart Chain', rpcEnv: 'EVM_RPC_URL_56', nativeSymbol: 'BNB', fallbackName: 'BNB' },
};

const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
];

function evmAddress(id: string): string | undefined {
  const entry = GITHUB_REAL_ADDRESSES.find((item) => item.id === id);
  return entry && isAddress(entry.address) ? entry.address : undefined;
}

/** Build network-specific watch jobs; the same address is deliberately repeated per chain. */
export function buildEvmWatchTargets(): Record<EvmChainId, EvmWatchTarget[]> {
  const definitions: Array<{ chainId: EvmChainId; id: string }> = [
    { chainId: 1, id: 'addr-evm-marshall' },
    { chainId: 10, id: 'addr-op-reserve' },
    { chainId: 42161, id: 'addr-arb-reserve' },
    { chainId: 1, id: 'addr-evm-permanent' },
    { chainId: 8453, id: 'addr-base-vault' },
  ];

  const result = {} as Record<EvmChainId, EvmWatchTarget[]>;
  for (const chainId of Object.keys(CHAINS).map(Number) as EvmChainId[]) {
    result[chainId] = definitions
      .filter((item) => item.chainId === chainId)
      .flatMap(({ id }) => {
        const entry = GITHUB_REAL_ADDRESSES.find((item) => item.id === id);
        const address = evmAddress(id);
        return entry && address ? [{
          addressId: id,
          address,
          label: entry.label,
          network: CHAINS[chainId].name,
          addressEvidence: 'IMPORTED_REGISTRY_UNVERIFIED' as const,
        }] : [];
      });
  }
  return result;
}

// Canonical Ethereum USDC proxy contract. This is the address users call for
// ERC-20 balances/transfers; its implementation contract is not a second token.
const BUILT_IN_EVM_WATCH_TOKENS: EvmWatchToken[] = [
  {
    chainId: 1,
    address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    symbol: 'USDC',
  },
];

/**
 * Combine audited built-in token contracts with deployment-configured additions.
 * Environment entries with the same chain/address override the built-in symbol;
 * duplicate contracts are never scanned twice.
 */
export function loadTokenConfig(): EvmWatchToken[] {
  const configured = process.env.EVM_WATCH_TOKENS_JSON;
  const parsed: unknown = configured ? JSON.parse(configured) : [];
  if (!Array.isArray(parsed)) throw new Error('EVM_WATCH_TOKENS_JSON must be a JSON array');

  const tokens = new Map<string, EvmWatchToken>();
  for (const item of BUILT_IN_EVM_WATCH_TOKENS) {
    tokens.set(item.chainId + ':' + item.address.toLowerCase(), item);
  }
  for (const item of parsed) {
    const chainId = Number(item?.chainId) as EvmChainId;
    if (!(chainId in CHAINS) || !isAddress(String(item?.address || '')) ||
        typeof item?.symbol !== 'string' || !/^[A-Z0-9._-]{2,20}$/.test(item.symbol)) {
      throw new Error('Invalid EVM token entry; expected supported chainId, contract address, and uppercase symbol');
    }
    const token = { chainId, address: String(item.address), symbol: item.symbol };
    tokens.set(chainId + ':' + token.address.toLowerCase(), token);
  }
  return [...tokens.values()];
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(1, limit), items.length);
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  }));
  return results;
}

function formatUnits(raw: bigint, decimals: number): string {
  const base = 10n ** BigInt(decimals);
  const whole = raw / base;
  const fraction = (raw % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return fraction ? whole.toString() + '.' + fraction : whole.toString();
}

/**
 * Scans all supported imported watch addresses. RPC URLs are deployment secrets/config,
 * never bundled into client code. Missing or failed RPCs remain explicit and never imply 0.
 */
export function buildEvmWatchTargetsFromUserWallets(wallets: Array<{ id?: string; publicAddressEthereum?: string; public_address_ethereum?: string; assetSymbol?: string; asset_symbol?: string }>): Record<EvmChainId, EvmWatchTarget[]> {
  const unique = new Map<string, EvmWatchTarget>();
  for (const wallet of wallets) {
    const address = String(wallet?.publicAddressEthereum || wallet?.public_address_ethereum || '').trim();
    if (!isAddress(address)) continue;
    const addressId = String(wallet.id || '').trim();
    if (!addressId) continue;
    const isPublicWatchAddress = addressId.startsWith('watch-')
      || String(wallet.assetSymbol || wallet.asset_symbol || '').toUpperCase().startsWith('WATCH_');
    const key = address.toLowerCase();
    const target: EvmWatchTarget = {
      addressId,
      address,
      label: isPublicWatchAddress ? 'User-submitted public watch address' : 'Authenticated user wallet record',
      network: 'EVM address; chain-specific balance queried separately',
      addressEvidence: isPublicWatchAddress ? 'USER_SUBMITTED_PUBLIC_ADDRESS_UNVERIFIED' : 'AUTHENTICATED_USER_WALLET_RECORD',
    };
    const previous = unique.get(key);
    // If any row for this address is a public watch target, keep that provenance
    // regardless of row order; a duplicate wallet row must not upgrade it.
    if (!previous || (isPublicWatchAddress && previous.addressEvidence !== 'USER_SUBMITTED_PUBLIC_ADDRESS_UNVERIFIED')) {
      unique.set(key, target);
    }
  }
  const result = {} as Record<EvmChainId, EvmWatchTarget[]>;
  for (const chainId of Object.keys(CHAINS).map(Number) as EvmChainId[]) {
    result[chainId] = [...unique.values()];
  }
  return result;
}

/**
 * Merge U6 imported candidates with authenticated user wallet records.
 * Duplicate addresses are queried once per chain while retaining provenance.
 */
export function mergeEvmWatchTargets(
  imported: Record<EvmChainId, EvmWatchTarget[]>,
  user: Record<EvmChainId, EvmWatchTarget[]>
): Record<EvmChainId, EvmWatchTarget[]> {
  const merged = {} as Record<EvmChainId, EvmWatchTarget[]>;
  for (const chainId of Object.keys(CHAINS).map(Number) as EvmChainId[]) {
    const byAddress = new Map<string, EvmWatchTarget>();
    for (const target of [...(imported[chainId] || []), ...(user[chainId] || [])]) {
      const key = target.address.toLowerCase();
      const previous = byAddress.get(key);
      if (!previous) {
        byAddress.set(key, { ...target });
      } else if (previous.addressEvidence !== target.addressEvidence) {
        const hasUnverifiedUserWatch = previous.addressEvidence === 'USER_SUBMITTED_PUBLIC_ADDRESS_UNVERIFIED'
          || target.addressEvidence === 'USER_SUBMITTED_PUBLIC_ADDRESS_UNVERIFIED';
        const unverifiedWatchTarget = target.addressEvidence === 'USER_SUBMITTED_PUBLIC_ADDRESS_UNVERIFIED'
          ? target
          : previous;
        byAddress.set(key, {
          ...previous,
          addressId: hasUnverifiedUserWatch
            ? unverifiedWatchTarget.addressId
            : target.addressEvidence === 'AUTHENTICATED_USER_WALLET_RECORD' ? target.addressId : previous.addressId,
          label: [previous.label, target.label].join(' + '),
          addressEvidence: hasUnverifiedUserWatch
            ? 'USER_SUBMITTED_PUBLIC_ADDRESS_UNVERIFIED'
            : 'USER_WALLET_AND_IMPORTED_REGISTRY'
        });
      }
    }
    merged[chainId] = [...byAddress.values()];
  }
  return merged;
}

export async function scanConfiguredEvmWatchlist(targets: Record<EvmChainId, EvmWatchTarget[]> = buildEvmWatchTargets()): Promise<EvmChainScanResult[]> {
  const tokens = loadTokenConfig();

  return Promise.all((Object.keys(CHAINS).map(Number) as EvmChainId[]).map(async (chainId) => {
    const chain = CHAINS[chainId];
    const rpcUrl = process.env[chain.rpcEnv] || getSortedEndpointsForChain(chain.fallbackName)[0];
    const chainTargets = targets[chainId];
    if (chainTargets.length === 0) {
      return { chainId, chainName: chain.name, status: 'NOT_CONFIGURED' as const, observations: [], errors: [{ code: 'NO_WATCH_TARGETS', message: 'No authenticated wallet record has an EVM address for this scan' }] };
    }
    if (!rpcUrl) {
      return {
        chainId, chainName: chain.name, status: 'NOT_CONFIGURED' as const,
        observations: [],
        errors: [{ code: 'RPC_NOT_CONFIGURED', message: chain.rpcEnv + ' and public RPC fallback are unavailable' }],
      };
    }

    let provider: JsonRpcProvider | undefined;
    const observations: EvmBalanceObservation[] = [];
    const errors: EvmChainScanResult['errors'] = [];
    try {
      provider = new JsonRpcProvider(rpcUrl, undefined, { staticNetwork: false });
      const network = await provider.getNetwork();
      if (Number(network.chainId) !== chainId) {
        throw new Error('RPC_CHAIN_ID_MISMATCH: expected ' + chainId + ', received ' + network.chainId);
      }
      const blockNumber = await provider.getBlockNumber();
      const block = await provider.getBlock(blockNumber);
      if (!block?.hash) throw new Error('BLOCK_METADATA_UNAVAILABLE');
      const observedAt = new Date().toISOString();
      const discoveredTokens: EvmWatchToken[] = [];
      // Alchemy's indexed method discovers ERC-20 holdings that are not present
      // in the static token allowlist. Balance reads below are re-queried at the
      // pinned block using standard ERC-20 methods.
      for (const target of chainTargets) {
        try {
          const indexed = await provider.send('alchemy_getTokenBalances', [target.address, 'erc20']);
          const rows = Array.isArray(indexed?.tokenBalances) ? indexed.tokenBalances : [];
          const metadataTokens = await mapWithConcurrency(rows, 6, async (row) => {
            const contractAddress = String(row?.contractAddress || '');
            const raw = String(row?.tokenBalance || '0x0');
            if (!isAddress(contractAddress) || !/^0x[0-9a-f]+$/i.test(raw) || BigInt(raw) === 0n) return null;
            try {
              const metadata = await provider!.send('alchemy_getTokenMetadata', [contractAddress]);
              const symbol = String(metadata?.symbol || ('TOKEN_' + contractAddress.slice(2, 8))).toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, 20);
              return symbol ? { chainId, address: contractAddress, symbol } : null;
            } catch {
              return { chainId, address: contractAddress, symbol: 'TOKEN_' + contractAddress.slice(2, 8).toUpperCase() };
            }
          });
          discoveredTokens.push(...metadataTokens.filter((token): token is EvmWatchToken => token !== null));
        } catch {
          errors.push({ addressId: target.addressId, code: 'INDEXED_TOKEN_DISCOVERY_UNAVAILABLE', message: 'This RPC does not expose Alchemy indexed token discovery; only configured token contracts can be scanned' });
        }
      }
      const tokensForChain = [
        ...tokens.filter((item) => item.chainId === chainId),
        ...discoveredTokens
      ].filter((token, index, all) =>
        all.findIndex((candidate) => candidate.address.toLowerCase() === token.address.toLowerCase()) === index
      );

      for (const target of chainTargets) {
        try {
          const raw = await provider.getBalance(target.address, blockNumber);
          observations.push({
            chainId, chainName: chain.name, addressId: target.addressId, address: target.address,
            asset: chain.nativeSymbol, contractAddress: null, decimals: 18, rawAmount: raw.toString(),
            formattedAmount: formatUnits(raw, 18), blockNumber, blockHash: block.hash,
            blockTimestamp: block.timestamp, providerObservedAt: observedAt, evidence: 'RPC_READ_AT_BLOCK',
            addressEvidence: target.addressEvidence,
          });
        } catch {
          errors.push({ addressId: target.addressId, asset: 'NATIVE', code: 'NATIVE_BALANCE_READ_FAILED', message: 'RPC read failed; consult protected server diagnostics' });
        }
      }

      const tokenTargets = tokensForChain.flatMap((token) =>
        chainTargets.map((target) => ({ token, target }))
      );
      await mapWithConcurrency(tokenTargets, 8, async ({ token, target }) => {
        try {
          const contract = new Contract(token.address, ERC20_ABI, provider);
          const [raw, decimalsRaw] = await Promise.all([
            contract.balanceOf(target.address, { blockTag: blockNumber }),
            contract.decimals({ blockTag: blockNumber }),
          ]);
          const decimals = Number(decimalsRaw);
          if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) throw new Error('INVALID_TOKEN_DECIMALS');
          const amount = BigInt(raw.toString());
          if (amount === 0n) return null;
          observations.push({
            chainId, chainName: chain.name, addressId: target.addressId, address: target.address,
            asset: token.symbol, contractAddress: token.address, decimals,
            rawAmount: amount.toString(), formattedAmount: formatUnits(amount, decimals),
            blockNumber, blockHash: block.hash, blockTimestamp: block.timestamp,
            providerObservedAt: observedAt, evidence: 'RPC_READ_AT_BLOCK',
            addressEvidence: target.addressEvidence,
          });
        } catch {
          errors.push({ addressId: target.addressId, asset: token.symbol, code: 'TOKEN_BALANCE_READ_FAILED', message: 'RPC read failed; consult protected server diagnostics' });
        }
        return null;
      });

      // Re-read the same height after all calls; discard if a reorg or provider inconsistency occurred.
      const finalBlock = await provider.getBlock(blockNumber).catch(() => null);
      if (!finalBlock?.hash || finalBlock.hash.toLowerCase() !== block.hash.toLowerCase()) {
        errors.push({ code: 'BLOCK_HASH_CHANGED_OR_UNAVAILABLE', message: 'Block consistency could not be confirmed after reads; observations were discarded' });
        observations.splice(0, observations.length);
      }
    } catch {
      errors.push({ code: 'CHAIN_SCAN_FAILED', message: 'RPC scan failed; consult protected server diagnostics' });
    } finally {
      try { await provider?.destroy(); } catch { /* preserve scan result if cleanup fails */ }
    }

    const status = errors.length === 0 && observations.length > 0
      ? 'SUCCESS' as const
      : observations.length > 0 ? 'PARTIAL' as const : 'FAILED' as const;
    return { chainId, chainName: chain.name, status, observations, errors };
  }));
}
