import assert from 'node:assert/strict';
import fs from 'node:fs';
import { verifyStripePaymentIntent, verifyStripeCheckoutSession, hasVerifiedExternalSettlement } from '../src/lib/stripe-payment-verification.js';

const expectedUserId = 'user-owner-1';

assert.equal(verifyStripePaymentIntent({
  id: 'pi_processing',
  status: 'processing',
  amount_received: 10000,
  currency: 'usd',
  metadata: { userId: expectedUserId, amountUsd: '100' }
}, expectedUserId).ok, false);

assert.equal(verifyStripePaymentIntent({
  id: 'pi_wrong_owner',
  status: 'succeeded',
  amount_received: 10000,
  currency: 'usd',
  metadata: { userId: 'someone-else', amountUsd: '100' }
}, expectedUserId).ok, false);

assert.equal(verifyStripePaymentIntent({
  id: 'pi_no_amount',
  status: 'succeeded',
  amount_received: 10000,
  currency: 'usd',
  metadata: { userId: expectedUserId }
}, expectedUserId).ok, false);

assert.equal(verifyStripePaymentIntent({
  id: 'pi_wrong_amount',
  status: 'succeeded',
  amount_received: 10000,
  currency: 'usd',
  metadata: { userId: expectedUserId, amountUsd: '500' }
}, expectedUserId).ok, false);

const verifiedIntent = verifyStripePaymentIntent({
  id: 'pi_verified',
  status: 'succeeded',
  amount_received: 10000,
  currency: 'usd',
  metadata: { userId: expectedUserId, amountUsd: '100' }
}, expectedUserId);
assert.equal(verifiedIntent.ok, true);
assert.equal(verifiedIntent.amountUsd, 100);

assert.equal(verifyStripeCheckoutSession({
  id: 'cs_unpaid',
  payment_status: 'unpaid',
  amount_total: 10000,
  currency: 'usd',
  metadata: { userId: expectedUserId, amountUsd: '100' }
}, expectedUserId).ok, false);

assert.equal(verifyStripeCheckoutSession({
  id: 'cs_wrong_owner',
  payment_status: 'paid',
  amount_total: 10000,
  currency: 'usd',
  metadata: { userId: 'other-user', amountUsd: '100' }
}, expectedUserId).ok, false);

const verifiedSession = verifyStripeCheckoutSession({
  id: 'cs_verified',
  payment_status: 'paid',
  amount_total: 10000,
  currency: 'usd',
  metadata: { userId: expectedUserId, amountUsd: '100' }
}, expectedUserId);
assert.equal(verifiedSession.ok, true);
assert.equal(verifiedSession.amountUsd, 100);

const verifiedWebhookSession = verifyStripeCheckoutSession({
  id: 'cs_webhook_verified',
  payment_status: 'paid',
  amount_total: 10000,
  currency: 'usd',
  metadata: { userId: expectedUserId, amountUsd: '100' }
}, '');
assert.equal(verifiedWebhookSession.ok, true);



const serverSource = fs.readFileSync('server.ts', 'utf8');
const cashTransferSource = fs.readFileSync('src/components/CashTransferModal.tsx', 'utf8');
const settlementDialogSource = fs.readFileSync('src/components/SettlementConfirmationDialog.tsx', 'utf8');
const paymentElementSource = fs.readFileSync('src/components/StripePaymentElementModal.tsx', 'utf8');

assert.equal(serverSource.includes("paymentIntentJson.status !== 'succeeded' && paymentIntentJson.status !== 'processing'"), false);
assert.equal(serverSource.includes("Math.max(1, (paymentIntentJson.amount || 100) / 100)"), false);
assert.equal(cashTransferSource.includes('amountUsd || 100'), false);
assert.equal(cashTransferSource.includes('110.12'), false);
assert.equal(cashTransferSource.includes('36.71'), false);
assert.equal(cashTransferSource.includes('bank-stripe-ca'), false);
assert.equal(paymentElementSource.includes('providerPaymentVerified !== true'), true);
assert.equal(settlementDialogSource.includes('100% Backed'), false);
assert.equal(settlementDialogSource.includes('VERIFIED LIQUIDITY'), false);
assert.equal(settlementDialogSource.includes('READY_FOR_DISPATCH'), false);

console.log('PASS: Stripe credits require succeeded/paid provider status, owner match, exact amount metadata, and supported currency.');

assert.equal(hasVerifiedExternalSettlement({ status: 'PENDING_EXTERNAL_SETTLEMENT', amountUsd: 25 }), false);
assert.equal(hasVerifiedExternalSettlement({ status: 'SETTLED', amountUsd: 25, externalConfirmationId: 'bank-confirm-1' }), false);
assert.equal(hasVerifiedExternalSettlement({ status: 'SETTLED', amountUsd: 25, externalSettlementVerified: true }), false);
assert.equal(hasVerifiedExternalSettlement({
  status: 'SETTLED',
  amountUsd: 25,
  externalSettlementVerified: true,
  externalConfirmationId: 'bank-confirm-1'
}), true);

