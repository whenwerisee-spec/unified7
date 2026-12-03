/**
 * UNIFIED7 read-only asset observation registry.
 *
 * Ledger rows and on-chain observations are intentionally kept as separate
 * sources. This module never adds them together, asserts ownership, or asserts
 * that an observed balance is spendable.
 */
import type { EvmChainScanResult } from './multi-chain-watch-sync';
import type { BitcoinUtxoAuditResult } from './bitcoin-utxo-audit';
import type { SolanaWalletScan } from './solana-wallet-scan';

export type AssetSource = 'INTERNAL_LEDGER' | 'ONCHAIN_RPC' | 'IMPORTED_REGISTRY' | 'PROVIDER_API';
export type AssetSpendability = 'NOT_ASSERTED';

export interface UnifiedAssetObservation {
  id: string;
  source: AssetSource;
  network: string;
  chainId: number | null;
  walletRecordId: string | null;
  address: string | null;
  symbol: string;
  contractAddress: string | null;
  decimals: number | null;
  amount: string;
  observedAt: string;
  blockNumber: number | null;
  blockHash: string | null;
  evidence: string;
  addressEvidence: string;
  spendability: AssetSpendability;
}

export interface UnifiedAssetSnapshot {
  generatedAt: string;
  observations: UnifiedAssetObservation[];
  networks: Array<{ network: string; status: string; observationCount: number; errors: number }>;
  sourceCounts: Record<AssetSource, number>;
  valuation: { status: 'UNAVAILABLE'; currency: 'USD'; total: null };
  ownership: 'NOT_ASSERTED';
  spendability: 'NOT_ASSERTED';
}

function stableId(parts: Array<string | number | null>): string {
  return parts.map((part) => String(part ?? '')).join(':').toLowerCase();
}

