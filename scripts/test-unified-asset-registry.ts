import assert from 'node:assert/strict';
import { buildUnifiedAssetSnapshot } from '../src/lib/unified-asset-registry';

const snapshot = buildUnifiedAssetSnapshot(
  [
    { id: 'ledger-eth', assetSymbol: 'ETH', balance: 3 },
    { id: 'ledger-usd', asset_symbol: 'USD', balance: '120.00' },
    { id: 'bad-row', assetSymbol: '', balance: 10 },
    { id: 'watch-user-1', assetSymbol: 'WATCH_ETHEREUM_ABC123', balance: 0, publicAddressEthereum: '0x0000000000000000000000000000000000000003' }
  ],
  [{
    chainId: 1, chainName: 'Ethereum', status: 'SUCCESS',
    observations: [{
      chainId: 1, chainName: 'Ethereum', addressId: 'wallet-a',
      address: '0x0000000000000000000000000000000000000001',
      asset: 'ETH', contractAddress: null, decimals: 18, rawAmount: '1000000000000000000',
      formattedAmount: '1', blockNumber: 123, blockHash: '0xabc', blockTimestamp: 1,
      providerObservedAt: '2026-11-26T00:00:00.000Z', evidence: 'RPC_READ_AT_BLOCK',
      addressEvidence: 'AUTHENTICATED_USER_WALLET_RECORD'
    }, {
      chainId: 1, chainName: 'Ethereum', addressId: 'u6-imported',
      address: '0x0000000000000000000000000000000000000002',
      asset: 'USDC', contractAddress: '0x0000000000000000000000000000000000000003',
      decimals: 6, rawAmount: '2500000', formattedAmount: '2.5',
      blockNumber: 123, blockHash: '0xabc', blockTimestamp: 1,
      providerObservedAt: '2026-11-26T00:00:00.000Z', evidence: 'RPC_READ_AT_BLOCK',
      addressEvidence: 'IMPORTED_REGISTRY_UNVERIFIED'
    }],
    errors: []
  }],
  [],
  [],
  [{ provider: 'Wise', profileType: 'business', currency: 'CAD', amount: 123.45, observedAt: '2026-11-26T00:00:30.000Z' }],
  '2026-11-26T00:01:00.000Z'
);

assert.equal(snapshot.sourceCounts.INTERNAL_LEDGER, 2);
assert.equal(snapshot.sourceCounts.ONCHAIN_RPC, 1);
assert.equal(snapshot.sourceCounts.IMPORTED_REGISTRY, 1);
assert.equal(snapshot.sourceCounts.PROVIDER_API, 1);
assert.equal(snapshot.observations.length, 5);
assert.equal(snapshot.valuation.status, 'UNAVAILABLE');
assert.equal(snapshot.valuation.total, null);
assert.equal(snapshot.ownership, 'NOT_ASSERTED');
assert.equal(snapshot.spendability, 'NOT_ASSERTED');
assert.notEqual(snapshot.observations[0].source, snapshot.observations[2].source);
assert.equal(snapshot.observations[3].source, 'IMPORTED_REGISTRY');
assert.equal(snapshot.observations[3].addressEvidence, 'IMPORTED_REGISTRY_UNVERIFIED');
assert.equal(snapshot.observations[4].source, 'PROVIDER_API');
assert.equal(snapshot.observations[4].symbol, 'CAD');
assert.equal(snapshot.observations[4].evidence, 'WISE_LIVE_BALANCE_API');

const watchOnlySnapshot = buildUnifiedAssetSnapshot(
  [
    { id: 'watch-btc-1', assetSymbol: 'WATCH_BITCOIN_ABC123', balance: 0, publicAddressBitcoin: 'bc1qexample' },
    { id: 'watch-sol-1', assetSymbol: 'WATCH_SOLANA_DEF456', balance: 0, publicAddressSolana: '11111111111111111111111111111111' },
  ],
  [],
  [{
    walletRecordId: 'watch-btc-1',
    audit: {
      status: 'CHAIN_CONSISTENT', network: 'mainnet', address: 'bc1qexample',
      provider: 'mempool.space Esplora', checkedAt: '2026-11-26T00:00:00.000Z',
      tipHeight: 100, tipHash: '0xblock', confirmedUtxoCount: 1,
      unconfirmedUtxoCount: 0, confirmedBalanceSats: 100000000,
      expectedLedgerSats: null, varianceSats: null, chainStatsBalanceSats: 100000000,
      utxos: [], errors: []
    } as any
  }],
  [{
    addressId: 'watch-sol-1', address: '11111111111111111111111111111111',
    status: 'SUCCESS', slot: 100, errors: [],
    observations: [{
      network: 'mainnet-beta', addressId: 'watch-sol-1',
      address: '11111111111111111111111111111111', asset: 'SOL', mint: null,
      decimals: 9, rawAmount: '1000000000', formattedAmount: '1', slot: 100,
      observedAt: '2026-11-26T00:00:00.000Z',
      evidence: 'SOLANA_JSON_RPC_NATIVE_BALANCE',
      addressEvidence: 'AUTHENTICATED_USER_WALLET_RECORD'
    }]
  } as any],
  [],
  '2026-11-26T00:01:00.000Z'
);
assert.equal(watchOnlySnapshot.observations.length, 2);
assert.ok(watchOnlySnapshot.observations.every((item) =>
  item.source === 'ONCHAIN_RPC' && item.addressEvidence === 'USER_SUBMITTED_PUBLIC_ADDRESS_UNVERIFIED'
), 'Bitcoin and Solana watch-only records must retain unverified provenance after chain scans.');

console.log('PASS: unified asset registry preserves source provenance and never merges ledger balances with chain observations.');
