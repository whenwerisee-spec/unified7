import assert from 'node:assert/strict';
import { computeUnifiedPortfolioState } from '../src/lib/portfolio-sync.js';

const empty = computeUnifiedPortfolioState({}, { monitoredAddresses: [] });
assert.equal(empty.totalNetWorthFiat, 0);
assert.equal(empty.valuationComplete, true);
assert.deepEqual(empty.unpricedSymbols, []);

const exact = computeUnifiedPortfolioState(
  { ETH: { amount: '1.000000000000000001' } },
  { selectedVault: '0x742d35Cc6634C0532925a3b844Bc454e4438f44e' }
);
assert.equal(exact.balances.ETH.balanceRaw, '1000000000000000001');
assert.equal(exact.balances.ETH.balanceFormatted, '1.000000000000000001');
assert.equal(exact.balances.ETH.valuationAvailable, false);
assert.equal(exact.valuationComplete, false);
assert.deepEqual(exact.unpricedSymbols, ['ETH']);

const priced = computeUnifiedPortfolioState(
  { ETH: { amount: '2', priceUsd: 2500 } },
  { monitoredAddresses: [] },
  { ETH: 0 }
);
assert.equal(priced.totalNetWorthFiat, 5000);
assert.equal(priced.valuationComplete, true);
assert.equal(priced.balances.ETH.priceUsd, 2500);

const tiny = computeUnifiedPortfolioState(
  { USDC: { amount: '0.000001' } },
  { monitoredAddresses: [] },
  { USDC: 1 }
);
assert.equal(tiny.balances.USDC.balanceRaw, '1');
assert.equal(tiny.totalNetWorthFiat, 0.000001);
assert.equal(tiny.valuationComplete, true);

const invalid = computeUnifiedPortfolioState(
  { ETH: { amount: '-1' } },
  { monitoredAddresses: [] },
  { ETH: 2000 }
);
assert.equal(invalid.balances.ETH.balanceFormatted, 'Unavailable');
assert.equal(invalid.balances.ETH.valuationAvailable, false);
assert.equal(invalid.valuationComplete, false);

console.log('Portfolio precision and valuation integrity tests passed.');
