import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = readFileSync(resolve(process.cwd(), 'server.ts'), 'utf8');

function section(startMarker: string, endMarker: string): string {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `Missing route marker: ${startMarker}`);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.ok(end > start, `Missing end marker after: ${startMarker}`);
  return source.slice(start, end);
}

const blockedRoutes = [
  ["app.post('/api/withdrawal/initiate'", "Bank callback endpoint is disabled", 'BANK_WITHDRAWAL_INITIATION_NOT_CONFIGURED'],
  ["app.post('/api/wise/payout'", "  // POST /api/wise/reconcile", 'WISE_PAYOUT_RECONCILIATION_NOT_READY'],
  ["app.post('/api/wise/reconcile'", "  // Balance verification previously", 'WISE_OWNERSHIP_RECONCILIATION_NOT_READY'],
  ["app.all(['/api/balance-verification'", "  // Transfer IDs are not authorization credentials", 'WISE_BALANCE_RECONCILIATION_NOT_READY'],
  ["app.get('/api/wise/transfer/:id'", "  // GET /api/wise/rate", 'WISE_TRANSFER_OWNERSHIP_NOT_VERIFIED'],
  ["app.post('/api/sync/resolve-discrepancy'", "  // ═══════════════════════════════════════════════════════════════════\n  // MISSING FRONTEND/BACKEND CONNECTIVITY ENDPOINTS", 'EXTERNAL_DISCREPANCY_PROOF_REQUIRED'],
] as const;

for (const [start, end, error] of blockedRoutes) {
  const block = section(start, end);
  assert.ok(block.includes('res.status(503)'), `${start} must fail closed with HTTP 503`);
  assert.ok(block.includes(error), `${start} must expose ${error}`);
  assert.ok(!block.includes('db.execute('), `${start} must not access ledger state in the disabled handler`);
  assert.ok(!block.includes('recordLedgerEntry('), `${start} must not write ledger entries`);
}

const pos = section("const rejectUnconfiguredPos", "  // POST /api/v1/interac/webhook");
assert.ok(pos.includes('CARD_ISSUER_ADAPTER_NOT_CONFIGURED'));
assert.ok(pos.includes('res.status(503)'));
assert.ok(!pos.includes('db.execute('), 'POS fallback must not mutate wallet or transaction tables');
assert.ok(!pos.includes('user_marcel_main'), 'POS fallback must not use a hardcoded user ID');
assert.ok(!pos.includes('2478350'), 'POS fallback must not use a hardcoded wallet balance');

const unified = section("  // Legacy unified sync combined unrelated provider totals", "  // Aggregated sync for high-speed frontend synchronization");
for (const route of ['/api/sync/unified', '/api/sovereign/sync-unified']) {
  assert.ok(unified.includes(route), `Missing fail-closed unified sync alias ${route}`);
}
assert.ok(unified.includes('UNIFIED_PROVIDER_RECONCILIATION_NOT_READY'));
assert.ok(unified.includes('res.status(503)'));
assert.ok(!unified.includes('db.execute('), 'Disabled unified sync must not create or update wallets/transactions');
assert.ok(!unified.includes('const PRICES'), 'Disabled unified sync must not value assets using fixed token prices');

const aggregate = section("app.get('/api/gateways/aggregated-sync'", "  // A locally generated digest cannot verify external bank clearance");
assert.ok(aggregate.includes('AGGREGATED_PROVIDER_SYNC_NOT_CONFIGURED'));
assert.ok(aggregate.includes('res.status(503)'));

console.log('Server financial guard source tests passed: bank initiation, Wise payout/reconciliation/status, POS debit, unified sync, aggregate sync, and discrepancy resolution remain fail-closed.');
