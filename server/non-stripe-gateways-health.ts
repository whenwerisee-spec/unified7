/**
 * Provider health inventory.
 *
 * This module intentionally does not equate a public status page, configured
 * endpoint, or mounted route with an authenticated provider connection.
 * Provider-specific authenticated read-only adapters must be added before a
 * provider can be reported as connected or capability-verified.
 */

export type GatewayHealthState =
  | 'NOT_CONFIGURED'
  | 'UNKNOWN'
  | 'DEGRADED'
  | 'MAINTENANCE'
  | 'STATUS_PAGE_OPERATIONAL'
  | 'AUTHENTICATED'
  | 'CAPABILITY_VERIFIED';

export interface GatewayHealthStatus {
  gateway: string;
  category: 'banking' | 'crypto_exchange' | 'on_ramp' | 'remittance' | 'status_feed' | 'blockchain_node';
  endpoint: string;
  status: GatewayHealthState;
  lastChecked: number | null;
  evidence: string;
}

const PROVIDERS = [
  { gateway: 'plaid', category: 'banking', endpoint: 'https://production.plaid.com' },
  { gateway: 'binance', category: 'crypto_exchange', endpoint: 'https://api.binance.com' },
  { gateway: 'kraken', category: 'crypto_exchange', endpoint: 'https://api.kraken.com' },
  { gateway: 'cryptocom', category: 'crypto_exchange', endpoint: 'https://api.crypto.com' },
  { gateway: 'okx', category: 'crypto_exchange', endpoint: 'https://www.okx.com' },
  { gateway: 'gemini', category: 'crypto_exchange', endpoint: 'https://api.gemini.com' },
  { gateway: 'circle', category: 'banking', endpoint: 'https://api.circle.com' },
  { gateway: 'coinbase', category: 'crypto_exchange', endpoint: 'https://api.coinbase.com' },
  { gateway: 'transak', category: 'on_ramp', endpoint: 'https://api.transak.com' },
  { gateway: 'moonpay', category: 'on_ramp', endpoint: 'https://api.moonpay.com' },
  { gateway: 'wise', category: 'remittance', endpoint: 'https://api.wise.com' },
] as const;

export async function checkAllNonStripeGateways(): Promise<GatewayHealthStatus[]> {
  const inventory: GatewayHealthStatus[] = PROVIDERS.map(provider => ({
    ...provider,
    status: 'UNKNOWN',
    lastChecked: null,
    evidence: 'No authenticated provider-specific read-only handshake has been implemented for this inventory entry.'
  }));

  // A public status page reports the provider's general service condition only.
  // It does not authenticate this application's account or prove API access.
  try {
    const response = await fetch('https://status.shakepay.com/api/v2/summary.json', {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error(`Status page HTTP ${response.status}`);
    const summary = await response.json() as { status?: { indicator?: string } };
    inventory.push({
      gateway: 'shakepay',
      category: 'status_feed',
      endpoint: 'https://status.shakepay.com/api/v2/summary.json',
      status: summary.status?.indicator === 'none' ? 'STATUS_PAGE_OPERATIONAL' : 'DEGRADED',
      lastChecked: Date.now(),
      evidence: 'Public Shakepay status-page response only; not an authenticated account/API handshake.'
    });
  } catch {
    inventory.push({
      gateway: 'shakepay',
      category: 'status_feed',
      endpoint: 'https://status.shakepay.com/api/v2/summary.json',
      status: 'UNKNOWN',
      lastChecked: Date.now(),
      evidence: 'Public status-page check failed; account connectivity is not established.'
    });
  }

  return inventory;
}
