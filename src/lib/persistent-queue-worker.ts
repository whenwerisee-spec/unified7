/**
 * In-process background queue with explicit task handlers and bounded retries.
 *
 * IMPORTANT: This queue is memory-only; it is not durable across restarts.
 * A job is never marked complete unless a registered handler resolves successfully.
 * No handlers are registered by default. In particular, RPC_BROADCAST must not be
 * wired to a signer or broadcaster without a separately reviewed authorization path.
 */

export type QueueJobType = 'EMAIL_DISPATCH' | 'WEBHOOK_NOTIFY' | 'RPC_BROADCAST';
export type QueueJobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED_DLQ';

export interface QueueJob {
  id: string;
  type: QueueJobType;
  payload: unknown;
  attempts: number;
  maxAttempts: number;
  status: QueueJobStatus;
  createdAt: string;
  lastAttemptAt?: string;
}

export type QueueHandler = (job: Readonly<QueueJob>) => Promise<void>;

class PersistentQueueWorker {
  private queue: QueueJob[] = [];
  private dlq: QueueJob[] = [];
  private handlers = new Map<QueueJobType, QueueHandler>();
  private processing = false;

  registerHandler(type: QueueJobType, handler: QueueHandler): void {
    this.handlers.set(type, handler);
    void this.processQueue();
  }

  enqueue(type: QueueJobType, payload: unknown, maxAttempts = 3): QueueJob {
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
      throw new RangeError('maxAttempts must be a positive integer');
    }

    const job: QueueJob = {
      id: `job_${type.toLowerCase()}_${Date.now()}_${Math.random().toString(16).substring(2, 6)}`,
      type,
      payload,
      attempts: 0,
      maxAttempts,
      status: 'PENDING',
      createdAt: new Date().toISOString()
    };
    this.queue.push(job);
    void this.processQueue();
    return job;
  }

  async processQueue(): Promise<void> {
    if (this.processing) return;
    this.processing = true;

    try {
      // Take a snapshot so failed jobs are not retried in a tight loop.
      const pendingJobs = this.queue.filter(job => job.status === 'PENDING');
      for (const job of pendingJobs) {
        const handler = this.handlers.get(job.type);
        // No handler means no execution and, critically, no false success.
        if (!handler) continue;

        job.status = 'PROCESSING';
        job.attempts += 1;
        job.lastAttemptAt = new Date().toISOString();

        try {
          await handler(Object.freeze({ ...job }));
          job.status = 'COMPLETED';
        } catch {
          if (job.attempts >= job.maxAttempts) {
            job.status = 'FAILED_DLQ';
            this.dlq.push(job);
          } else {
            job.status = 'PENDING';
          }
        }
      }
    } finally {
      this.processing = false;
    }
  }

  getStats() {
    const pending = this.queue.filter(job => job.status === 'PENDING');
    return {
      totalQueued: this.queue.length,
      pending: pending.length,
      awaitingHandler: pending.filter(job => !this.handlers.has(job.type)).length,
      processing: this.queue.filter(job => job.status === 'PROCESSING').length,
      completed: this.queue.filter(job => job.status === 'COMPLETED').length,
      failedDlq: this.dlq.length,
      storage: 'memory-only' as const
    };
  }
}

export const persistentQueue = new PersistentQueueWorker();
