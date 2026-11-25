/**
 * Bounded, non-overlapping asset synchronization worker.
 *
 * Orchestration only: the host supplies authenticated targets and durable
 * persistence. This module never signs, broadcasts, trades, or mutates wallets.
 */
import type { EvmChainScanResult, EvmWatchTarget, EvmChainId } from './multi-chain-watch-sync';

export interface AssetSyncWorkerOptions {
  loadTargets: () => Promise<Record<EvmChainId, EvmWatchTarget[]>>;
  scan: (targets: Record<EvmChainId, EvmWatchTarget[]>) => Promise<EvmChainScanResult[]>;
  persist: (results: EvmChainScanResult[]) => Promise<void>;
  intervalMs?: number;
  retryBaseMs?: number;
  retryMaxMs?: number;
  onCycle?: (summary: AssetSyncCycleSummary) => void;
  onError?: (error: unknown) => void;
}

export interface AssetSyncCycleSummary {
  startedAt: string;
  finishedAt: string;
  chainCount: number;
  successfulChains: number;
  partialChains: number;
  failedChains: number;
  observations: number;
}

export interface AssetSyncWorker {
  runOnce(): Promise<AssetSyncCycleSummary>;
  start(): void;
  stop(): void;
  stopAndDrain(): Promise<void>;
  isRunning(): boolean;
}

export function createAssetSyncWorker(options: AssetSyncWorkerOptions): AssetSyncWorker {
  const intervalMs = options.intervalMs ?? 300_000;
  const retryBaseMs = options.retryBaseMs ?? 30_000;
  const retryMaxMs = options.retryMaxMs ?? 900_000;
  if (!Number.isInteger(intervalMs) || intervalMs < 30_000 || intervalMs > 3_600_000) {
    throw new Error('Asset sync interval must be between 30 seconds and 1 hour');
  }
  if (!Number.isInteger(retryBaseMs) || retryBaseMs < 1_000 ||
      !Number.isInteger(retryMaxMs) || retryMaxMs < retryBaseMs || retryMaxMs > 3_600_000) {
    throw new Error('Retry bounds must be integers between 1 second and 1 hour, with max >= base');
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  let active: Promise<AssetSyncCycleSummary> | undefined;
  let stopped = true;
  let consecutiveFailures = 0;

  const reportError = (error: unknown): void => {
    try { options.onError?.(error); } catch { /* telemetry callbacks cannot break worker lifecycle */ }
  };

  const runOnce = async (): Promise<AssetSyncCycleSummary> => {
    if (active) return active;
    const startedAt = new Date().toISOString();
    active = (async () => {
      const targets = await options.loadTargets();
      const results = await options.scan(targets);
      // Persistence must be append/upsert by user + chain + address + asset + block.
      // It must never overwrite wallet or financial-ledger source records.
      await options.persist(results);
      const summary: AssetSyncCycleSummary = {
        startedAt,
        finishedAt: new Date().toISOString(),
        chainCount: results.length,
        successfulChains: results.filter((item) => item.status === 'SUCCESS').length,
        partialChains: results.filter((item) => item.status === 'PARTIAL').length,
        failedChains: results.filter((item) => item.status === 'FAILED' || item.status === 'NOT_CONFIGURED').length,
        observations: results.reduce((sum, item) => sum + item.observations.length, 0)
      };
      consecutiveFailures = 0;
      try { options.onCycle?.(summary); } catch (error) { reportError(error); }
      return summary;
    })().catch((error) => {
      consecutiveFailures += 1;
      reportError(error);
      throw error;
    }).finally(() => {
      active = undefined;
    });
    return active;
  };

  const nextDelay = (): number => {
    if (consecutiveFailures === 0) return intervalMs;
    const exponent = Math.min(consecutiveFailures - 1, 20);
    return Math.min(retryMaxMs, retryBaseMs * (2 ** exponent));
  };

  const schedule = (delayMs: number): void => {
    if (stopped) return;
    timer = setTimeout(async () => {
      timer = undefined;
      try { await runOnce(); } catch { /* error is reported through onError */ }
      schedule(nextDelay());
    }, delayMs);
    (timer as any).unref?.();
  };

  const stop = (): void => {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = undefined;
  };

  return {
    runOnce,
    start(): void {
      if (!stopped) return;
      stopped = false;
      void runOnce().catch(() => undefined).finally(() => schedule(nextDelay()));
    },
    stop,
    async stopAndDrain(): Promise<void> {
      stop();
      if (active) {
        try { await active; } catch { /* failure has already been reported */ }
      }
    },
    isRunning(): boolean {
      return !stopped;
    }
  };
}
