/**
 * Read-only provider connectivity audit.
 *
 * IMPORTANT:
 * - Public endpoint reachability is not account authentication.
 * - Credential presence is not proof of account access.
 * - Only adapters that complete a provider-authenticated, read-only request
 *   may report AUTHENTICATED.
 * - No order, transfer, payment, or account mutation is performed here.
 */
import { checkCoinbaseHealth } from '../src/lib/coinbase-service.js';
import { getWiseApiToken } from '../src/lib/wise-env.js';
import { fetchShakepayStatus } from './shakepay-integration.js';

export type GatewayCheckStatus =
  | 'AUTHENTICATED'
  | 'API_REACHABLE'
  | 'NOT_CONFIGURED'
  | 'AUTH_FAILED'
  | 'PERMISSION_DENIED'
  | 'DEGRADED'
  | 'UNAVAILABLE'
  | 'UNKNOWN';

export type GatewayAuthEvidence =
  | 'AUTHENTICATED_READ_ONLY'
  | 'CREDENTIALS_MISSING'
  | 'CREDENTIALS_PRESENT_NOT_TESTED'
  | 'PUBLIC_ENDPOINT_ONLY'
  | 'PUBLIC_STATUS_FEED'
  | 'AUTH_NOT_SUPPORTED_BY_SAFE_CHECK';

export interface GatewayHealthStatus {
  gateway: string;
  category: 'banking' | 'crypto_exchange' | 'on_ramp' | 'remittance' | 'status_feed';
  endpoint: string;
  status: GatewayCheckStatus;
  authentication: GatewayAuthEvidence;
  httpStatus?: number;
  latencyMs?: number;
  lastChecked: number;
  details: string;
}

async function probePublicGet(endpoint: string, timeoutMs = 8000): Promise<{
  ok: boolean;
  status: number;
  latencyMs: number;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    // Consume but never retain provider response bodies.
    await response.arrayBuffer();
    return { ok: response.ok, status: response.status, latencyMs: Date.now() - started };
  } finally {
    clearTimeout(timeout);
  }
}

async function publicEndpointStatus(
  gateway: GatewayHealthStatus['gateway'],
  category: GatewayHealthStatus['category'],
  endpoint: string
): Promise<GatewayHealthStatus> {
  const lastChecked = Date.now();
  try {
    const result = await probePublicGet(endpoint);
    return {
      gateway, category, endpoint,
      status: result.ok ? 'API_REACHABLE' : (result.status === 401 || result.status === 403 ? 'UNKNOWN' : 'DEGRADED'),
      authentication: 'PUBLIC_ENDPOINT_ONLY',
      httpStatus: result.status,
      latencyMs: result.latencyMs,
      lastChecked,
      details: result.ok
        ? 'Public read-only endpoint responded. Account authentication and permissions were not tested.'
        : 'Public endpoint responded with a non-success status. Account authentication was not tested.'
    };
  } catch {
    return {
      gateway, category, endpoint,
      status: 'UNAVAILABLE',
      authentication: 'PUBLIC_ENDPOINT_ONLY',
      latencyMs: Date.now() - lastChecked,
      lastChecked,
      details: 'Public read-only endpoint could not be reached within the check window.'
    };
  }
}

function configuredStatus(
  gateway: GatewayHealthStatus['gateway'],
  category: GatewayHealthStatus['category'],
  endpoint: string,
  configured: boolean,
  now: number
): GatewayHealthStatus {
  return {
    gateway, category, endpoint,
    status: configured ? 'UNKNOWN' : 'NOT_CONFIGURED',
    authentication: configured ? 'CREDENTIALS_PRESENT_NOT_TESTED' : 'CREDENTIALS_MISSING',
    lastChecked: now,
    details: configured
      ? 'Credential variables appear present, but this audit has no safe authenticated read-only adapter for this provider.'
      : 'Required credential variables are not configured. No provider account access is inferred.'
  };
}

export interface GatewayHealthOptions {
  /** Enable only behind authenticated + MFA-protected admin routes. */
  includeAuthenticatedChecks?: boolean;
}

