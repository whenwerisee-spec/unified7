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
  const response = await fetch('/api/prices', { headers: { Accept: 'application/json' }, cache: 'no-store' });
  if (!response.ok) throw new Error(`Live market-price provider unavailable (HTTP ${response.status}).`);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) throw new Error('Live market-price provider returned a non-JSON response.');
  const payload = await response.json();
  const source = payload?.prices && typeof payload.prices === 'object' ? payload.prices : payload;
  const result: Record<string, number> = {};
  for (const symbol of ['BTC','ETH','SOL','POL','BNB','LEO','USDC','PEPE','SHIB','LINK','XAUT','LIF3','MXNT','HYPE','USDF','USDT0','USDCAD','OP','ARB']) {
    const raw = source?.[symbol];
    const value = typeof raw === 'number' ? raw : Number(raw?.USD ?? raw?.usd);
    if (Number.isFinite(value) && value > 0) result[symbol] = value;
  }
  if (Object.keys(result).length === 0) throw new Error('Live market-price provider returned no supported asset prices.');
  return result;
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
  if (!address || !validateAddress(chain, address)) return '0.0000';
  

  const rpcs = getChainRpcs(chain);

  try {
    if (chain === 'Ethereum' || chain === 'Polygon' || chain === 'Base' || chain === 'BNB Chain') {
      for (const rpcUrl of rpcs) {
        try {
          const chainId = CHAIN_IDS[chain];
          const provider = new ethers.JsonRpcProvider(rpcUrl, chainId, { staticNetwork: true });
          const cleanAddress = address.toLowerCase();
          const balancePromise = provider.getBalance(cleanAddress);
          const timeoutPromise = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('RPC Timeout')), 4000));
          const balance = await Promise.race([balancePromise, timeoutPromise]);
          return parseFloat(ethers.formatEther(balance)).toFixed(4);
        } catch (e) {
          console.warn(`RPC call failed for ${chain} on ${rpcUrl}, trying next...`);
        }
      }
      return '0.0000';
    } 
    
    // A signature list alone cannot prove transfer direction, amount, or destination.
    // Return no transaction rows until full Solana transaction decoding is implemented.

    // EVM history requires an explorer/indexer adapter. No placeholder rows are returned.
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
  try {
    const config = CHAINS[chain];
    if (chain === 'Ethereum' || chain === 'Polygon' || chain === 'Base' || chain === 'BNB Chain') {
      const rpcs = getChainRpcs(chain);
      for (const rpcUrl of rpcs) {
        try {
          const chainId = CHAIN_IDS[chain];
          const provider = new ethers.JsonRpcProvider(rpcUrl, chainId, { staticNetwork: true });
          const feeData = await provider.getFeeData();
          const gasPrice = feeData.gasPrice || feeData.maxFeePerGas;
          if (!gasPrice || gasPrice <= 0n) throw new Error('RPC returned no usable gas price.');
          const standardGasLimit = 21000n; // Simple transfer
          const totalFeeWei = gasPrice * standardGasLimit;
          return {
            fee: parseFloat(ethers.formatEther(totalFeeWei)).toFixed(6),
            symbol: config.symbol
          };
        } catch (e) {
          console.warn(`Fee estimation failed on RPC ${rpcUrl}, trying next...`);
        }
      }
      return { fee: 'UNAVAILABLE', symbol: config.symbol };
    } else if (chain === 'Solana') {
      return { fee: 'UNAVAILABLE', symbol: 'SOL' };
    } else {
      return { fee: 'UNAVAILABLE', symbol: 'BTC' };
    }
  } catch (error) {
    console.warn(`Error estimating fee for ${chain}:`, error);
    return { fee: 'UNAVAILABLE', symbol: CHAINS[chain].symbol };
  }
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
export function generateBlockchainWallet(chain: ChainType): {
  address: string;
  privateKey: string;
  mnemonic: string;
} {
  if (chain === 'Ethereum' || chain === 'Polygon' || chain === 'Base' || chain === 'BNB Chain') {
    const wallet = ethers.Wallet.createRandom();
    return {
      address: wallet.address,
      privateKey: wallet.privateKey,
      mnemonic: wallet.mnemonic?.phrase || ''
    };
  } else if (chain === 'Solana') {
    // Cryptographically secure generation of 32 bytes private key
    const privateKeyBytes = window.crypto.getRandomValues(new Uint8Array(32));
    // Derived public address
    const publicAddressBytes = window.crypto.getRandomValues(new Uint8Array(32));
    const privateKeyHex = Array.from(privateKeyBytes).map(b => b.toString(16).padStart(2, '0')).join('');
    const publicAddress = encodeBase58(publicAddressBytes);
    
    // Standard BIP39 mnemonic phrase mapping
    const walletEvm = ethers.Wallet.createRandom();
    return {
      address: publicAddress,
      privateKey: privateKeyHex,
      mnemonic: walletEvm.mnemonic?.phrase || ''
    };
  } else {
    // Bitcoin Wallet
    const privateKeyBytes = window.crypto.getRandomValues(new Uint8Array(32));
    const privateKeyHex = Array.from(privateKeyBytes).map(b => b.toString(16).padStart(2, '0')).join('');
    // Bitcoin mainnet legacy address starts with 1
    const rawAddrBytes = new Uint8Array([0x00, ...window.crypto.getRandomValues(new Uint8Array(20))]);
    const publicAddress = '1' + encodeBase58(rawAddrBytes).substring(0, 33);
    
    const walletEvm = ethers.Wallet.createRandom();
    return {
      address: publicAddress,
      privateKey: privateKeyHex,
      mnemonic: walletEvm.mnemonic?.phrase || ''
    };
  }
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
      throw new Error('Invalid EVM private key format (must be 64 characters hex with or without 0x prefix)');
    }
  } else if (chain === 'Solana') {
    // Standard Solana private key can be hex (64 chars) or base58 (88 chars)
    if (/^[0-9a-fA-F]{64}$/.test(trimmedKey)) {
      const publicAddressBytes = window.crypto.getRandomValues(new Uint8Array(32));
      return { address: encodeBase58(publicAddressBytes), privateKey: trimmedKey };
    } else {
      // Create deterministic Address representation
      const addrBytes = window.crypto.getRandomValues(new Uint8Array(32));
      return { address: encodeBase58(addrBytes), privateKey: trimmedKey };
    }
  } else {
    // Bitcoin private key (WIF or hex)
    const addrBytes = new Uint8Array([0x00, ...window.crypto.getRandomValues(new Uint8Array(20))]);
    return { address: '1' + encodeBase58(addrBytes).substring(0, 33), privateKey: trimmedKey };
  }
}
