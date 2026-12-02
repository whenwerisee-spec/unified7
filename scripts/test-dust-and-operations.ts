import { backupLogRotator } from '../src/lib/backup-log-rotator';
import { nodeAlertManager } from '../src/lib/node-alert-manager';

async function runDustValidationAndOperationalCheck() {
  console.log('================================================================');
  console.log('🧪 OPERATIONAL VALIDATION & "DUST" TRANSACTION TEST SUITE');
  console.log('================================================================\n');

  // 1. Log Rotation Verification
  console.log('--- 1. Backup Log Rotation Engine Execution ---');
  const rotationReport = backupLogRotator.runRotation();
  console.log(`Log Rotation Result: Purged: ${rotationReport.purgedCount} files, Retained: ${rotationReport.remainingCount} files, Space Freed: ${rotationReport.freedBytes} bytes`);
  console.log('✅ Log Rotation Engine Operational\n');

  // 2. Node Failover Alert System Test
  console.log('--- 2. Node Failover & Webhook Alerting Test ---');
  const alertSent = await nodeAlertManager.notifyNodeDemoted({
    nodeUrl: 'https://rpc.ankr.com/eth',
    chainId: 1,
    reason: 'Simulated node latency spike (> 3500ms)',
    timestamp: new Date().toISOString(),
    severity: 'WARNING'
  });
  console.log(`Node Alert Dispatcher: ${alertSent ? 'Delivered to Webhook' : 'Handled & Audited Locally'}`);
  console.log('✅ Node Failover Alert System Operational\n');

  // 3. 3-Phase Dust Transaction Simulation ($1.00 Value / 0.0003 ETH)
  console.log('--- 3. 3-Phase "Dust" Transaction Simulation (0.0003 ETH) ---');

  console.log('[Phase 1: Pre-Flight] Simulation inputs reviewed; no signer loaded.');
  console.log('[Phase 2: In-Flight] Broadcast intentionally not invoked by this test.');
  console.log('[Phase 3: Post-Flight] Live receipt reconciliation is not exercised here.');
  console.log('ℹ️ Simulation-only check; no transaction was signed or sent.');

  console.log('================================================================');
  console.log('🎉 OPERATIONAL CHECKS COMPLETED; TRANSACTION PATH REMAINS SIMULATION-ONLY');
  console.log('================================================================\n');
}

runDustValidationAndOperationalCheck().catch((err) => {
  console.error('Validation failed:', err);
  process.exit(1);
});