/** Build a unified inventory without conflating internal ledger entries with chain balances. */
export function buildUnifiedAssetSnapshot(
  ledgerWallets: Array<Record<string, unknown>>,
  scans: EvmChainScanResult[],
  bitcoinAudits: Array<{ walletRecordId: string; audit: BitcoinUtxoAuditResult }> = [],
  solanaScans: SolanaWalletScan[] = [],
  providerBalances: Array<{ provider: string; profileType: string; currency: string; amount: number; providerAccountRef?: string; observedAt?: string }> = [],
  generatedAt = new Date().toISOString()
): UnifiedAssetSnapshot {
  const observations: UnifiedAssetObservation[] = [];
  const seen = new Set<string>();
  const watchOnlyWalletIds = new Set(ledgerWallets
    .filter((wallet) => String(wallet.assetSymbol ?? wallet.asset_symbol ?? '').trim().toUpperCase().startsWith('WATCH_'))
    .map((wallet) => String(wallet.id ?? ''))
    .filter(Boolean));
  const addressEvidenceForWallet = (walletRecordId: string): string =>
    watchOnlyWalletIds.has(walletRecordId)
      ? 'USER_SUBMITTED_PUBLIC_ADDRESS_UNVERIFIED'
      : 'AUTHENTICATED_USER_WALLET_RECORD';

  for (const wallet of ledgerWallets) {
    const symbol = String(wallet.assetSymbol ?? wallet.asset_symbol ?? '').trim().toUpperCase();
    if (symbol.startsWith('WATCH_')) continue; // Watch targets are not financial ledger assets.
    const amount = String(wallet.balance ?? '0');
    const walletRecordId = String(wallet.id ?? '');
    if (!symbol || !walletRecordId || !/^-?\d+(\.\d+)?$/.test(amount)) continue;
    const id = stableId(['ledger', walletRecordId, symbol]);
    if (seen.has(id)) continue;
    seen.add(id);
    observations.push({
      id, source: 'INTERNAL_LEDGER', network: 'Internal ledger', chainId: null,
      walletRecordId, address: null, symbol, contractAddress: null, decimals: null,
      amount, observedAt: generatedAt, blockNumber: null, blockHash: null,
      evidence: 'INTERNAL_LEDGER_RECORD', addressEvidence: 'NOT_APPLICABLE',
      spendability: 'NOT_ASSERTED'
    });
  }

  for (const scan of scans) {
    for (const item of scan.observations) {
      const id = stableId(['chain', item.chainId, item.address.toLowerCase(), item.contractAddress || 'native']);
      if (seen.has(id)) continue;
      seen.add(id);
      observations.push({
        id, source: 'ONCHAIN_RPC', network: item.chainName, chainId: item.chainId,
        walletRecordId: item.addressId, address: item.address, symbol: item.asset,
        contractAddress: item.contractAddress, decimals: item.decimals,
        amount: item.formattedAmount, observedAt: item.providerObservedAt,
        blockNumber: item.blockNumber, blockHash: item.blockHash,
        evidence: item.evidence, addressEvidence: item.addressEvidence,
        spendability: 'NOT_ASSERTED'
      });
    }
  }

  for (const { walletRecordId, audit } of bitcoinAudits) {
    if (audit.status === 'UNVERIFIED' || audit.confirmedBalanceSats === null) continue;
    const id = stableId(['bitcoin', audit.network, audit.address.toLowerCase()]);
    if (seen.has(id)) continue;
    seen.add(id);
    observations.push({
      id, source: 'ONCHAIN_RPC', network: 'Bitcoin ' + audit.network, chainId: null,
      walletRecordId, address: audit.address, symbol: 'BTC', contractAddress: null, decimals: 8,
      amount: (audit.confirmedBalanceSats / 100_000_000).toFixed(8), observedAt: audit.checkedAt,
      blockNumber: audit.tipHeight, blockHash: audit.tipHash,
      evidence: 'MEMPOOL_ESPLORA_CONFIRMED_UTXO_AUDIT:' + audit.status,
      addressEvidence: addressEvidenceForWallet(walletRecordId), spendability: 'NOT_ASSERTED'
    });
  }

  for (const scan of solanaScans) {
    for (const item of scan.observations) {
      const id = stableId(['solana', item.address.toLowerCase(), item.mint || 'native']);
      if (seen.has(id)) continue;
      seen.add(id);
      observations.push({
        id, source: 'ONCHAIN_RPC', network: item.network, chainId: null,
        walletRecordId: item.addressId, address: item.address, symbol: item.asset,
        contractAddress: item.mint, decimals: item.decimals,
        amount: item.formattedAmount, observedAt: item.observedAt,
        blockNumber: item.slot, blockHash: null, evidence: item.evidence,
        addressEvidence: addressEvidenceForWallet(scan.addressId), spendability: 'NOT_ASSERTED'
      });
    }
  }

  for (const balance of providerBalances) {
    const currency = String(balance.currency || '').trim().toUpperCase();
    if (!currency || !Number.isFinite(balance.amount) || balance.amount < 0) continue;
    const id = stableId(['provider', balance.provider, balance.profileType, currency, balance.providerAccountRef || 'default']);
    if (seen.has(id)) continue;
    seen.add(id);
    observations.push({
      id, source: 'PROVIDER_API', network: String(balance.provider) + ' ' + String(balance.profileType),
      chainId: null, walletRecordId: null, address: null, symbol: currency,
      contractAddress: null, decimals: 2, amount: String(balance.amount),
      observedAt: balance.observedAt || generatedAt, blockNumber: null, blockHash: null,
      evidence: String(balance.provider).toUpperCase() + '_LIVE_BALANCE_API',
      addressEvidence: 'AUTHENTICATED_PROVIDER_CONNECTION', spendability: 'NOT_ASSERTED'
    });
  }

  const networks = scans.map((scan) => ({
    network: scan.chainName, status: scan.status,
    observationCount: scan.observations.length, errors: scan.errors.length
  }));

  networks.push(...solanaScans.map((scan) => ({ network: 'Solana', status: scan.status, observationCount: scan.observations.length, errors: scan.errors.length })));
  networks.push(...bitcoinAudits.map(({ audit }) => ({ network: 'Bitcoin ' + audit.network, status: audit.status, observationCount: audit.confirmedUtxoCount, errors: audit.errors.length })));
  networks.push(...[...new Set(providerBalances.map((balance) => String(balance.provider) + ' ' + String(balance.profileType)))].map((network) => ({ network, status: 'LIVE_PROVIDER_RESPONSE', observationCount: providerBalances.filter((balance) => String(balance.provider) + ' ' + String(balance.profileType) === network).length, errors: 0 })));

  return {
    generatedAt, observations, networks,
    sourceCounts: {
      INTERNAL_LEDGER: observations.filter((item) => item.source === 'INTERNAL_LEDGER').length,
      ONCHAIN_RPC: observations.filter((item) => item.source === 'ONCHAIN_RPC').length,
      IMPORTED_REGISTRY: observations.filter((item) => item.source === 'IMPORTED_REGISTRY').length,
      PROVIDER_API: observations.filter((item) => item.source === 'PROVIDER_API').length
    },
    valuation: { status: 'UNAVAILABLE', currency: 'USD', total: null },
    ownership: 'NOT_ASSERTED',
    spendability: 'NOT_ASSERTED'
  };
}