export async function checkAllNonStripeGateways(
  options: GatewayHealthOptions = {}
): Promise<GatewayHealthStatus[]> {
  const includeAuthenticatedChecks = options.includeAuthenticatedChecks === true;
  const now = Date.now();
  const statuses: GatewayHealthStatus[] = [];

  // Never expose credential-presence metadata on the public endpoint.
  // The administrator-only path can report configuration without requesting
  // account data or attempting a state-changing operation.
  statuses.push(includeAuthenticatedChecks
    ? configuredStatus(
        'plaid', 'banking', 'https://production.plaid.com',
        Boolean(process.env.PLAID_CLIENT_ID?.trim() && process.env.PLAID_SECRET?.trim()), now
      )
    : {
        gateway: 'plaid', category: 'banking', endpoint: 'https://production.plaid.com',
        status: 'UNKNOWN', authentication: 'AUTH_NOT_SUPPORTED_BY_SAFE_CHECK',
        lastChecked: now,
        details: 'Provider credentials and account access are not disclosed by the public health endpoint.'
      }
  );

  // Public GET probes establish API reachability only, never account access.
  const publicChecks = await Promise.all([
    publicEndpointStatus('binance', 'crypto_exchange', 'https://api.binance.com/api/v3/ping'),
    publicEndpointStatus('kraken', 'crypto_exchange', 'https://api.kraken.com/0/public/Time'),
    publicEndpointStatus('okx', 'crypto_exchange', 'https://www.okx.com/api/v5/public/time'),
    publicEndpointStatus('gemini', 'crypto_exchange', 'https://api.gemini.com/v1/symbols')
  ]);
  statuses.push(...publicChecks);

  // These providers do not have a safe read-only adapter in this audit.
  // Do not guess their environment-variable names or infer credential state.
  for (const provider of [
    { gateway: 'cryptocom', category: 'crypto_exchange' as const, endpoint: 'https://api.crypto.com/exchange/v1' },
    { gateway: 'circle', category: 'banking' as const, endpoint: 'https://api.circle.com/v1' },
    { gateway: 'transak', category: 'on_ramp' as const, endpoint: 'https://api.transak.com/api/v2' },
    { gateway: 'moonpay', category: 'on_ramp' as const, endpoint: 'https://api.moonpay.com/v3' }
  ]) {
    statuses.push({
      ...provider,
      status: 'UNKNOWN',
      authentication: 'AUTH_NOT_SUPPORTED_BY_SAFE_CHECK',
      lastChecked: now,
      details: 'No authenticated read-only adapter is available in this audit. Credential presence and account access are unknown.'
    });
  }

  // Credentialed checks are opt-in and must only be called by a protected
  // administrator route. The public endpoint reveals neither credentials nor
  // account configuration.
  if (!includeAuthenticatedChecks) {
    statuses.push({
      gateway: 'coinbase', category: 'crypto_exchange',
      endpoint: 'https://api.coinbase.com/api/v3/brokerage/accounts',
      status: 'UNKNOWN', authentication: 'AUTH_NOT_SUPPORTED_BY_SAFE_CHECK',
      lastChecked: Date.now(),
      details: 'Provider credentials and account access are not disclosed by the public health endpoint.'
    });
    statuses.push({
      gateway: 'wise', category: 'remittance', endpoint: 'https://api.wise.com/v1/profiles',
      status: 'UNKNOWN', authentication: 'AUTH_NOT_SUPPORTED_BY_SAFE_CHECK',
      lastChecked: Date.now(),
      details: 'Provider credentials and account access are not disclosed by the public health endpoint.'
    });
  } else {
    // Coinbase: existing adapter signs a GET /accounts request. Expose only
    // status metadata; never return raw provider payloads or credential details.
    try {
      const health = await checkCoinbaseHealth();
      const authenticated = health.isConfigured && health.isValid;
      const httpStatus = typeof health.status === 'number' ? health.status : undefined;
      statuses.push({
        gateway: 'coinbase',
        category: 'crypto_exchange',
        endpoint: 'https://api.coinbase.com/api/v3/brokerage/accounts',
        status: authenticated
          ? 'AUTHENTICATED'
          : (!health.isConfigured ? 'NOT_CONFIGURED'
            : httpStatus === 401 ? 'AUTH_FAILED'
            : httpStatus === 403 ? 'PERMISSION_DENIED'
            : 'DEGRADED'),
        authentication: authenticated ? 'AUTHENTICATED_READ_ONLY'
          : (!health.isConfigured ? 'CREDENTIALS_MISSING' : 'CREDENTIALS_PRESENT_NOT_TESTED'),
        httpStatus,
        lastChecked: Date.now(),
        details: authenticated
          ? 'Coinbase authenticated read-only accounts request succeeded. No account details were returned by this audit.'
          : (!health.isConfigured
            ? 'Coinbase credentials are missing or invalid.'
            : 'Coinbase authenticated read-only request did not succeed. See protected server diagnostics; secrets and raw response bodies are omitted.')
      });
    } catch {
      statuses.push({
        gateway: 'coinbase', category: 'crypto_exchange',
        endpoint: 'https://api.coinbase.com/api/v3/brokerage/accounts',
        status: 'DEGRADED', authentication: 'CREDENTIALS_PRESENT_NOT_TESTED',
        lastChecked: Date.now(),
        details: 'Coinbase read-only health adapter failed. No account access is confirmed.'
      });
    }
  
    // Wise: /v1/profiles is an authenticated read-only endpoint. Consume the
    // response without retaining profile identifiers or personal information.
    const wiseToken = getWiseApiToken();
    if (!wiseToken) {
      statuses.push(configuredStatus(
        'wise', 'remittance', 'https://api.wise.com/v1/profiles', false, Date.now()
      ));
    } else {
      const endpoint = 'https://api.wise.com/v1/profiles';
      const checkedAt = Date.now();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(endpoint, {
          method: 'GET',
          headers: { Accept: 'application/json', Authorization: `Bearer ${wiseToken}` },
          signal: controller.signal
        });
        await response.arrayBuffer();
        statuses.push({
          gateway: 'wise', category: 'remittance', endpoint,
          status: response.ok ? 'AUTHENTICATED'
            : response.status === 401 ? 'AUTH_FAILED'
            : response.status === 403 ? 'PERMISSION_DENIED' : 'DEGRADED',
          authentication: response.ok ? 'AUTHENTICATED_READ_ONLY' : 'CREDENTIALS_PRESENT_NOT_TESTED',
          httpStatus: response.status,
          latencyMs: Date.now() - checkedAt,
          lastChecked: checkedAt,
          details: response.ok
            ? 'Wise authenticated read-only profiles request succeeded. Profile contents were discarded.'
            : 'Wise authenticated read-only request did not succeed. Response body and credentials were discarded.'
        });
      } catch {
        statuses.push({
          gateway: 'wise', category: 'remittance', endpoint,
          status: 'UNAVAILABLE', authentication: 'CREDENTIALS_PRESENT_NOT_TESTED',
          latencyMs: Date.now() - checkedAt, lastChecked: checkedAt,
          details: 'Wise authenticated read-only endpoint could not be reached.'
        });
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  // Shakepay's public status page is a service-status feed, not an account API.
  try {
    const summary = await fetchShakepayStatus();
    statuses.push({
      gateway: 'shakepay', category: 'status_feed',
      endpoint: 'https://status.shakepay.com/api/v2/summary.json',
      status: summary.status?.indicator === 'none' ? 'API_REACHABLE' : 'DEGRADED',
      authentication: 'PUBLIC_STATUS_FEED',
      lastChecked: summary.lastChecked,
      details: `Public status feed: ${summary.status?.description || 'No description supplied'}. This does not verify a Shakepay account or API credentials.`
    });
  } catch {
    statuses.push({
      gateway: 'shakepay', category: 'status_feed',
      endpoint: 'https://status.shakepay.com/api/v2/summary.json',
      status: 'UNAVAILABLE', authentication: 'PUBLIC_STATUS_FEED',
      lastChecked: Date.now(),
      details: 'Shakepay public status feed could not be reached.'
    });
  }

  return statuses;
}
