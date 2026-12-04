export interface StripePaymentVerification {
  ok: boolean;
  reason?: string;
  userId?: string;
  confirmationId?: string;
  amountUsd?: number;
  amountCad?: number;
  currency?: 'usd' | 'cad';
}

function positiveNumber(value: unknown): number | null {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function matchesCents(actualCents: number, expectedAmount: number): boolean {
  return Number.isFinite(actualCents) && actualCents > 0 &&
    Math.abs(actualCents / 100 - expectedAmount) <= 0.02;
}

/** Verify a server-retrieved Stripe PaymentIntent before creating a ledger credit. */
export function verifyStripePaymentIntent(
  intent: any,
  expectedUserId: string
): StripePaymentVerification {
  const confirmationId = String(intent?.id || '').trim();
  const userId = String(intent?.metadata?.userId || intent?.metadata?.ledger_user_id || '').trim();
  const currency = String(intent?.currency || '').trim().toLowerCase();
  const amountReceived = Number(intent?.amount_received || 0);
  const amountUsd = positiveNumber(intent?.metadata?.amountUsd);
  const amountCad = positiveNumber(intent?.metadata?.amountCad);

  if (String(intent?.status || '').toLowerCase() !== 'succeeded') {
    return { ok: false, reason: 'PAYMENT_INTENT_NOT_SUCCEEDED' };
  }
  if (!confirmationId || !userId || (expectedUserId && userId !== expectedUserId)) {
    return { ok: false, reason: 'PAYMENT_INTENT_OWNER_OR_ID_MISMATCH' };
  }
  if (!Number.isFinite(amountReceived) || amountReceived <= 0 || !amountUsd) {
    return { ok: false, reason: 'PAYMENT_INTENT_AMOUNT_METADATA_INVALID' };
  }
  if (currency === 'usd' && !matchesCents(amountReceived, amountUsd)) {
    return { ok: false, reason: 'PAYMENT_INTENT_AMOUNT_MISMATCH' };
  }
  if (currency === 'cad' && (!amountCad || !matchesCents(amountReceived, amountCad))) {
    return { ok: false, reason: 'PAYMENT_INTENT_AMOUNT_MISMATCH' };
  }
  if (currency !== 'usd' && currency !== 'cad') {
    return { ok: false, reason: 'PAYMENT_INTENT_CURRENCY_UNSUPPORTED' };
  }

  return { ok: true, userId, confirmationId, amountUsd, amountCad: amountCad || 0, currency };
}

/** Verify a server-retrieved, paid Stripe Checkout Session before ledger credit. */
export function verifyStripeCheckoutSession(
  session: any,
  expectedUserId: string
): StripePaymentVerification {
  const confirmationId = String(session?.id || '').trim();
  const userId = String(session?.metadata?.userId || session?.client_reference_id || '').trim();
  const currency = String(session?.currency || '').trim().toLowerCase();
  const amountTotal = Number(session?.amount_total || 0);
  const amountUsd = positiveNumber(session?.metadata?.amountUsd);
  const amountCad = positiveNumber(session?.metadata?.amountCad);

  if (String(session?.payment_status || '').toLowerCase() !== 'paid') {
    return { ok: false, reason: 'CHECKOUT_SESSION_NOT_PAID' };
  }
  if (!confirmationId || !userId || !expectedUserId || userId !== expectedUserId) {
    return { ok: false, reason: 'CHECKOUT_SESSION_OWNER_OR_ID_MISMATCH' };
  }
  if (!Number.isFinite(amountTotal) || amountTotal <= 0 || !amountUsd) {
    return { ok: false, reason: 'CHECKOUT_SESSION_AMOUNT_METADATA_INVALID' };
  }
  if (currency === 'usd' && !matchesCents(amountTotal, amountUsd)) {
    return { ok: false, reason: 'CHECKOUT_SESSION_AMOUNT_MISMATCH' };
  }
  if (currency === 'cad' && (!amountCad || !matchesCents(amountTotal, amountCad))) {
    return { ok: false, reason: 'CHECKOUT_SESSION_AMOUNT_MISMATCH' };
  }
  if (currency !== 'usd' && currency !== 'cad') {
    return { ok: false, reason: 'CHECKOUT_SESSION_CURRENCY_UNSUPPORTED' };
  }

  return { ok: true, userId, confirmationId, amountUsd, amountCad: amountCad || 0, currency };
}

/** Require an independent provider/bank settlement confirmation before debiting or crediting a local cash balance. */
export function hasVerifiedExternalSettlement(result: any): boolean {
  if (!result || typeof result !== 'object') return false;
  const confirmationId = String(result.externalConfirmationId || result.external_confirmation_id || '').trim();
  const status = String(result.status || '').trim().toUpperCase();
  const amountUsd = Number(result.amountUsd ?? result.amount_usd);
  return result.externalSettlementVerified === true &&
    confirmationId.length > 0 &&
    Number.isFinite(amountUsd) &&
    amountUsd > 0 &&
    ['SETTLED', 'COMPLETED', 'DEPOSITED', 'DISPATCHED_SETTLED', 'PAYOUT_PAID'].includes(status);
}
