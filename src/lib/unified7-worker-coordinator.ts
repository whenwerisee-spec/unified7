/**
 * Opt-in worker coordinator.
 *
 * This is a scheduling primitive, not an autonomous code-execution agent.
 * Only explicitly registered handlers run. No shell, eval, dynamic imports,
 * repository writes, provider calls, or financial operations are provided.
 */
import { randomUUID } from 'node:crypto';
import { UNIFIED7_ENGINEERING_WORKERS } from './engineering-worker-catalog.js';
import { decideWorkerTaskPolicy, type WorkerTaskRisk } from './worker-control-plane-contract.js';
import { SqliteWorkerQueue, type QueueJob } from './sqlite-worker-queue.js';

export type WorkerHandler = (job: Readonly<QueueJob>, signal?: AbortSignal) => Promise<void>;
export interface WorkerRuntimeOptions {
  processId?: string;
  leaseMs?: number;
  heartbeatIntervalMs?: number;
  pollIntervalMs?: number;
  maxConcurrentPerWorker?: number;
}

export class Unified7WorkerCoordinator {
  private readonly processId: string;
  private readonly handlers = new Map<string, WorkerHandler>();
  private stopped = true;
  private scheduler?: ReturnType<typeof setInterval>;
  private readonly activeByWorker = new Map<string, number>();
  private readonly inFlight = new Set<Promise<void>>();
  private readonly lastHeartbeatAt = new Map<string, number>();

  constructor(
    private readonly queue: SqliteWorkerQueue,
    private readonly options: WorkerRuntimeOptions = {},
  ) {
    this.processId = options.processId ?? randomUUID();
  }

  registerHandler(workerId: string, handler: WorkerHandler): void {
    const worker = UNIFIED7_ENGINEERING_WORKERS.find(item => item.id === workerId);
    if (!worker) throw new Error('UNKNOWN_WORKER_ID');
    if (this.handlers.has(workerId)) throw new Error('WORKER_HANDLER_ALREADY_REGISTERED');
    this.handlers.set(workerId, handler);
  }

  private async recordHeartbeat(workerId: string, status: string, now: number, currentJobId?: string): Promise<void> {
    this.lastHeartbeatAt.set(workerId, now);
    try {
      await this.queue.heartbeat(workerId, this.processId, status, now, currentJobId);
    } catch (error) {
      if (this.lastHeartbeatAt.get(workerId) === now) this.lastHeartbeatAt.delete(workerId);
      throw error;
    }
  }

  private async heartbeatIfDue(workerId: string, now: number): Promise<void> {
    const interval = Math.max(1_000, Math.floor(this.options.heartbeatIntervalMs ?? 15_000));
    const last = this.lastHeartbeatAt.get(workerId);
    if (last === undefined || now - last >= interval) await this.recordHeartbeat(workerId, 'POLLING', now);
  }

