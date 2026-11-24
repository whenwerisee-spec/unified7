/**
 * Interac inbound credit processing is disabled until a provider-authenticated
 * webhook adapter is configured. This module must not infer settlement from
 * an untrusted request body or create a wallet with a fabricated opening balance.
 */
export interface InteracIncomingPayload {
  referenceNumber: string;
  senderName: string;
  senderEmail: string;
  recipientEmail: string;
  amountCad: number;
  messageNote?: string;
  financialInstitution?: string;
  timestamp?: string;
}

export async function processIncomingInteracAutodeposit(
  _payload: InteracIncomingPayload
): Promise<{ success: boolean; txId: string; newCadBalance: number }> {
  throw new Error(
    'INTERAC_CREDIT_DISABLED: provider signature verification, settlement confirmation, ' +
    'authenticated beneficiary mapping, idempotency, and atomic ledger posting are not configured'
  );
}
