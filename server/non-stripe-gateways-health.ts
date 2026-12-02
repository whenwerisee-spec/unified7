/**
 * Non-Stripe Gateway Health & Integration Audit Module.
 *
 * A provider's public API hostname is not proof that this application has
 * credentials, an authenticated account session, or permission to transact.
 * Until an authenticated provider-specific probe exists, report UNVERIFIED.
 */
import { fetchShakepayStatus } from './shakepay-integration.js';

export type GatewayEvidence = 'not_probed' | 'public_status_page';

export interface GatewayHealthStatus {
  gateway: string;
  category: 'banking' | 'crypto_exchange' | 'on_ramp' | 'remittance' | 'status_feed';
  endpoint: string;
  status: 'operational' | 'degraded' | 'maintenance' | 'connected' | 'unverified';
  evidence: GatewayEvidence;
  lastChecked: number;
}

export async function checkAllNonStripeGateways(): Promise<GatewayHealthStatus[]> {
  const now = Date.now();
  const statuses: GatewayHealthStatus[] = [
    { gateway: 'plaid', category: 'banking', endpoint: 'https://production.plaid.com/v2', status: 'unverified', evidence: 'not_probed', lastChecked: now },
    { gateway: 'binance', category: 'crypto_exchange', endpoint: 'https://api.binance.com/api/v3', status: 'unverified', evidence: 'not_probed', lastChecked: now },
    { gateway: 'kraken', category: 'crypto_exchange', endpoint: 'https://api.kraken.com/0', status: 'unverified', evidence: 'not_probed', lastChecked: now },
    { gateway: 'cryptocom', category: 'crypto_exchange', endpoint: 'https://api.crypto.com/v2', status: 'unverified', evidence: 'not_probed', lastChecked: now },
    { gateway: 'okx', category: 'crypto_exchange', endpoint: 'https://www.okx.com/api/v5', status: 'unverified', evidence: 'not_probed', lastChecked: now },
    { gateway: 'gemini', category: 'crypto_exchange', endpoint: 'https://api.gemini.com/v1', status: 'unverified', evidence: 'not_probed', lastChecked: now },
    { gateway: 'circle', category: 'banking', endpoint: 'https://api.circle.com/v1', status: 'unverified', evidence: 'not_probed', lastChecked: now },
    { gateway: 'coinbase', category: 'crypto_exchange', endpoint: 'https://api.developer.coinbase.com', status: 'unverified', evidence: 'not_probed', lastChecked: now },
    { gateway: 'transak', category: 'on_ramp', endpoint: 'https://api.transak.com/api/v2', status: 'unverified', evidence: 'not_probed', lastChecked: now },
    { gateway: 'moonpay', category: 'on_ramp', endpoint: 'https://api.moonpay.com/v3', status: 'unverified', evidence: 'not_probed', lastChecked: now },
    { gateway: 'wise', category: 'remittance', endpoint: 'https://api.wise.com/v3', status: 'unverified', evidence: 'not_probed', lastChecked: now },
  ];

  try {
    const shakepaySummary = await fetchShakepayStatus();
    statuses.push({
      gateway: 'shakepay',
      category: 'status_feed',
      endpoint: 'https://status.shakepay.com/api/v2/summary.json',
      status: shakepaySummary.status?.indicator === 'none' ? 'operational' : 'degraded',
      evidence: 'public_status_page',
      lastChecked: Date.now(),
    });
  } catch {
    statuses.push({
      gateway: 'shakepay',
      category: 'status_feed',
      endpoint: 'https://status.shakepay.com/api/v2/summary.json',
      status: 'degraded',
      evidence: 'public_status_page',
      lastChecked: Date.now(),
    });
  }

  return statuses;
}
