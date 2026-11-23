/**
 * Interac incoming-deposit adapter boundary.
 *
 * This module intentionally performs no ledger mutation. The previous implementation
 * credited a hard-coded user, invented a starting balance when no wallet existed,
 * trusted caller-supplied amount/reference fields, and had no durable idempotency check.
 * Replace this boundary only when a provider-authenticated webhook verifier and
 * settlement-backed, atomic ledger posting implementation are available.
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
  throw new Error('INTERAC_DEPOSIT_DISABLED_UNVERIFIED_PROVIDER_EVENT: no ledger credit was created.');
}
