import assert from 'node:assert/strict';
import {
  INTEGRATION_READ_ONLY_ACTIONS,
  authorizeIntegrationRequest,
  validateIntegrationEnvelope,
  verifyIntegrationBearerToken
} from '../api/integration-adapter-policy.ts';

const token = 'test-only-integration-token-0123456789abcdef';
assert.equal(Object.isFrozen(INTEGRATION_READ_ONLY_ACTIONS), true, 'Read-only capability allowlist must be immutable at runtime.');
const now = Date.parse('2026-11-27T15:00:00.000Z');
const envelope = {
  schema_version: '1',
  request_id: '123e4567-e89b-12d3-a456-426614174000',
  idempotency_key: 'request-key-000001',
  actor: { type: 'service', id: 'activepieces-adapter' },
  action: 'provider.status.read',
  resource: { type: 'provider_connection', id: 'provider-opaque-1' },
  requested_at: new Date(now).toISOString(),
  parameters: {}
};

assert.equal(verifyIntegrationBearerToken(`Bearer ${token}`, token), true);
assert.equal(verifyIntegrationBearerToken(`Bearer ${token}`, 'wrong-token-value-that-is-long-enough'), false);
assert.equal(verifyIntegrationBearerToken(token, token), false);
assert.equal(verifyIntegrationBearerToken(`Bearer ${token}`, ''), false);

assert.equal(validateIntegrationEnvelope(envelope, now).allowed, true);
assert.equal(authorizeIntegrationRequest({
  authorization: `Bearer ${token}`, expectedToken: token, envelope, nowMs: now
}).allowed, true);

const wrongActor = { ...envelope, actor: { type: 'user', id: 'admin' } };
assert.equal(validateIntegrationEnvelope(wrongActor, now).code, 'INVALID_ENVELOPE');

const badUuid = { ...envelope, request_id: 'not-a-uuid' };
assert.equal(validateIntegrationEnvelope(badUuid, now).code, 'INVALID_ENVELOPE');

const unknownResource = { ...envelope, resource: { type: 'arbitrary_url', id: 'https://example.com' } };
assert.equal(validateIntegrationEnvelope(unknownResource, now).code, 'INVALID_ENVELOPE');

const secretParameter = { ...envelope, parameters: { api_key: 'must-not-enter-workflow-payloads' } };
assert.equal(validateIntegrationEnvelope(secretParameter, now).code, 'INVALID_ENVELOPE');

const nestedSecretParameter = { ...envelope, parameters: { options: { nested: { access_token: 'must-not-pass' } } } };
assert.equal(validateIntegrationEnvelope(nestedSecretParameter, now).code, 'INVALID_ENVELOPE');

const oversizedParameters = { ...envelope, parameters: { blob: 'x'.repeat(17 * 1024) } };
assert.equal(validateIntegrationEnvelope(oversizedParameters, now).code, 'INVALID_ENVELOPE');

const weakIdempotency = { ...envelope, idempotency_key: 'short' };
assert.equal(validateIntegrationEnvelope(weakIdempotency, now).code, 'INVALID_ENVELOPE');

const oldRequest = { ...envelope, requested_at: new Date(now - 6 * 60 * 1000).toISOString() };
assert.equal(validateIntegrationEnvelope(oldRequest, now).code, 'REQUEST_EXPIRED');

const futureRequest = { ...envelope, requested_at: new Date(now + 60 * 1000).toISOString() };
const normalizedInvalidDate = { ...envelope, requested_at: '2026-02-31T15:00:00.000Z' };
const nonCanonicalTimestamp = { ...envelope, requested_at: '2026-11-27T15:00:00Z' };
assert.equal(validateIntegrationEnvelope(futureRequest, now).code, 'REQUEST_EXPIRED');
assert.equal(validateIntegrationEnvelope(normalizedInvalidDate, now).code, 'REQUEST_EXPIRED', 'Calendar dates normalized by Date.parse must not be accepted.');
assert.equal(validateIntegrationEnvelope(nonCanonicalTimestamp, now).code, 'INVALID_ENVELOPE', 'Timestamps must use canonical UTC milliseconds.');

const oversizedEnvelope = { ...envelope, parameters: { payload: 'x'.repeat(70 * 1024) } };
assert.equal(validateIntegrationEnvelope(oversizedEnvelope, now).code, 'INVALID_ENVELOPE');

const writeAction = { ...envelope, action: 'wallet.transfer.execute' };
assert.equal(validateIntegrationEnvelope(writeAction, now).code, 'ACTION_NOT_ALLOWED');

assert.equal(authorizeIntegrationRequest({
  authorization: `Bearer ${token}`, expectedToken: '', envelope, nowMs: now
}).code, 'ADAPTER_NOT_CONFIGURED');

assert.equal(authorizeIntegrationRequest({
  authorization: 'Bearer invalid', expectedToken: token, envelope, nowMs: now
}).code, 'UNAUTHORIZED');

console.log('PASS: integration adapter token, actor, resource allowlist, payload bounds, freshness and read-only action policy.');
