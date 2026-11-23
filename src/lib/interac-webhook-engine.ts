/**
 * Interac incoming transfer webhook boundary.
 *
 * The prior implementation credited the local ledger from caller-supplied JSON,
 * without a verified provider signature or settlement reference. Until a
 * provider-specific signature adapter is configured, this function must fail
 * closed and must not create wallet or transaction records.
 */
export interface InteracIncomingPayload {
  [key: string]: unknown;
}

export async function processIncomingInteracAutodeposit(
  _payload: InteracIncomingPayload
): Promise<{ success: false; status: 'NOT_VERIFIED'; error: string }> {
  throw new Error('INTERAC_WEBHOOK_SIGNATURE_VERIFICATION_NOT_CONFIGURED');
}
