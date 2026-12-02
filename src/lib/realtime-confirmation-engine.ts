/**
 * Receiving-party confirmation boundary.
 *
 * A delivery acknowledgment is only valid when supplied by an authenticated
 * receiving-bank or recipient provider and independently verified. This
 * module intentionally creates no PCRN, UETR, signature, receipt, or ledger
 * audit record on its own.
 */

export interface RecipientConfirmationAck {
  txId: string;
  receivingPartyName: string;
  receivingPartyEmail: string;
  amount: number;
  currency: string;
  channel: 'ON_CHAIN' | 'INTERAC_AUTODEPOSIT' | 'WISE_BANK' | 'CARD_POS' | 'LYNX_RTGS';
  status: 'DELIVERED_AND_ACKNOWLEDGED';
  acknowledgedAt: string;
  recipientEd25519Signature: string;
  deliveryProofUrl: string;
  lynxPcrn?: string;
  swiftUetr?: string;
  manulifeConfirmId?: string;
}

export async function processReceivingPartyConfirmation(
  _params: Omit<RecipientConfirmationAck, 'status' | 'acknowledgedAt' | 'recipientEd25519Signature' | 'deliveryProofUrl'>
): Promise<never> {
  throw new Error('RECEIVING_PARTY_CONFIRMATION_ADAPTER_NOT_CONFIGURED');
}
