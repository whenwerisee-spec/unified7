import { timingSafeEqual } from 'node:crypto';

export const INTEGRATION_READ_ONLY_ACTIONS = Object.freeze([
  'system.health.read',
  'provider.status.read',
  'asset.observations.read',
  'workflow.run.status.read'
] as const);

export type IntegrationEnvelope = {
  schema_version: '1';
  request_id: string;
  idempotency_key: string;
  actor: { type: 'service'; id: 'activepieces-adapter' };
  action: string;
  resource: { type: string; id: string };
  requested_at: string;
  parameters: Record<string, unknown>;
};

const ALLOWED_RESOURCE_TYPES = new Set([
  'system',
  'provider_connection',
  'asset_observation',
  'workflow_run'
]);

const FORBIDDEN_PARAMETER_KEYS = /(?:authorization|cookie|password|secret|token|private.?key|seed.?phrase|mnemonic|api.?key)/i;

function containsForbiddenParameter(value: unknown, depth = 0): boolean {
  if (depth > 6) return true;
  if (Array.isArray(value)) {
    return value.length > 100 || value.some((item) => containsForbiddenParameter(item, depth + 1));
  }
  if (!value || typeof value !== 'object') return false;
  const entries = Object.entries(value as Record<string, unknown>);
  return entries.length > 32 || entries.some(([key, child]) =>
    FORBIDDEN_PARAMETER_KEYS.test(key) || containsForbiddenParameter(child, depth + 1)
  );
}

function isSafeParameterObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (containsForbiddenParameter(value)) return false;
  try {
    const serialized = JSON.stringify(value);
    return typeof serialized === 'string' && Buffer.byteLength(serialized, 'utf8') <= 16 * 1024;
  } catch {
    return false;
  }
}

export type AdapterDecision =
  | { allowed: true; envelope: IntegrationEnvelope }
  | { allowed: false; code: 'ADAPTER_NOT_CONFIGURED' | 'UNAUTHORIZED' | 'INVALID_ENVELOPE' | 'ACTION_NOT_ALLOWED' | 'REQUEST_EXPIRED' };

function constantTimeTextEqual(left: string, right: string): boolean {
  const a = Buffer.from(left, 'utf8');
  const b = Buffer.from(right, 'utf8');
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

/**
 * Validates a bearer token without logging or returning credential material.
 * Callers must obtain expectedToken from a secret manager/environment, never a request field.
 */
export function verifyIntegrationBearerToken(authorization: unknown, expectedToken: string): boolean {
  if (typeof expectedToken !== 'string' || expectedToken.length < 32) return false;
  if (typeof authorization !== 'string') return false;
  const match = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/.exec(authorization);
  if (!match) return false;
  return constantTimeTextEqual(match[1], expectedToken);
}

export function validateIntegrationEnvelope(
  input: unknown,
  nowMs = Date.now(),
  maxAgeMs = 5 * 60 * 1000
): AdapterDecision {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { allowed: false, code: 'INVALID_ENVELOPE' };
  }
  try {
    if (Buffer.byteLength(JSON.stringify(input), 'utf8') > 64 * 1024) {
      return { allowed: false, code: 'INVALID_ENVELOPE' };
    }
  } catch {
    return { allowed: false, code: 'INVALID_ENVELOPE' };
  }
  const value = input as Record<string, unknown>;
  const actor = value.actor as Record<string, unknown> | null;
  const resource = value.resource as Record<string, unknown> | null;
  const parameters = value.parameters;

  if (
    value.schema_version !== '1' ||
    typeof value.request_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.request_id) ||
    typeof value.idempotency_key !== 'string' || !/^[A-Za-z0-9._:-]{16,128}$/.test(value.idempotency_key) ||
    !actor || actor.type !== 'service' || actor.id !== 'activepieces-adapter' ||
    typeof value.action !== 'string' ||
    !resource || typeof resource.type !== 'string' || !ALLOWED_RESOURCE_TYPES.has(resource.type) ||
    typeof resource.id !== 'string' || !/^[A-Za-z0-9._:-]{1,160}$/.test(resource.id) ||
    typeof value.requested_at !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.requested_at) ||
    !isSafeParameterObject(parameters)
  ) {
    return { allowed: false, code: 'INVALID_ENVELOPE' };
  }

  if (!(INTEGRATION_READ_ONLY_ACTIONS as readonly string[]).includes(value.action)) {
    return { allowed: false, code: 'ACTION_NOT_ALLOWED' };
  }

  const requestedAt = Date.parse(value.requested_at);
  if (!Number.isFinite(requestedAt) || new Date(requestedAt).toISOString() !== value.requested_at || requestedAt > nowMs + 30_000 || nowMs - requestedAt > maxAgeMs) {
    return { allowed: false, code: 'REQUEST_EXPIRED' };
  }

  return { allowed: true, envelope: value as unknown as IntegrationEnvelope };
}

/**
 * Stateless request gate only. Durable idempotency, resource ownership checks,
 * audit persistence, webhook signature validation and business authorization
 * must still be implemented by the API handler before any side effect.
 */
export function authorizeIntegrationRequest(args: {
  authorization: unknown;
  expectedToken: string;
  envelope: unknown;
  nowMs?: number;
}): AdapterDecision {
  if (typeof args.expectedToken !== 'string' || args.expectedToken.length < 32) {
    return { allowed: false, code: 'ADAPTER_NOT_CONFIGURED' };
  }
  if (!verifyIntegrationBearerToken(args.authorization, args.expectedToken)) {
    return { allowed: false, code: 'UNAUTHORIZED' };
  }
  return validateIntegrationEnvelope(args.envelope, args.nowMs);
}
