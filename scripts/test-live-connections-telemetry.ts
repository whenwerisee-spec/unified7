/**
 * Provider telemetry contract smoke test.
 * It verifies that an empty/unconfigured provider inventory is not written as
 * fabricated gateway heartbeat evidence.
 */
import { logLiveConnectionTelemetry, LIVE_GATEWAYS_TELEMETRY } from '../src/lib/live-connection-logger.js';

async function runLiveConnectionsTelemetryTest() {
  const result = await logLiveConnectionTelemetry();
  if (LIVE_GATEWAYS_TELEMETRY.length !== 0 || result.logged !== 0 || result.status !== 'NO_VERIFIED_PROVIDER_TELEMETRY') {
    throw new Error('Telemetry contract unexpectedly reported provider heartbeat evidence.');
  }
  console.log('PASS: no synthetic gateway heartbeat or account telemetry is emitted.');
}

runLiveConnectionsTelemetryTest().catch((err) => {
  console.error('Provider telemetry contract test failed:', err);
  process.exit(1);
});
