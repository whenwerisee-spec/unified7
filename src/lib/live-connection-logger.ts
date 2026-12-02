/**
 * Connection telemetry contract.
 *
 * No synthetic gateway inventory, heartbeat, latency, account balance, or
 * reconciliation claim is generated here. Entries must be supplied by real
 * provider-specific adapters after a successful check.
 */

export interface ActiveConnectionTelemetry {
  gatewayId: string;
  gatewayName: string;
  connectionType: 'INTERBANK_RTGS' | 'WEB3_RPC' | 'REST_API' | 'WEBHOOK_LISTENER' | 'CARD_NETWORK';
  latencyMs?: number;
  status: 'NOT_CONFIGURED' | 'UNKNOWN' | 'NETWORK_UNREACHABLE' | 'AUTH_FAILED' | 'API_REACHABLE' | 'AUTHENTICATED' | 'CAPABILITY_VERIFIED' | 'DEGRADED';
  lastHeartbeat?: string;
  details: string;
}

/** Empty until real provider adapters supply evidence-backed telemetry. */
export const LIVE_GATEWAYS_TELEMETRY: ActiveConnectionTelemetry[] = [];

export async function logLiveConnectionTelemetry(): Promise<{ logged: number; status: string }> {
  // Deliberately do not persist fabricated heartbeats as audit evidence.
  return { logged: 0, status: 'NO_VERIFIED_PROVIDER_TELEMETRY' };
}
