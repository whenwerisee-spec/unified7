/**
 * Public blockchain address candidates for the browser UI.
 * These are imported registry entries only; they are not ownership or deposit authorization.
 * Banking identifiers, account numbers, routing details and credential-like memos stay out of client bundles.
 */
export const PUBLIC_CHAIN_ADDRESS_CANDIDATES = [
  {
    id: 'addr-evm-marshall',
    network: 'Ethereum Mainnet (EVM)',
    networkBadge: 'EVM',
    label: 'Imported EVM candidate — ownership unverified',
    address: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
    isDepositAddress: false,
    whitelisted: false,
    explorerUrl: 'https://etherscan.io/address/0x742d35Cc6634C0532925a3b844Bc454e4438f44e'
  },
  {
    id: 'addr-btc-live',
    network: 'Bitcoin Mainnet',
    networkBadge: 'BTC',
    label: 'Imported Bitcoin candidate — ownership unverified',
    address: 'bc1q8yyl8yq9np33jfxlhds6tl836rn3trl0762qsd',
    isDepositAddress: false,
    whitelisted: false,
    explorerUrl: 'https://mempool.space/address/bc1q8yyl8yq9np33jfxlhds6tl836rn3trl0762qsd'
  },
  {
    id: 'addr-op-reserve',
    network: 'Optimism Mainnet',
    networkBadge: 'OP',
    label: 'Imported Optimism candidate — ownership unverified',
    address: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
    isDepositAddress: false,
    whitelisted: false,
    explorerUrl: 'https://optimistic.etherscan.io/address/0x742d35Cc6634C0532925a3b844Bc454e4438f44e'
  },
  {
    id: 'addr-arb-reserve',
    network: 'Arbitrum One',
    networkBadge: 'ARB',
    label: 'Imported Arbitrum candidate — ownership unverified',
    address: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
    isDepositAddress: false,
    whitelisted: false,
    explorerUrl: 'https://arbiscan.io/address/0x742d35Cc6634C0532925a3b844Bc454e4438f44e'
  },
  {
    id: 'addr-sol-native',
    network: 'Solana Mainnet',
    networkBadge: 'SOL',
    label: 'Imported Solana candidate — ownership unverified',
    address: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
    isDepositAddress: false,
    whitelisted: false,
    explorerUrl: 'https://solscan.io/account/4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'
  },
  {
    id: 'addr-evm-permanent',
    network: 'Ethereum Mainnet (EVM)',
    networkBadge: 'EVM',
    label: 'Imported EVM candidate — ownership unverified',
    address: '0x9482F6B3814041a774Eb0E8858A8B885743C5f55',
    isDepositAddress: false,
    whitelisted: false,
    explorerUrl: 'https://etherscan.io/address/0x9482F6B3814041a774Eb0E8858A8B885743C5f55'
  },
  {
    id: 'addr-base-vault',
    network: 'Base Mainnet',
    networkBadge: 'BASE',
    label: 'Imported Base candidate — ownership unverified',
    address: '0x71C7656EC7ab88b098defB751B7401B5f6d1476B',
    isDepositAddress: false,
    whitelisted: false,
    explorerUrl: 'https://basescan.org/address/0x71C7656EC7ab88b098defB751B7401B5f6d1476B'
  }
];
