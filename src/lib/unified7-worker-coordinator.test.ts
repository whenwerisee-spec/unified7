import { describe, expect, it, vi } from 'vitest';
import { UNIFIED7_ENGINEERING_WORKERS } from './engineering-worker-catalog';
import { Unified7WorkerCoordinator } from './unified7-worker-coordinator';

describe('UNIFIED7 engineering worker organization', () => {
  it('defines twenty uniquely identified engineering roles', () => {
    expect(UNIFIED7_ENGINEERING_WORKERS).toHaveLength(20);
    expect(new Set(UNIFIED7_ENGINEERING_WORKERS.map(worker => worker.id)).size).toBe(20);
    expect(new Set(UNIFIED7_ENGINEERING_WORKERS.map(worker => worker.queue)).size).toBe(20);
  });

  it('does not start the coordinator implicitly', () => {
    const queue = {} as never;
    const coordinator = new Unified7WorkerCoordinator(queue, { processId: 'test-process' });
    expect(coordinator.getStatus()).toEqual({
      processId: 'test-process',
      started: false,
      registeredWorkerIds: [],
    });
  });

  it('requires a registered catalog worker and explicit handler', () => {
    const queue = {} as never;
    const coordinator = new Unified7WorkerCoordinator(queue, { processId: 'test-process' });
    expect(() => coordinator.registerHandler('not-a-real-worker', async () => undefined))
      .toThrow('UNKNOWN_WORKER_ID');
    expect(() => coordinator.registerHandler('observability', async () => undefined)).not.toThrow();
    expect(() => coordinator.registerHandler('observability', async () => undefined))
      .toThrow('WORKER_HANDLER_ALREADY_REGISTERED');
  });
  it('quarantines a claimed job whose worker identity does not match the handler', async () => {
    const handler = vi.fn(async () => undefined);
    const queueMock = {
      heartbeat: vi.fn(async () => undefined),
      claim: vi.fn(async () => ({
        id: 'job-mismatch',
        workerId: 'asset-indexer',
        queue: 'engineering.observability',
        title: 'mismatched worker job',
        objective: 'must not run',
        risk: 'RESEARCH',
        state: 'LEASED',
        attempts: 1,
        maxAttempts: 3,
        createdAt: 1,
        updatedAt: 1,
        leaseToken: 'lease-token',
      })),
      awaitApproval: vi.fn(async () => undefined),
    };
    const queue = queueMock as never;
    const coordinator = new Unified7WorkerCoordinator(queue, { processId: 'test-process' });
    coordinator.start();
    coordinator.registerHandler('observability', handler);

    await expect(coordinator.runOne('observability', 10)).resolves.toBe(true);
    expect(queueMock.claim).toHaveBeenCalledWith(
      'observability',
      'engineering.observability',
      'test-process',
      60_000,
      10,
    );
    expect(queueMock.awaitApproval).toHaveBeenCalledWith(
      'job-mismatch',
      'test-process',
      'lease-token',
      expect.any(String),
      10,
    );
    expect(handler).not.toHaveBeenCalled();
    await coordinator.stop();
  });
  it('polls registered handlers only after explicit start and drains on stop', async () => {
    vi.useFakeTimers();
    try {
      const queueMock = {
        heartbeat: vi.fn(async () => undefined),
        claim: vi.fn(async () => null),
      };
      const coordinator = new Unified7WorkerCoordinator(queueMock as never, {
        processId: 'supervisor-test',
        pollIntervalMs: 500,
      });
      coordinator.registerHandler('observability', async () => undefined);
      expect(queueMock.claim).not.toHaveBeenCalled();

      coordinator.start();
      await vi.advanceTimersByTimeAsync(0);
      expect(queueMock.claim).toHaveBeenCalledWith(
        'observability',
        'engineering.observability',
        'supervisor-test',
        60_000,
        expect.any(Number),
      );

      await coordinator.stop();
      expect(coordinator.getStatus().started).toBe(false);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(queueMock.claim).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('releases a job claimed during shutdown without dispatching its handler', async () => {
    vi.useFakeTimers();
    try {
      let resolveClaim!: (job: {
        id: string; workerId: string; queue: string; title: string; objective: string;
        risk: string; state: string; attempts: number; maxAttempts: number;
        createdAt: number; updatedAt: number; leaseToken: string;
      }) => void;
      const pendingClaim = new Promise<{
        id: string; workerId: string; queue: string; title: string; objective: string;
        risk: string; state: string; attempts: number; maxAttempts: number;
        createdAt: number; updatedAt: number; leaseToken: string;
      }>(resolve => { resolveClaim = resolve; });
      const queueMock = {
        heartbeat: vi.fn(async () => undefined),
        claim: vi.fn(() => pendingClaim),
        releaseLease: vi.fn(async () => undefined),
      };
      const handler = vi.fn(async () => undefined);
      const coordinator = new Unified7WorkerCoordinator(queueMock as never, {
        processId: 'shutdown-race-test',
        pollIntervalMs: 10_000,
      });
      coordinator.registerHandler('observability', handler);
      coordinator.start();
      await vi.advanceTimersByTimeAsync(0);
      expect(queueMock.claim).toHaveBeenCalledTimes(1);

      const stopping = coordinator.stop();
      resolveClaim({
        id: 'job-shutdown-race',
        workerId: 'observability',
        queue: 'engineering.observability',
        title: 'shutdown race',
        objective: 'must return to queue',
        risk: 'RESEARCH',
        state: 'LEASED',
        attempts: 1,
        maxAttempts: 3,
        createdAt: 1,
        updatedAt: 1,
        leaseToken: 'shutdown-lease',
      });
      await stopping;

      expect(queueMock.releaseLease).toHaveBeenCalledWith(
        'job-shutdown-race',
        'shutdown-race-test',
        'shutdown-lease',
        expect.any(Number),
      );
      expect(handler).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('renews a running job lease while its registered handler is active', async () => {
    vi.useFakeTimers();
    try {
      let finishHandler!: () => void;
      const handlerWork = new Promise<void>(resolve => { finishHandler = resolve; });
      const queueMock = {
        heartbeat: vi.fn(async () => undefined),
        claim: vi.fn(async () => ({
          id: 'job-renew',
          workerId: 'observability',
          queue: 'engineering.observability',
          title: 'lease renewal test',
          objective: 'keep the active lease alive',
          risk: 'RESEARCH',
          state: 'LEASED',
          attempts: 1,
          maxAttempts: 3,
          createdAt: 1,
          updatedAt: 1,
          leaseToken: 'lease-renew',
        })),
        markRunning: vi.fn(async () => undefined),
        renewLease: vi.fn(async () => 4_000),
        complete: vi.fn(async () => undefined),
        fail: vi.fn(async () => undefined),
      };
      const handler = vi.fn(async () => handlerWork);
      const coordinator = new Unified7WorkerCoordinator(queueMock as never, {
        processId: 'renewal-test',
        leaseMs: 3_000,
        pollIntervalMs: 10_000,
      });
      coordinator.start();
      coordinator.registerHandler('observability', handler);

      const execution = coordinator.runOne('observability', 10);
      await vi.advanceTimersByTimeAsync(0);
      expect(handler).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(queueMock.renewLease).toHaveBeenCalledWith(
        'job-renew',
        'renewal-test',
        'lease-renew',
        3_000,
        expect.any(Number),
      );

      finishHandler();
      await execution;
      await coordinator.stop();
      expect(queueMock.complete).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });


});
