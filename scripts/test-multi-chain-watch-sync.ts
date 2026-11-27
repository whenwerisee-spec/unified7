import assert from 'node:assert/strict';
import { buildEvmWatchTargets, buildEvmWatchTargetsFromUserWallets, discoverBlockscoutTokens, loadTokenConfig, mergeEvmWatchTargets, parseBlockscoutTokenBalances, parseBlockscoutTokenPage } from '../src/lib/multi-chain-watch-sync';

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

const targets = buildEvmWatchTargets();
assert.deepEqual(
  Object.fromEntries(Object.entries(targets).map(([chain, rows]) => [chain, rows.map((row) => row.addressId)])),
  {
    '1': ['addr-evm-marshall', 'addr-evm-permanent'],
    '10': ['addr-evm-marshall', 'addr-op-reserve', 'addr-evm-permanent'],
    '42161': ['addr-evm-marshall', 'addr-arb-reserve', 'addr-evm-permanent'],
    '8453': ['addr-evm-marshall', 'addr-evm-permanent', 'addr-base-vault'],
    '137': ['addr-evm-marshall', 'addr-evm-permanent'],
    '56': ['addr-evm-marshall', 'addr-evm-permanent'],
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

// Blockscout is an indexed discovery fallback. Only positive ERC-20 entries
// with valid contract addresses become candidates; NFT rows and malformed rows
// are ignored. The scanner later re-reads each candidate balance through RPC.
const blockscoutTokens = parseBlockscoutTokenBalances([
  { value: '2500000', token: { address_hash: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', symbol: 'USDC', type: 'ERC-20' } },
  { value: '0', token: { address_hash: '0x0000000000000000000000000000000000000001', symbol: 'ZERO', type: 'ERC-20' } },
  { value: '1', token: { address_hash: '0x0000000000000000000000000000000000000002', symbol: 'NFT', type: 'ERC-721' } },
  { value: 'not-a-number', token: { address_hash: '0x0000000000000000000000000000000000000003', symbol: 'BAD', type: 'ERC-20' } },
  { value: '9', token: { address_hash: 'not-an-address', symbol: 'BAD', type: 'ERC-20' } },
], 8453);
assert.deepEqual(blockscoutTokens, [{
  chainId: 8453,
  address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  symbol: 'USDC',
}], 'Blockscout discovery must return only valid, positive ERC-20 contract candidates.');
assert.deepEqual(parseBlockscoutTokenBalances({ items: [] }, 1), [],
  'Malformed indexer payloads must not create token candidates.');

const paged = parseBlockscoutTokenPage({
  items: [{ value: '12', token: { address_hash: '0x0000000000000000000000000000000000000004', symbol: 'PAGE1', type: 'ERC-20' } }],
  next_page_params: { items_count: 50, value: '12' }
}, 56);
assert.deepEqual(paged.tokens, [{
  chainId: 56,
  address: '0x0000000000000000000000000000000000000004',
  symbol: 'PAGE1'
}], 'Blockscout Pro page parser accepts positive ERC-20 items.');
assert.deepEqual(paged.nextPageParams, { items_count: 50, value: '12' },
  'Blockscout Pro pagination cursor is preserved without transforming provider values.');
assert.deepEqual(parseBlockscoutTokenPage({ items: [], next_page_params: null }, 56),
  { tokens: [], nextPageParams: null }, 'Final Blockscout Pro page terminates cleanly.');

const originalFetch = globalThis.fetch;
const originalBlockscoutApiKey = process.env.BLOCKSCOUT_API_KEY;
const proRequests: Array<{ url: URL; authorization: string | null }> = [];
process.env.BLOCKSCOUT_API_KEY = 'test-blockscout-key';
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const requestUrl = new URL(String(input));
  const headers = new Headers(init?.headers);
  proRequests.push({ url: requestUrl, authorization: headers.get('authorization') });
  const page = proRequests.length === 1
    ? {
        items: [{ value: '10', token: { address_hash: '0x0000000000000000000000000000000000000006', symbol: 'PAGE1', type: 'ERC-20' } }],
        next_page_params: { items_count: 50, value: '10' }
      }
    : {
        items: [{ value: '20', token: { address_hash: '0x0000000000000000000000000000000000000007', symbol: 'PAGE2', type: 'ERC-20' } }],
        next_page_params: null
      };
  return new Response(JSON.stringify(page), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;
try {
  const proResult = await discoverBlockscoutTokens(56, '0x0000000000000000000000000000000000000001');
  assert.equal(proResult.provider, 'BLOCKSCOUT_PRO', 'BNB token discovery uses the optional server-side Pro key.');
  assert.deepEqual(proResult.tokens.map((token) => token.symbol), ['PAGE1', 'PAGE2'],
    'All Blockscout Pro pages are collected and deduplicated.');
  assert.equal(proRequests.length, 2, 'The next_page_params cursor is followed exactly once.');
  assert.equal(proRequests[0].url.hostname, 'api.blockscout.com');
  assert.equal(proRequests[0].url.pathname, '/56/api/v2/addresses/0x0000000000000000000000000000000000000001/tokens');
  assert.equal(proRequests[0].url.searchParams.get('type'), 'ERC-20');
  assert.equal(proRequests[0].url.searchParams.has('apikey'), false, 'API key must never appear in the request URL.');
  assert.equal(proRequests[0].authorization, 'Bearer test-blockscout-key', 'API key is sent in the server-side Authorization header.');
  assert.equal(proRequests[1].url.searchParams.get('value'), '10', 'The provider cursor is passed to the next page.');
} finally {
  globalThis.fetch = originalFetch;
  if (originalBlockscoutApiKey === undefined) delete process.env.BLOCKSCOUT_API_KEY;
  else process.env.BLOCKSCOUT_API_KEY = originalBlockscoutApiKey;
}

const keyBeforeNoKeyCheck = process.env.BLOCKSCOUT_API_KEY;
delete process.env.BLOCKSCOUT_API_KEY;
try {
  await assert.rejects(
    discoverBlockscoutTokens(56, '0x0000000000000000000000000000000000000001'),
    /BLOCKSCOUT_API_KEY_NOT_CONFIGURED/,
    'BNB indexed token discovery remains explicitly unavailable without a server-side Pro key.'
  );
} finally {
  if (keyBeforeNoKeyCheck === undefined) delete process.env.BLOCKSCOUT_API_KEY;
  else process.env.BLOCKSCOUT_API_KEY = keyBeforeNoKeyCheck;
}

const originalFetchForPaidChain = globalThis.fetch;
const originalKeyForPaidChain = process.env.BLOCKSCOUT_API_KEY;
let paidChainRequests = 0;
process.env.BLOCKSCOUT_API_KEY = 'test-blockscout-key';
globalThis.fetch = (async () => {
  paidChainRequests++;
  return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;
try {
  await assert.rejects(
    discoverBlockscoutTokens(8453, '0x0000000000000000000000000000000000000001'),
    /BLOCKSCOUT_PRO_PLAN_REQUIRED_FOR_CHAIN/,
    'Base must not use the paid Pro API or a deprecated unauthenticated per-instance fallback.'
  );
  assert.equal(paidChainRequests, 0, 'No Blockscout request is sent for a chain excluded from the free tier.');
} finally {
  globalThis.fetch = originalFetchForPaidChain;
  if (originalKeyForPaidChain === undefined) delete process.env.BLOCKSCOUT_API_KEY;
  else process.env.BLOCKSCOUT_API_KEY = originalKeyForPaidChain;
}

const originalFetchForProError = globalThis.fetch;
const originalKeyForProError = process.env.BLOCKSCOUT_API_KEY;
process.env.BLOCKSCOUT_API_KEY = 'test-blockscout-key';
globalThis.fetch = (async () => new Response('{}', { status: 401 })) as typeof fetch;
try {
  await assert.rejects(
    discoverBlockscoutTokens(56, '0x0000000000000000000000000000000000000001'),
    /BLOCKSCOUT_PRO_HTTP_401/,
    'A failed BNB Pro request must preserve a safe status code instead of silently reporting zero.'
  );
} finally {
  globalThis.fetch = originalFetchForProError;
  if (originalKeyForProError === undefined) delete process.env.BLOCKSCOUT_API_KEY;
  else process.env.BLOCKSCOUT_API_KEY = originalKeyForProError;
}

console.log('PASS: EVM watchlist maps U6 chain records, isolates authenticated user wallet records, and paginates optional server-side Blockscout Pro discovery.');
