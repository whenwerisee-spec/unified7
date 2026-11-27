import assert from 'node:assert/strict';
import { buildEvmWatchTargets, buildEvmWatchTargetsFromUserWallets, emptyEvmWatchTargets, loadTokenConfig, mergeEvmWatchTargets, scanConfiguredEvmWatchlist } from '../src/lib/multi-chain-watch-sync';

const priorTokenConfig = process.env.EVM_WATCH_TOKENS_JSON;
delete process.env.EVM_WATCH_TOKENS_JSON;
const tokens = loadTokenConfig();
if (priorTokenConfig !== undefined) process.env.EVM_WATCH_TOKENS_JSON = priorTokenConfig;
assert.deepEqual(tokens, [{
  chainId: 1,
  address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  symbol: 'USDC',
}], 'Canonical Ethereum USDC proxy is included by default without requiring a deployment env var.');
assert.equal(tokens.filter((token) => token.chainId === 1 && token.address.toLowerCase() === '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48').length, 1,
  'Ethereum USDC proxy must be scanned once, not duplicated as its implementation.');

const safeDefaultTargets = emptyEvmWatchTargets();
assert.deepEqual(
  Object.fromEntries(Object.entries(safeDefaultTargets).map(([chain, rows]) => [chain, rows.length])),
  { '1': 0, '10': 0, '56': 0, '137': 0, '8453': 0, '42161': 0 },
  'Production scanner default must not treat historical imported addresses as owned wallets.',
);

const defaultScan = await scanConfiguredEvmWatchlist();
assert.ok(defaultScan.every((chain) => chain.status === 'NOT_CONFIGURED' &&
  chain.errors.some((error) => error.code === 'NO_WATCH_TARGETS')),
'Calling the production scanner without explicit wallet targets must not scan imported addresses.');

const targets = buildEvmWatchTargets();
assert.deepEqual(
  Object.fromEntries(Object.entries(targets).map(([chain, rows]) => [chain, rows.map((row) => row.addressId)])),
  {
    '1': ['addr-evm-marshall', 'addr-evm-permanent'],
    '10': ['addr-evm-marshall'],
    '42161': ['addr-evm-marshall'],
    '8453': ['addr-base-vault'],
    '137': [],
    '56': [],
  },
  'Every imported EVM watch address must be assigned to the intended chain(s)',
);

for (const [chainId, rows] of Object.entries(targets)) {
  for (const row of rows) {
    assert.equal(row.addressEvidence, 'IMPORTED_REGISTRY_UNVERIFIED');
    assert.match(row.address, /^0x[0-9a-fA-F]{40}$/);
    assert.equal(row.network, ({ '1': 'Ethereum', '10': 'Optimism', '42161': 'Arbitrum One', '8453': 'Base', '137': 'Polygon', '56': 'BNB Smart Chain' } as Record<string, string>)[chainId]);
  }
}
const userTargets = buildEvmWatchTargetsFromUserWallets([
  { id: 'wallet-owned-record-a', public_address_ethereum: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e' },
  { id: 'wallet-owned-record-b', public_address_ethereum: '0x71C7656EC7ab88b098defB751B7401B5f6d1476B' },
  { id: 'wallet-invalid', public_address_ethereum: 'not-an-address' },
  { id: 'wallet-no-address', public_address_ethereum: '' },
]);
for (const chainRows of Object.values(userTargets)) {
  assert.deepEqual(chainRows.map((row) => row.addressId), ['wallet-owned-record-a', 'wallet-owned-record-b']);
}
assert.equal(userTargets[10][0].addressEvidence, 'AUTHENTICATED_USER_WALLET_RECORD');

const mergedTargets = mergeEvmWatchTargets(targets, userTargets);
assert.equal(mergedTargets[1].length, 3, 'Same address in imported and user registries is deduplicated.');
assert.equal(mergedTargets[1][0].addressEvidence, 'USER_WALLET_AND_IMPORTED_REGISTRY');
assert.equal(mergedTargets[1][0].addressId, 'wallet-owned-record-a', 'Merged watch targets retain the authenticated wallet record ID.');
assert.equal(mergedTargets[10][1].addressEvidence, 'AUTHENTICATED_USER_WALLET_RECORD');

const camelCaseTargets = buildEvmWatchTargetsFromUserWallets([
  { id: 'legacy-db-wallet', publicAddressEthereum: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e' },
]);
assert.equal(camelCaseTargets[1][0].addressId, 'legacy-db-wallet',
  'The existing ledger DB wallet model uses camelCase publicAddressEthereum');

assert.deepEqual(
  Object.fromEntries(Object.entries(buildEvmWatchTargetsFromUserWallets([])).map(([chain, rows]) => [chain, rows.length])),
  { '1': 0, '10': 0, '56': 0, '137': 0, '8453': 0, '42161': 0 },
  'No authenticated user wallet records must never fall back to global imported addresses',
);
console.log('PASS: EVM watchlist keeps historical imports separate and defaults live scans to authenticated wallet records only.');
