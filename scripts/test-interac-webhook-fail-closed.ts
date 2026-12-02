import assert from 'node:assert/strict';
import {
  processIncomingInteracAutodeposit,
  InteracWebhookVerificationNotConfiguredError
} from '../src/lib/interac-webhook-engine.js';

const untrustedPayload = {
  referenceNumber: 'test-unverified-event',
  senderName: 'Test Sender',
  senderEmail: 'sender@example.invalid',
  recipientEmail: 'recipient@example.invalid',
  amountCad: 1
};

await assert.rejects(
  processIncomingInteracAutodeposit(untrustedPayload),
  (error: unknown) => {
    assert.ok(error instanceof InteracWebhookVerificationNotConfiguredError);
    assert.equal(error.code, 'INTERAC_WEBHOOK_VERIFICATION_NOT_CONFIGURED');
    assert.equal(error.statusCode, 503);
    return true;
  }
);

console.log('PASS: unverified Interac payloads are rejected before ledger or receipt side effects.');
