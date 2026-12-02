/**
 * Unified Gateway Comprehensive Health & Integration Verification Script
 * For mlaframboisemm-dotcom/unified
 */

import { checkAllNonStripeGateways } from './non-stripe-gateways-health.js';
import { getMaintenanceStatus } from './maintenance-admin.js';
import { getLocalBitcoinBlockchainInfo } from './bitcoin-rpc-client.js';

export async function runUnifiedGatewayHealthAudit() {
  console.log('=== UNIFIED GATEWAY COMPREHENSIVE HEALTH AUDIT ===');
  
  const maintenance = getMaintenanceStatus();
  console.log(`[MAINTENANCE MODE] Enabled: ${maintenance.enabled} | Reason: ${maintenance.reason}`);

  const gateways = await checkAllNonStripeGateways();
  console.log(`[GATEWAYS AUDIT] Audited ${gateways.length} production non-Stripe rails:`);
  for (const g of gateways) {
    console.log(` - [${g.category}] ${g.gateway} -> ${g.status} (${g.endpoint})`);
  }

  const bitcoinNode = await getLocalBitcoinBlockchainInfo();
  console.log(`[BLOCKCHAIN] Bitcoin Core RPC: ${bitcoinNode.connected ? 'CONNECTED' : 'NOT_CONNECTED'}`);
  if (bitcoinNode.connected) {
    console.log(`[BLOCKCHAIN] Chain: ${bitcoinNode.chain}; blocks: ${bitcoinNode.blocks}; headers: ${bitcoinNode.headers}`);
  } else {
    console.log(`[BLOCKCHAIN] Evidence: ${bitcoinNode.error}`);
  }

  const authenticatedProviderCount = gateways.filter(g => g.status === 'AUTHENTICATED' || g.status === 'CAPABILITY_VERIFIED').length;
  console.log(`=== AUDIT COMPLETE: ${authenticatedProviderCount} PROVIDERS AUTHENTICATED; ${bitcoinNode.connected ? 'BITCOIN RPC CONNECTED' : 'BITCOIN RPC NOT CONNECTED'} ===`);
  return { maintenance, gatewaysCount: gateways.length, authenticatedProviderCount, bitcoinNode };
}
