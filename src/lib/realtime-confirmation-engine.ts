/**
 * Receiving-party confirmation boundary.
 *
 * A locally generated hash is not an Ed25519 signature and cannot prove that
 * a bank or beneficiary received funds. Until a real recipient signature and
 * provider settlement adapter are configured, this module must not create
 * CONFIRMED_SETTLED records or issue settlement receipts.
 */
export async function processReceivingPartyConfirmation(
  _payload: Record<string, unknown>
): Promise<never> {
  throw new Error('EXTERNAL_RECEIVING_PARTY_SIGNATURE_VERIFICATION_NOT_CONFIGURED');
}
