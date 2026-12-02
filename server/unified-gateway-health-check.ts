/**
 * Unified Gateway Health & Integration Evidence Audit.
 * This report distinguishes public status-page checks from authenticated account connectivity.
 */
import { checkAllNonStripeGateways } from './non-stripe-gateways-health.js';
import { getMaintenanceStatus } from './maintenance-admin.js';
import { getBitcoinRpcConfig } from './bitcoin-rpc-client.js';

export async function runUnifiedGatewayHealthAudit() {
  console.log('=== UNIFIED GATEWAY HEALTH & EVIDENCE AUDIT ===');

  const maintenance = getMaintenanceStatus();
  console.log(`[MAINTENANCE MODE] Enabled: ${maintenance.enabled} | Reason: ${maintenance.reason}`);

  const gateways = await checkAllNonStripeGateways();
  const statusCounts = gateways.reduce<Record<string, number>>((counts, gateway) => {
    counts[gateway.status] = (counts[gateway.status] || 0) + 1;
    return counts;
  }, {});

  console.log(`[GATEWAYS AUDIT] Audited ${gateways.length} provider records:`);
  for (const gateway of gateways) {
    console.log(` - [${gateway.category}] ${gateway.gateway} -> ${gateway.status}; evidence=${gateway.evidence}`);
  }

  const btcConfig = getBitcoinRpcConfig();
  const btcRpcConfigured = Boolean(btcConfig.url);

  console.log(`[BLOCKCHAIN] Bitcoin RPC endpoint configured: ${btcRpcConfigured}; live RPC handshake not performed by this audit.`);
  console.log('[AUDIT COMPLETE] No provider account is declared connected without an authenticated provider-specific probe.');

  return {
    maintenance,
    gatewaysCount: gateways.length,
    statusCounts,
    btcRpcConfigured,
    accountConnectivityVerified: false,
  };
}
