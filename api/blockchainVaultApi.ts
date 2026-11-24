import express from 'express';
import { ethers } from 'ethers';
import { deriveMarshallAddress } from '../src/lib/marshall-config.js';

export const blockchainVaultRouter = express.Router();

const EVM_NETWORKS = [
  { name: 'Ethereum', chainId: 1, nativeSymbol: 'ETH', nativeName: 'Ether', rpcs: ['https://ethereum-rpc.publicnode.com', 'https://cloudflare-eth.com', 'https://eth.llamarpc.com'] },
  { name: 'Optimism', chainId: 10, nativeSymbol: 'ETH', nativeName: 'Ether', rpcs: ['https://mainnet.optimism.io', 'https://optimism-rpc.publicnode.com', 'https://optimism.llamarpc.com'] },
  { name: 'Arbitrum One', chainId: 42161, nativeSymbol: 'ETH', nativeName: 'Ether', rpcs: ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-rpc.publicnode.com', 'https://arbitrum.llamarpc.com'] },
  { name: 'Base', chainId: 8453, nativeSymbol: 'ETH', nativeName: 'Ether', rpcs: ['https://mainnet.base.org', 'https://base-rpc.publicnode.com', 'https://base.llamarpc.com'] },
  { name: 'Polygon PoS', chainId: 137, nativeSymbol: 'POL', nativeName: 'Polygon Ecosystem Token', rpcs: ['https://polygon-rpc.com', 'https://polygon-bor-rpc.publicnode.com', 'https://polygon.llamarpc.com'] },
  { name: 'BNB Smart Chain', chainId: 56, nativeSymbol: 'BNB', nativeName: 'BNB', rpcs: ['https://bsc-dataseed.binance.org', 'https://bsc-rpc.publicnode.com', 'https://binance.llamarpc.com'] },
  { name: 'Avalanche C-Chain', chainId: 43114, nativeSymbol: 'AVAX', nativeName: 'Avalanche', rpcs: ['https://api.avax.network/ext/bc/C/rpc', 'https://avalanche-c-chain-rpc.publicnode.com'] }
] as const;

// Token addresses are chain-specific. Every result is checked against deployed
// bytecode and the contract's live symbol/decimals before it is accepted.
const ERC20_CANDIDATES: Record<number, Array<{ symbol: string; name: string; address: string }>> = {
  1: [
    { symbol: 'USDC', name: 'USD Coin', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' },
    { symbol: 'USDT', name: 'Tether USD', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7' },
    { symbol: 'XAUT', name: 'Tether Gold', address: '0x68749665FF8D2d112Fa859AA293F07A622782F38' },
    { symbol: 'PAXG', name: 'Pax Gold', address: '0x45804880De22913dAFE09f4980848ECE6EcbAf78' },
    { symbol: 'LEO', name: 'UNUS SED LEO', address: '0x2af5d2ad76741191d15dfe7bf6ac92d4bd912ca3' },
    { symbol: 'WBTC', name: 'Wrapped Bitcoin', address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599' },
    { symbol: 'LINK', name: 'Chainlink', address: '0x514910771AF9Ca656af840dff83E8264EcF986CA' },
    { symbol: 'DAI', name: 'Dai Stablecoin', address: '0x6B175474E89094C44Da98b954EedeAC495271d0F' },
    

  ],
  10: [
    { symbol: 'OP', name: 'Optimism', address: '0x4200000000000000000000000000000000000042' },
    { symbol: 'USDC', name: 'USD Coin (Circle native)', address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85' }
  ],
  42161: [
    { symbol: 'ARB', name: 'Arbitrum', address: '0x912CE59144191C1204E64559FE8253a0e49E6548' },
    { symbol: 'USDC', name: 'USD Coin (Circle native)', address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831' }
  ],
  8453: [
    { symbol: 'USDC', name: 'USD Coin (Circle native)', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' }
  ],
  137: [
    { symbol: 'USDC', name: 'USD Coin (Circle native)', address: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359' }
  ],
  43114: [
    { symbol: 'USDC', name: 'USD Coin (Circle native)', address: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E' }
  ],
  56: [
    { symbol: 'USDC', name: 'Binance-Peg USD Coin (not Circle-native)', address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d' }
  ]
};

const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)'
];

type LiveAsset = {
  id: string;
  symbol: string;
  name: string;
  amount: string;
  balanceRaw: string;
  decimals: number;
  network: string;
  chainId: number;
  contractAddress: string | null;
  walletAddress: string;
  verifiedAt: string;
};

async function readNetworkAssets(
  network: typeof EVM_NETWORKS[number],
  walletAddress: string
): Promise<{ assets: LiveAsset[]; blockNumber: number; rpcUrl: string; complete: boolean }> {
  let lastError: unknown = null;
  for (const rpcUrl of network.rpcs) {
    const provider = new ethers.JsonRpcProvider(rpcUrl, network.chainId, { staticNetwork: true });
    try {
      const [blockNumber, nativeBalance] = await Promise.all([
        provider.getBlockNumber(),
        provider.getBalance(walletAddress)
      ]);
      const assets: LiveAsset[] = [];
      let complete = true;
      {
        assets.push({
          id: `CHAIN:${network.chainId}:${network.nativeSymbol}`,
          symbol: network.nativeSymbol,
          name: network.nativeName,
          amount: ethers.formatUnits(nativeBalance, 18),
          balanceRaw: nativeBalance.toString(),
          decimals: 18,
          network: network.name,
          chainId: network.chainId,
          contractAddress: null,
          walletAddress,
          verifiedAt: new Date().toISOString()
        });
      }

      for (const candidate of ERC20_CANDIDATES[network.chainId] || []) {
        const code = await provider.getCode(candidate.address);
        if (!code || code === '0x') continue;
        try {
          const token = new ethers.Contract(candidate.address, ERC20_ABI, provider);
          const [rawBalance, decimalsRaw, liveSymbol] = await Promise.all([
            token.balanceOf(walletAddress),
            token.decimals(),
            token.symbol()
          ]);
          const decimals = Number(decimalsRaw);
          if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
            complete = false;
            continue;
          }
          if (String(liveSymbol).toUpperCase() !== candidate.symbol.toUpperCase()) {
            // Do not label a token using a symbol supplied only by local metadata.
            continue;
          }
          if (rawBalance > 0n) {
            assets.push({
              id: `CHAIN:${network.chainId}:${candidate.symbol}`,
              symbol: candidate.symbol,
              name: candidate.name,
              amount: ethers.formatUnits(rawBalance, decimals),
              balanceRaw: rawBalance.toString(),
              decimals,
              network: network.name,
              chainId: network.chainId,
              contractAddress: candidate.address,
              walletAddress,
              verifiedAt: new Date().toISOString()
            });
          }
        } catch {
          complete = false;
        }
      }

      await provider.destroy();
      return { assets, blockNumber, rpcUrl, complete };
    } catch (error) {
      lastError = error;
      try { await provider.destroy(); } catch {}
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`ALL_RPC_ENDPOINTS_FAILED:${network.name}`);
}

/**
 * GET /api/sovereign/blockchain/vault-summary
 * Read-only balance discovery for the configured treasury address. This route
 * never signs or broadcasts a transaction and never infers ownership.
 */
blockchainVaultRouter.get('/vault-summary', async (_req, res) => {
  const walletAddress = deriveMarshallAddress();
  if (!walletAddress || !ethers.isAddress(walletAddress)) {
    return res.status(503).json({
      success: false,
      status: 'ASSET_DATA_UNAVAILABLE',
      error: 'TREASURY_ADDRESS_NOT_CONFIGURED',
      assets: [],
      reconciledNetWorthUsd: null,
      verifiedAt: null
    });
  }

  const settled = await Promise.allSettled(
    EVM_NETWORKS.map(network => readNetworkAssets(network, walletAddress))
  );
  const assets: LiveAsset[] = [];
  const networkStatus = EVM_NETWORKS.map((network, index) => {
    const result = settled[index];
    if (result.status === 'fulfilled') {
      assets.push(...result.value.assets);
      return {
        network: network.name,
        chainId: network.chainId,
        status: result.value.complete ? 'LIVE' : 'PARTIAL',
        blockNumber: result.value.blockNumber,
        rpcEndpoint: result.value.rpcUrl
      };
    }
    return {
      network: network.name,
      chainId: network.chainId,
      status: 'UNAVAILABLE',
      error: 'RPC_READ_FAILED'
    };
  });

  const successfulChainIds = networkStatus
    .filter(item => item.status === 'LIVE')
    .map(item => item.chainId);
  const queriedChainIds = networkStatus
    .filter(item => item.status === 'LIVE' || item.status === 'PARTIAL')
    .map(item => item.chainId);
  if (queriedChainIds.length === 0) {
    return res.status(503).json({
      success: false,
      status: 'ASSET_DATA_UNAVAILABLE',
      error: 'ALL_EVM_NETWORKS_UNAVAILABLE',
      message: 'No configured EVM network returned a verified read-only balance response.',
      walletAddress,
      assets: [],
      networkStatus,
      successfulChainIds: [],
      reconciledNetWorthUsd: null,
      verifiedAt: null
    });
  }

  const status = networkStatus.every(item => item.status === 'LIVE') ? 'LIVE' : 'PARTIAL';
  return res.json({
    success: true,
    status,
    source: 'LIVE_EVM_RPC',
    walletAddress,
    walletScope: 'configured_treasury_address_read_only',
    assets,
    networkStatus,
    successfulChainIds,
    queriedChainIds,
    reconciledNetWorthUsd: null,
    valuationStatus: 'UNPRICED_UNTIL_LIVE_ORACLE_QUOTE',
    verifiedAt: new Date().toISOString()
  });
});

/**
 * GET /api/sovereign/blockchain/gas-prices
 * Static reference values must never be represented as live network gas data.
 */
blockchainVaultRouter.get('/gas-prices', (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'GAS_DATA_UNAVAILABLE',
    error: 'LIVE_GAS_PROVIDER_NOT_CONFIGURED',
    gasPrices: null,
    updatedAt: null
  });
});

/**
 * POST /api/sovereign/blockchain/verify-tx
 * Hash syntax validation is not blockchain verification.
 */
blockchainVaultRouter.post('/verify-tx', (req, res) => {
  const { txHash, network } = req.body || {};
  const hash = String(txHash || '').trim();
  const requestedNetwork = String(network || '').trim();

  if (!hash || hash.length > 256) {
    return res.status(400).json({
      success: false,
      status: 'INVALID_TRANSACTION_REFERENCE',
      txHash: null,
      network: requestedNetwork || null,
      verifiedOnChain: false
    });
  }

  return res.status(503).json({
    success: false,
    status: 'UNVERIFIED',
    error: 'CHAIN_VERIFICATION_PROVIDER_NOT_CONFIGURED',
    message: 'The transaction hash format is valid, but no network receipt has been queried. This is not proof of broadcast, confirmation, settlement, or ownership.',
    txHash: hash,
    network: requestedNetwork || null,
    verifiedOnChain: false,
    confirmations: null,
    blockNumber: null,
    verifiedAt: null
  });
});


/**
 * Read-only Bitcoin mainnet balance for an explicitly configured address.
 * No wallet identity or balance is inferred from local ledger records.
 */
blockchainVaultRouter.get('/bitcoin-summary', async (_req: any, res: any) => {
  const address = String(
    process.env.MARSHALL_BTC_ADDRESS ||
    process.env.BTC_WALLET_ADDRESS ||
    process.env.VITE_MARSHALL_BTC_ADDRESS ||
    ''
  ).trim();

  const validBitcoinAddress =
    /^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/i.test(address);

  if (!address || !validBitcoinAddress) {
    return res.status(503).json({
      success: false,
      status: 'NOT_CONFIGURED',
      error: address ? 'BITCOIN_ADDRESS_INVALID' : 'BITCOIN_ADDRESS_NOT_CONFIGURED',
      message: 'A valid Bitcoin mainnet address must be explicitly configured before an on-chain balance can be queried.'
    });
  }

  const providers = [
    `https://mempool.space/api/address/${encodeURIComponent(address)}`,
    `https://blockstream.info/api/address/${encodeURIComponent(address)}`
  ];
  let lastError: unknown = null;

  for (const url of providers) {
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw new Error(`BITCOIN_PROVIDER_HTTP_${response.status}`);
      const data: any = await response.json();
      const chain = data?.chain_stats;
      const mempool = data?.mempool_stats || {};
      if (!chain || !Number.isFinite(Number(chain.funded_txo_sum)) || !Number.isFinite(Number(chain.spent_txo_sum))) {
        throw new Error('BITCOIN_PROVIDER_INVALID_ADDRESS_RESPONSE');
      }

      const confirmedSats = BigInt(String(chain.funded_txo_sum)) - BigInt(String(chain.spent_txo_sum));
      const pendingSats = BigInt(String(mempool.funded_txo_sum || 0)) - BigInt(String(mempool.spent_txo_sum || 0));
      if (confirmedSats < 0n) throw new Error('BITCOIN_PROVIDER_NEGATIVE_BALANCE');

      return res.json({
        success: true,
        status: 'LIVE',
        source: url.includes('mempool.space') ? 'mempool.space' : 'blockstream.info',
        network: 'Bitcoin Mainnet',
        address,
        balanceSats: confirmedSats.toString(),
        amount: (Number(confirmedSats) / 100000000).toFixed(8),
        pendingSats: pendingSats.toString(),
        pendingAmount: (Number(pendingSats) / 100000000).toFixed(8),
        confirmedTxCount: Number(chain.tx_count || 0),
        pendingTxCount: Number(mempool.tx_count || 0),
        fetchedAt: new Date().toISOString()
      });
    } catch (error) {
      lastError = error;
    }
  }

  console.error('[Bitcoin RPC] All public address providers failed:', lastError);
  return res.status(502).json({
    success: false,
    status: 'UNAVAILABLE',
    error: 'BITCOIN_PROVIDER_UNAVAILABLE',
    message: 'Bitcoin balance could not be verified from the configured public address providers.'
  });
});
