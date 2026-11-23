/**
 * Gateway telemetry persistence.
 *
 * No provider probes are currently implemented in this module. Keep the
 * exported collection empty until real, non-mutating probes return evidence.
 * Never manufacture latency, heartbeat, authentication, or settlement data.
 */
export interface ActiveConnectionTelemetry {
  gatewayId: string;
  gatewayName: string;
  connectionType: 'INTERBANK_RTGS' | 'WEB3_RPC' | 'REST_API' | 'WEBHOOK_LISTENER' | 'CARD_NETWORK';
  latencyMs?: number;
  status: string;
  lastHeartbeat?: string;
  details: string;
}

export const LIVE_GATEWAYS_TELEMETRY: ActiveConnectionTelemetry[] = [];

export async function logLiveConnectionTelemetry(): Promise<{ logged: number; status: string }> {
  return { logged: 0, status: 'NO_VERIFIED_GATEWAY_PROBES' };
}
