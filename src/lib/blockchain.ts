/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ethers } from 'ethers';
import { ChainType, ChainConfig, BlockchainTransaction } from '../types';

// Standard Base58 alphabet
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

// Self-contained Base58 encoder/decoder
export function encodeBase58(buffer: Uint8Array): string {
  const digits = [0];
  for (let i = 0; i < buffer.length; i++) {
    let carry = buffer[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let string = '';
  // deal with leading zeros
  for (let k = 0; buffer[k] === 0 && k < buffer.length - 1; k++) {
    string += BASE58_ALPHABET[0];
  }
  for (let q = digits.length - 1; q >= 0; q--) {
    string += BASE58_ALPHABET[digits[q]];
  }
  return string;
}

export function decodeBase58(string: string): Uint8Array {
  if (string.length === 0) return new Uint8Array(0);
  const bytes = [0];
  for (let i = 0; i < string.length; i++) {
    const char = string[i];
    const value = BASE58_ALPHABET.indexOf(char);
    if (value === -1) throw new Error('Invalid Base58 character');
    let carry = value;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  // leading zeros
  const zeros = [];
  for (let k = 0; string[k] === BASE58_ALPHABET[0] && k < string.length - 1; k++) {
    zeros.push(0);
  }
  return new Uint8Array([...zeros, ...bytes.reverse()]);
}

export const CHAINS: Record<ChainType, ChainConfig> = {
  Ethereum: {
    name: 'Ethereum',
    symbol: 'ETH',
    decimals: 18,
    rpcUrl: 'https://cloudflare-eth.com',
    explorerUrl: 'https://etherscan.io',
    icon: '💎',
    color: 'from-blue-600 to-indigo-700'
  },
  Polygon: {
    name: 'Polygon',
    symbol: 'POL',
    decimals: 18,
    rpcUrl: 'https://polygon-rpc.com',
    explorerUrl: 'https://polygonscan.com',
    icon: '💜',
    color: 'from-purple-600 to-indigo-800'
  },
  Base: {
    name: 'Base',
    symbol: 'ETH',
    decimals: 18,
    rpcUrl: 'https://mainnet.base.org',
    explorerUrl: 'https://basescan.org',
    icon: '🔵',
    color: 'from-blue-500 to-cyan-500'
  },
  'BNB Chain': {
    name: 'BNB Chain',
    symbol: 'BNB',
    decimals: 18,
    rpcUrl: 'https://binance.llamarpc.com',
    explorerUrl: 'https://bscscan.com',
    icon: '🟡',
    color: 'from-yellow-500 to-amber-600'
  },
  Solana: {
    name: 'Solana',
    symbol: 'SOL',
    decimals: 9,
    rpcUrl: 'https://api.mainnet-beta.solana.com',
    explorerUrl: 'https://solscan.io',
    icon: '☀️',
    color: 'from-teal-400 via-emerald-500 to-purple-600'
  },
  Bitcoin: {
    name: 'Bitcoin',
    symbol: 'BTC',
    decimals: 8,
    rpcUrl: 'https://blockstream.info/api',
    explorerUrl: 'https://blockstream.info',
    icon: '🧡',
    color: 'from-amber-500 to-orange-600'
  }
};

const CHAIN_IDS: Record<string, number> = {
  Ethereum: 1,
  Polygon: 137,
  Base: 8453,
  'BNB Chain': 56
};

const ALTERNATIVE_RPCS: Record<string, string[]> = {
  Ethereum: [
    'https://ethereum-rpc.publicnode.com',
    'https://eth.llamarpc.com',
    'https://rpc.ankr.com/eth',
    'https://cloudflare-eth.com'
  ],
  Polygon: [
    'https://polygon-bor-rpc.publicnode.com',
    'https://polygon.llamarpc.com',
    'https://rpc.ankr.com/polygon',
    'https://polygon-rpc.com'
  ],
  Base: [
    'https://mainnet.base.org',
    'https://base-rpc.publicnode.com',
    'https://base.llamarpc.com'
  ],
  'BNB Chain': [
    'https://binance.llamarpc.com',
    'https://bsc-dataseed.binance.org',
    'https://bsc-rpc.publicnode.com'
  ],
  Solana: [
    'https://api.mainnet-beta.solana.com',
    'https://solana-api.projectserum.com'
  ]
};

export function getChainRpcs(chain: ChainType): string[] {
  const rpcs = ALTERNATIVE_RPCS[chain] || (CHAINS[chain]?.rpcUrl ? [CHAINS[chain].rpcUrl] : []);
  if (chain === 'Ethereum') {
    const customRpc = (import.meta as any).env?.VITE_RPC_ETHEREUM || '';
    if (customRpc && customRpc.trim() !== '') {
      return [customRpc.trim(), ...rpcs.filter(r => r !== customRpc.trim())];
    }
  }
  return rpcs;
}

/**
 * Fetch live USD rates from CryptoCompare's free multi-price API via server proxy.
 */
export async function fetchLiveExchangeRates(): Promise<Record<string, number>> {
  try {
    const res = await fetch('/api/prices', { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      throw new Error(`PRICE_PROVIDER_HTTP_${res.status}`);
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('PRICE_PROVIDER_INVALID_CONTENT_TYPE');
    }
    const data = await res.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('PRICE_PROVIDER_INVALID_RESPONSE');
    }

    const prices: Record<string, number> = {};
    for (const [symbol, quote] of Object.entries(data as Record<string, any>)) {
      const value = Number(quote?.USD);
      if (/^[A-Z0-9]{2,12}$/.test(symbol) && Number.isFinite(value) && value > 0) {
        prices[symbol] = value;
      }
    }
    return prices;
  } catch (error) {
    if ((import.meta as any).env?.DEV) {
      console.warn('Live price provider unavailable; asset valuations remain unpriced:', error);
    }
    return {};
  }
}

/**
 * Validates any wallet address for a given blockchain.
 */
export function validateAddress(chain: ChainType, address: string): boolean {
  if (!address || address.trim() === '') return false;
  
  switch (chain) {
    case 'Ethereum':
    case 'Polygon':
    case 'Base':
    case 'BNB Chain':
      return ethers.isAddress(address);
      
    case 'Solana':
      // Solana addresses are 32-44 base58 chars
      return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
      
    case 'Bitcoin':
      // Legacy (1), P2SH (3), Segwit (bc1)
      return /^(1[a-km-zA-HJ-NP-Z1-9]{25,34}|3[a-km-zA-HJ-NP-Z1-9]{25,34}|bc1[a-zA-HJ-NP-Z0-9]{25,62})$/.test(address);
      
    default:
      return false;
  }
}

/**
 * Query real on-chain balance for any network and address.
 */
export async function getBlockchainBalance(chain: ChainType, address: string): Promise<string> {
  if (!address || !validateAddress(chain, address)) throw new Error('INVALID_BLOCKCHAIN_ADDRESS');
  const rpcs = getChainRpcs(chain);
  let lastError: unknown = null;

  if (chain === 'Ethereum' || chain === 'Polygon' || chain === 'Base' || chain === 'BNB Chain') {
    for (const rpcUrl of rpcs) {
      try {
        const provider = new ethers.JsonRpcProvider(rpcUrl, CHAIN_IDS[chain], { staticNetwork: true });
        const balance = await Promise.race([
          provider.getBalance(address),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('RPC_TIMEOUT')), 10000))
        ]);
        return ethers.formatEther(balance);
      } catch (error) { lastError = error; }
    }
    throw new Error(`BLOCKCHAIN_RPC_UNAVAILABLE:${chain}:${String(lastError || 'NO_RPC_RESPONSE')}`);
  }

  if (chain === 'Solana') {
    for (const rpcUrl of rpcs) {
      try {
        const response = await fetch(rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: [address, { commitment: 'confirmed' }] }),
          signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) throw new Error(`SOLANA_RPC_HTTP_${response.status}`);
        const data = await response.json();
        if (data?.error || !Number.isFinite(Number(data?.result?.value))) throw new Error('SOLANA_RPC_INVALID_RESPONSE');
        return (Number(data.result.value) / 1e9).toFixed(9);
      } catch (error) { lastError = error; }
    }
    throw new Error(`SOLANA_RPC_UNAVAILABLE:${String(lastError || 'NO_RPC_RESPONSE')}`);
  }

  if (chain === 'Bitcoin') {
    for (const baseUrl of ['https://mempool.space/api', 'https://blockstream.info/api']) {
      try {
        const response = await fetch(`${baseUrl}/address/${encodeURIComponent(address)}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) throw new Error(`BITCOIN_API_HTTP_${response.status}`);
        const data = await response.json();
        const funded = BigInt(String(data?.chain_stats?.funded_txo_sum));
        const spent = BigInt(String(data?.chain_stats?.spent_txo_sum));
        const satoshis = funded - spent;
        if (satoshis < 0n) throw new Error('BITCOIN_NEGATIVE_ADDRESS_BALANCE');
        return (Number(satoshis) / 1e8).toFixed(8);
      } catch (error) { lastError = error; }
    }
    throw new Error(`BITCOIN_PROVIDER_UNAVAILABLE:${String(lastError || 'NO_PROVIDER_RESPONSE')}`);
  }

  throw new Error(`UNSUPPORTED_BLOCKCHAIN:${chain}`);
}


/**
 * Fetch real transaction history for an address on-chain or through explorer APIs.
 */
export async function fetchLiveTransactions(chain: ChainType, address: string): Promise<Partial<BlockchainTransaction>[]> {
  if (!address || !validateAddress(chain, address)) return [];
  try {
    if (chain === 'Bitcoin') {
      const res = await fetch(`${CHAINS.Bitcoin.rpcUrl}/address/${address}/txs`);
      if (!res.ok) return [];
      const txs = await res.json();
      return txs.slice(0, 10).map((tx: any) => {
        // compute direction and amount
        let amountSat = 0;
        let isReceive = true;
        
        // if any input is from our address, we sent it
        const sentFromMe = tx.vin.some((input: any) => input.prevout?.scriptpubkey_address === address);
        
        if (sentFromMe) {
          isReceive = false;
          // Sum up outputs going to other addresses
          const otherOutputs = tx.vout.filter((o: any) => o.scriptpubkey_address !== address);
          amountSat = otherOutputs.reduce((acc: number, o: any) => acc + (o.value || 0), 0);
        } else {
          // Sum up outputs going to our address
          const myOutputs = tx.vout.filter((o: any) => o.scriptpubkey_address === address);
          amountSat = myOutputs.reduce((acc: number, o: any) => acc + (o.value || 0), 0);
        }
        
        return {
          txId: tx.txid,
          hash: tx.txid,
          chain: 'Bitcoin',
          type: isReceive ? 'receive' : 'send',
          fromAddress: tx.vin[0]?.prevout?.scriptpubkey_address || 'Unknown',
          toAddress: tx.vout[0]?.scriptpubkey_address || address,
          amount: (amountSat / 1e8).toFixed(6),
          status: tx.status?.confirmed ? 'confirmed' : 'pending',
          timestamp: tx.status?.block_time 
            ? new Date(tx.status.block_time * 1000).toISOString() 
            : new Date().toISOString()
        };
      });
    }

    if (chain === 'Solana') {
      const rpcs = ALTERNATIVE_RPCS.Solana;
      let signatures = [];
      for (const rpcUrl of rpcs) {
        try {
          const res = await fetch(rpcUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              method: 'getSignaturesForAddress',
              params: [address, { limit: 5 }]
            })
          });
          if (!res.ok) continue;
          const data = await res.json();
          signatures = data?.result || [];
          break;
        } catch (e) {
          console.warn(`fetchLiveTransactions Solana failed on RPC ${rpcUrl}:`, e);
        }
      }
      return signatures.map((sig: any) => ({
        txId: sig.signature,
        hash: sig.signature,
        chain: 'Solana',
        type: 'send', // Default fallback representation
        fromAddress: address,
        toAddress: 'External Destination',
        amount: '0.00',
        status: sig.err ? 'failed' : 'confirmed',
        timestamp: sig.blockTime ? new Date(sig.blockTime * 1000).toISOString() : new Date().toISOString()
      }));
    }

    // EVM: Since querying full ledger history requires custom keys (Etherscan, etc.),
    // we return standard formatted placeholders or query logs for native transfers.
    // We will provide real-time mock-free custom list based on user transactions stored in Firestore,
    // combined with on-chain polling.
    return [];
  } catch (error) {
    console.warn(`Error querying transactions for ${chain}:`, error);
    return [];
  }
}

/**
 * Estimate gas fee / network transaction fee.
 */
export async function estimateNetworkFee(chain: ChainType): Promise<{ fee: string; symbol: string }> {
  const config = CHAINS[chain];
  if (!config) throw new Error('UNSUPPORTED_BLOCKCHAIN');

  if (chain === 'Ethereum' || chain === 'Polygon' || chain === 'Base' || chain === 'BNB Chain') {
    let lastError: unknown = null;
    for (const rpcUrl of getChainRpcs(chain)) {
      try {
        const provider = new ethers.JsonRpcProvider(rpcUrl, CHAIN_IDS[chain], { staticNetwork: true });
        const feeData = await provider.getFeeData();
        const gasPrice = feeData.gasPrice || feeData.maxFeePerGas;
        if (!gasPrice) throw new Error('RPC_DID_NOT_RETURN_GAS_PRICE');
        return { fee: ethers.formatEther(gasPrice * 21000n), symbol: config.symbol };
      } catch (error) { lastError = error; }
    }
    throw new Error(`LIVE_FEE_QUOTE_UNAVAILABLE:${chain}:${String(lastError || 'NO_RPC_RESPONSE')}`);
  }

  if (chain === 'Solana') throw new Error('SOLANA_FEE_QUOTE_REQUIRES_A_COMPILED_TRANSACTION_MESSAGE');
  if (chain === 'Bitcoin') throw new Error('BITCOIN_FEE_QUOTE_REQUIRES_INPUT_COUNT_AND_TRANSACTION_SIZE');
  throw new Error('FEE_QUOTE_UNAVAILABLE');
}


/**
 * Broadcast real signed transactions on EVM chains.
 */
export async function broadcastEvmTransaction(
  chain: ChainType,
  privateKey: string,
  to: string,
  amountEther: string
): Promise<{ hash: string; confirmations: number }> {
  if (!validateAddress(chain, to)) {
    throw new Error('Invalid destination address');
  }

  const rpcs = getChainRpcs(chain);
  let lastError: any = null;

  for (const rpcUrl of rpcs) {
    try {
      const chainId = CHAIN_IDS[chain];
      const provider = new ethers.JsonRpcProvider(rpcUrl, chainId, { staticNetwork: true });
      const wallet = new ethers.Wallet(privateKey, provider);
      
      const txResponse = await wallet.sendTransaction({
        to,
        value: ethers.parseEther(amountEther)
      });
      
      return {
        hash: txResponse.hash,
        confirmations: 0
      };
    } catch (e) {
      console.warn(`Failed to broadcast transaction on RPC ${rpcUrl}:`, e);
      lastError = e;
    }
  }

  throw lastError || new Error(`Failed to broadcast transaction on all RPCs for ${chain}`);
}

/**
 * Generates seed phrase and private keys for wallets.
 */
export function generateBlockchainWallet(_chain: ChainType): {
  address: string;
  privateKey: string;
  mnemonic: string;
} {
  // Wallet generation is disabled until tested chain-specific key derivation,
  // encrypted storage, backup and recovery are implemented.
  throw new Error('SECURE_WALLET_GENERATION_NOT_CONFIGURED');
}


/**
 * Import a blockchain wallet from private key.
 */
export function importWalletFromKey(chain: ChainType, key: string): { address: string; privateKey: string } {
  const trimmedKey = key.trim();
  if (chain === 'Ethereum' || chain === 'Polygon' || chain === 'Base' || chain === 'BNB Chain') {
    try {
      const wallet = new ethers.Wallet(trimmedKey);
      return { address: wallet.address, privateKey: wallet.privateKey };
    } catch {
      throw new Error('INVALID_EVM_PRIVATE_KEY');
    }
  }
  // Never fabricate a public address unrelated to the imported private key.
  throw new Error(`PRIVATE_KEY_IMPORT_NOT_SUPPORTED_FOR_${chain.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`);
}
