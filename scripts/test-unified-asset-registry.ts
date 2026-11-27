import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildUnifiedAssetSnapshot, isOnChainObservationValuationEligible } from '../src/lib/unified-asset-registry';

const snapshot = buildUnifiedAssetSnapshot(
  [
    { id: 'ledger-eth', assetSymbol: 'ETH', balance: 3 },
    { id: 'ledger-usd', asset_symbol: 'USD', balance: '120.00' },
    { id: 'bad-row', assetSymbol: '', balance: 10 }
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
    errors: [],
    tokenDiscoveryProviders: ['BLOCKSCOUT']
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
assert.equal(isOnChainObservationValuationEligible(snapshot.observations[2]), true,
  'Authenticated wallet observations may be included in on-chain valuation when priced.');
assert.equal(isOnChainObservationValuationEligible(snapshot.observations[3]), false,
  'Imported-only watch candidates must never be included in on-chain valuation.');
assert.equal(snapshot.observations[3].addressEvidence, 'IMPORTED_REGISTRY_UNVERIFIED');
assert.equal(snapshot.observations[4].source, 'PROVIDER_API');
assert.equal(snapshot.observations[4].symbol, 'CAD');
assert.equal(snapshot.observations[4].evidence, 'WISE_LIVE_BALANCE_API');
assert.deepEqual(snapshot.networks[0].tokenDiscoveryProviders, ['BLOCKSCOUT']);
const workerSource = readFileSync(new URL('../src/lib/unified-asset-sync-worker.ts', import.meta.url), 'utf8');
const assetApiSource = readFileSync(new URL('../api/unified-assets-api.ts', import.meta.url), 'utf8');
assert.match(assetApiSource, /\(importedOwnerUserId \|\| importedOwnerEmail\)/,
  'Live asset API must require at least one configured imported-registry owner binding.');
assert.match(assetApiSource, /!importedOwnerUserId \|\| String\(req\.user\.id\) === importedOwnerUserId/,
  'Live asset API must match a configured imported-registry owner ID when present.');
assert.match(assetApiSource, /!importedOwnerEmail \|\| String\(req\.user\.email \|\| ''\)\.trim\(\)\.toLowerCase\(\) === importedOwnerEmail/,
  'Live asset API must match a configured imported-registry owner email when present.');
assert.match(assetApiSource, /\(ownerUserId \|\| ownerEmail\)/,
  'Live Wise balance API must require at least one configured owner binding.');
assert.match(assetApiSource, /!ownerUserId \|\| String\(req\.user\.id\) === ownerUserId/,
  'Live Wise balance API must match a configured owner ID when present.');
assert.match(assetApiSource, /!ownerEmail \|\| String\(req\.user\.email \|\| ''\)\.trim\(\)\.toLowerCase\(\) === ownerEmail/,
  'Live Wise balance API must match a configured owner email when present.');
assert.match(workerSource, /filter\(isOnChainObservationValuationEligible\)/,
  'The background worker must apply the same authenticated-address valuation gate as the API.');
assert.match(workerSource, /Boolean\(\(ownerUserId \|\| ownerEmail\)/,
  'Wise sync must require at least one configured owner binding.');
assert.match(workerSource, /!ownerUserId \|\| String\(user\.id \|\| ''\) === ownerUserId/,
  'Wise sync must match a configured owner ID when present.');
assert.match(workerSource, /!ownerEmail \|\| String\(user\.email \|\| ''\)\.trim\(\)\.toLowerCase\(\) === ownerEmail/,
  'Wise sync must match a configured owner email when present.');
assert.match(workerSource, /Boolean\(\(assetOwnerUserId \|\| assetOwnerEmail\)/,
  'Imported watch addresses must require at least one configured asset-owner binding.');
assert.match(workerSource, /!assetOwnerUserId \|\| String\(user\.id \|\| ''\) === assetOwnerUserId/,
  'Imported watch addresses must match a configured asset-owner ID when present.');
assert.match(workerSource, /!assetOwnerEmail \|\| String\(user\.email \|\| ''\)\.trim\(\)\.toLowerCase\(\) === assetOwnerEmail/,
  'Imported watch addresses must match a configured asset-owner email when present.');
console.log('PASS: unified asset registry preserves source provenance and never merges ledger balances with chain observations.');
