import assert from 'node:assert/strict';
import { DEFAULT_HOLDINGS, DEFAULT_SOVEREIGN_INTEL_STATE, DEFAULT_SOVEREIGN_TOKENS, DEFAULT_USD_BALANCE, createUnverifiedMarshallConfig, parseStoredUsdBalance, preserveStoredHoldings, readProviderPendingYield } from '../src/lib/portfolio-state';
import { usePortfolioStore } from '../src/store/portfolio-store';

const savedHoldings = [
  { symbol: 'BTC', amount: 0.25, avgBuyPrice: 41000 },
  { symbol: 'ETH', amount: 1.5, avgBuyPrice: 2200 },
];
const restored = preserveStoredHoldings(savedHoldings);
assert.deepEqual(restored, savedHoldings, 'Persisted holdings must retain their exact symbols and amounts.');
assert.notEqual(restored, savedHoldings, 'Restoration must not mutate the caller array.');
assert.equal(restored.find((item) => item.symbol === 'BTC')?.amount, 0.25,
  'A saved BTC amount must never be increased by a hardcoded published balance.');
assert.deepEqual(preserveStoredHoldings([]), []);
assert.deepEqual(preserveStoredHoldings(null), [], 'Missing holdings remain empty; no assets are seeded.');
assert.deepEqual(DEFAULT_HOLDINGS, [], 'The default portfolio must not contain synthetic assets.');

assert.equal(DEFAULT_USD_BALANCE, 0, 'Missing cash data must not imply a hardcoded cash balance.');
assert.equal(parseStoredUsdBalance(null), 0);
assert.equal(parseStoredUsdBalance(''), 0);
assert.equal(parseStoredUsdBalance('not-a-number'), 0);
assert.equal(parseStoredUsdBalance('-10'), 0);
assert.equal(parseStoredUsdBalance('0'), 0);
assert.equal(parseStoredUsdBalance('1234.56'), 1234.56,
  'An existing persisted cash value is preserved rather than replaced by a default.');

assert.equal(readProviderPendingYield({ symbol: 'ETH', balance: '100' } as any), 0,
  'A token balance alone must never synthesize pending yield.');
assert.equal(readProviderPendingYield({ pendingYield: '2.5' }), 0,
  'A local pending-yield field without provider provenance is not trusted.');
assert.equal(readProviderPendingYield({ source: 'PROVIDER_API', verificationStatus: 'VERIFIED', pendingYield: '2.5' }), 2.5,
  'Only an explicitly verified provider observation may supply pending yield.');
assert.equal(readProviderPendingYield({ pendingYield: 'not-a-number' }), 0);

assert.deepEqual(DEFAULT_SOVEREIGN_TOKENS, [], 'No synthetic token inventory may be seeded.');
assert.equal(DEFAULT_SOVEREIGN_INTEL_STATE.stakedEth, 0);
assert.equal(DEFAULT_SOVEREIGN_INTEL_STATE.rwaAllocated, 0);
assert.equal(DEFAULT_SOVEREIGN_INTEL_STATE.multiSigStatus, 'UNVERIFIED');
assert.equal(DEFAULT_SOVEREIGN_INTEL_STATE.autoYieldEnabled, false);

const unverifiedMarshallConfig = createUnverifiedMarshallConfig('0x0000000000000000000000000000000000000001');
assert.equal(unverifiedMarshallConfig.address, '0x0000000000000000000000000000000000000001');
assert.equal(unverifiedMarshallConfig.ledgerBalance, 0);
assert.equal(unverifiedMarshallConfig.baseline, 0);
assert.equal(unverifiedMarshallConfig.hasPrivateKey, false,
  'A public address must never imply that the application has its private key.');
assert.equal(unverifiedMarshallConfig.status, 'UNVERIFIED');
assert.equal(unverifiedMarshallConfig.addressEvidence, 'UNVERIFIED_PUBLIC_ADDRESS');

const storeState = usePortfolioStore.getState();
assert.deepEqual(storeState.rawHoldings, {}, 'The centralized portfolio store must start without synthetic asset balances.');
assert.deepEqual(storeState.balances, {}, 'The centralized portfolio store must not derive balances from static baseline holdings.');
assert.equal(storeState.totalNetWorthFiat, 0, 'An uninitialized portfolio must not claim a synthetic net worth.');

console.log('PASS: portfolio initialization preserves stored values and never seeds static BTC or cash balances.');
