import assert from 'node:assert/strict';
import { createAssetSyncWorker } from '../src/lib/asset-sync-worker';
import type { EvmChainScanResult } from '../src/lib/multi-chain-watch-sync';

const emptyTargets = { 1: [], 10: [], 42161: [], 8453: [] } as any;
const success: EvmChainScanResult[] = [{
  chainId: 10, chainName: 'Optimism', status: 'SUCCESS', observations: [], errors: []
}];

async function main() {
  let loads = 0, scans = 0, persists = 0;
  const worker = createAssetSyncWorker({
    intervalMs: 30_000,
    loadTargets: async () => { loads++; return emptyTargets; },
    scan: async () => { scans++; return success; },
    persist: async (results) => { persists++; assert.equal(results, success); }
  });
  const summary = await worker.runOnce();
  assert.equal(loads, 1);
  assert.equal(scans, 1);
  assert.equal(persists, 1);
  assert.equal(summary.successfulChains, 1);
  assert.equal(summary.observations, 0);
  assert.throws(() => createAssetSyncWorker({
    intervalMs: 1, loadTargets: async () => emptyTargets,
    scan: async () => success, persist: async () => undefined
  }), /between 30 seconds and 1 hour/);
  assert.throws(() => createAssetSyncWorker({
    retryBaseMs: 60_000, retryMaxMs: 30_000,
    loadTargets: async () => emptyTargets, scan: async () => success,
    persist: async () => undefined
  }), /Retry bounds/);

  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let concurrent = 0, maxConcurrent = 0;
  const guarded = createAssetSyncWorker({
    loadTargets: async () => emptyTargets,
    scan: async () => {
      concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent);
      await gate; concurrent--;
      return success;
    },
    persist: async () => undefined
  });
  const a = guarded.runOnce();
  const b = guarded.runOnce();
  assert.equal(a, b, 'concurrent callers share the same in-flight promise');
  release();
  await Promise.all([a, b]);
  assert.equal(maxConcurrent, 1, 'overlapping cycles must share one in-flight scan');

  let finishDrain!: () => void;
  const drainGate = new Promise<void>((resolve) => { finishDrain = resolve; });
  const draining = createAssetSyncWorker({
    loadTargets: async () => emptyTargets,
    scan: async () => { await drainGate; return success; },
    persist: async () => undefined
  });
  const inFlight = draining.runOnce();
  let drained = false;
  const stopping = draining.stopAndDrain().then(() => { drained = true; });
  await Promise.resolve();
  assert.equal(drained, false, 'stopAndDrain waits for an active cycle');
  finishDrain();
  await Promise.all([inFlight, stopping]);
  assert.equal(drained, true);
  assert.equal(draining.isRunning(), false);

  draining.start();
  assert.equal(draining.isRunning(), true, 'start activates the worker');
  draining.start();
  await draining.stopAndDrain();
  assert.equal(draining.isRunning(), false, 'stopAndDrain stops the worker');
  draining.start();
  assert.equal(draining.isRunning(), true, 'worker can restart after a clean drain');
  await draining.stopAndDrain();
  assert.equal(draining.isRunning(), false, 'restarted worker can drain again');

  console.log('PASS: asset sync worker validates bounds, prevents overlap, and drains safely.');
}
void main();
