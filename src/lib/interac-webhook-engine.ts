/**
 * Interac webhook boundary.
 *
 * This module intentionally performs no ledger mutation until a verified
 * provider signature, replay protection, recipient binding, and settlement
 * confirmation adapter are configured.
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
): Promise<never> {
  throw new Error('INTERAC_WEBHOOK_SIGNATURE_ADAPTER_NOT_CONFIGURED');
}
