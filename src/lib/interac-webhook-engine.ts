/**
 * Legacy Interac webhook adapter is intentionally fail-closed.
 *
 * The previous implementation trusted an unauthenticated request body,
 * assigned a hard-coded user, invented a fallback CAD balance, and credited
 * the ledger without provider signature verification or durable idempotency.
 * No Interac provider-specific verification contract is configured here.
 *
 * Keep the payload type for callers, but never mutate the ledger or send a
 * receipt until a reviewed provider-native verifier and durable inbox exist.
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

export class InteracWebhookVerificationNotConfiguredError extends Error {
  readonly code = 'INTERAC_WEBHOOK_VERIFICATION_NOT_CONFIGURED';
  readonly statusCode = 503;

  constructor() {
    super('INTERAC_WEBHOOK_VERIFICATION_NOT_CONFIGURED');
    this.name = 'InteracWebhookVerificationNotConfiguredError';
  }
}

export async function processIncomingInteracAutodeposit(
  _payload: InteracIncomingPayload
): Promise<never> {
  throw new InteracWebhookVerificationNotConfiguredError();
}