  async runOne(workerId: string, now = Date.now()): Promise<boolean> {
    if (this.stopped) throw new Error('WORKER_COORDINATOR_NOT_STARTED');
    const worker = UNIFIED7_ENGINEERING_WORKERS.find(item => item.id === workerId);
    const handler = this.handlers.get(workerId);
    if (!worker || !handler) throw new Error('WORKER_HANDLER_NOT_REGISTERED');

    await this.heartbeatIfDue(workerId, now);
    const job = await this.queue.claim(
      worker.id,
      worker.queue,
      this.processId,
      this.options.leaseMs ?? 60_000,
      now,
    );
    if (!job) return false;
    // A stop may race with an in-flight claim. Return the lease to the queue
    // before dispatch so shutdown never starts newly claimed work.
    if (this.stopped) {
      await this.queue.releaseLease(job.id, this.processId, job.leaseToken ?? '', Date.now());
      return false;
    }
    // Defense in depth: never dispatch a row to a handler unless both its
    // registered worker identity and queue match the catalog entry.
    if (job.workerId !== worker.id || job.queue !== worker.queue) {
      await this.queue.awaitApproval(job.id, this.processId, job.leaseToken ?? '', randomUUID(), now);
      await this.recordHeartbeat(workerId, 'BLOCKED_WORKER_IDENTITY_MISMATCH', now, job.id);
      return true;
    }

    const knownRisks = new Set<WorkerTaskRisk>(['RESEARCH', 'NON_PRODUCTION_BUILD', 'PRODUCTION_CHANGE', 'FINANCIAL_WRITE', 'WALLET_SIGNING', 'SECRET_CHANGE', 'IDENTITY_OR_KYC_CHANGE', 'DESTRUCTIVE_DATA_CHANGE', 'PAID_INFRASTRUCTURE']);
    if (!knownRisks.has(job.risk as WorkerTaskRisk)) {
      await this.queue.awaitApproval(job.id, this.processId, job.leaseToken ?? '', randomUUID(), now);
      await this.recordHeartbeat(workerId, 'BLOCKED_UNKNOWN_RISK', now, job.id);
      return true;
    }
    const decision = decideWorkerTaskPolicy(worker.autonomy, job.risk as WorkerTaskRisk, false);
    if (!decision.allowed) {
      await this.queue.awaitApproval(job.id, this.processId, job.leaseToken ?? '', randomUUID(), now);
      await this.recordHeartbeat(workerId, 'BLOCKED_BY_POLICY', now, job.id);
      return true;
    }

    await this.queue.markRunning(job.id, this.processId, job.leaseToken ?? '', now);
    await this.recordHeartbeat(workerId, 'EXECUTING', now, job.id);
    const abortController = new AbortController();
    let leaseLost = false;
    const leaseMs = this.options.leaseMs ?? 60_000;
    const renewalMs = Math.max(50, Math.floor(leaseMs / 3));
    const renewal = setInterval(() => {
      void this.queue.renewLease(job.id, this.processId, job.leaseToken ?? '', leaseMs, Date.now())
        .catch(() => {
          leaseLost = true;
          abortController.abort(new Error('WORKER_LEASE_LOST'));
        });
    }, renewalMs);
    try {
      await handler(job, abortController.signal);
      if (leaseLost) throw new Error('WORKER_LEASE_LOST');
      await this.queue.complete(job.id, this.processId, job.leaseToken ?? '', Date.now());
      await this.recordHeartbeat(workerId, 'IDLE', Date.now());
    } catch {
      if (!leaseLost) {
        await this.queue.fail(job.id, this.processId, job.leaseToken ?? '', 'HANDLER_EXECUTION_FAILED', Date.now())
          .catch(() => undefined);
      }
      await this.recordHeartbeat(workerId, leaseLost ? 'LEASE_LOST' : 'ERROR', Date.now(), job.id);
      throw new Error(leaseLost ? 'WORKER_LEASE_LOST' : 'WORKER_HANDLER_EXECUTION_FAILED');
    } finally {
      clearInterval(renewal);
    }
    return true;
  }

  private dispatchRegisteredWorkers(): void {
    if (this.stopped) return;
    const concurrency = Math.max(1, Math.min(10, Math.floor(this.options.maxConcurrentPerWorker ?? 1)));
    for (const workerId of this.handlers.keys()) {
      let active = this.activeByWorker.get(workerId) ?? 0;
      while (active < concurrency) {
        active += 1;
        this.activeByWorker.set(workerId, active);
        let task!: Promise<void>;
        task = this.runOne(workerId)
          .then(() => undefined, () => undefined)
          .finally(() => {
            const remaining = Math.max(0, (this.activeByWorker.get(workerId) ?? 1) - 1);
            if (remaining === 0) this.activeByWorker.delete(workerId);
            else this.activeByWorker.set(workerId, remaining);
            this.inFlight.delete(task);
          });
        this.inFlight.add(task);
        // An empty queue does not need to spin up to the concurrency limit.
        void task.then(() => undefined);
        if (active >= concurrency) break;
      }
    }
  }

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.dispatchRegisteredWorkers();
    this.scheduler = setInterval(
      () => this.dispatchRegisteredWorkers(),
      Math.max(250, Math.floor(this.options.pollIntervalMs ?? 5_000)),
    );
  }

  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    if (this.scheduler) clearInterval(this.scheduler);
    this.scheduler = undefined;
    await Promise.allSettled([...this.inFlight]);
  }

  getStatus(): { processId: string; started: boolean; registeredWorkerIds: string[] } {
    return {
      processId: this.processId,
      started: !this.stopped,
      registeredWorkerIds: [...this.handlers.keys()],
    };
  }
}
