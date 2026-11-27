import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const manulife = readFileSync('src/lib/manulife-ticket-poller.ts', 'utf8');
const payout = readFileSync('src/lib/sovereign-payout-pipeline.ts', 'utf8');
const stripeServer = readFileSync('server.ts', 'utf8');
const stripeWireUi = readFileSync('src/components/StripeCanadaWireDeposit.tsx', 'utf8');

assert.match(manulife, /EXTERNAL_CONFIRMATION_REQUIRED/);
assert.match(manulife, /return false;/);
assert.doesNotMatch(manulife, /FUNDS_POSTED_CLEARED/);
assert.match(payout, /success: false,[\s\S]*pipeline: \{ status: 'disabled'/);
assert.match(payout, /No exchange order or payout is submitted/);
assert.match(stripeServer, /paymentIntentJson\.status !== 'succeeded'/);
assert.match(stripeServer, /PAYMENT_AMOUNT_MISMATCH/);
assert.match(stripeServer, /INVALID_CONVERSION_AMOUNT/);
assert.doesNotMatch(stripeServer, /Math\.max\(1, \(paymentIntentJson\.amount \|\| 100\)/);
assert.match(stripeWireUi, /data\.providerConfirmed === true/);
assert.match(stripeWireUi, /Deposit Not Confirmed/);
assert.doesNotMatch(stripeWireUi, /Graceful fallback simulation/);

console.log('Verified settlement guard checks passed.');
