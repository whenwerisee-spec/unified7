/**
 * Queue facade intentionally fails closed until a durable server-side queue
 * adapter is configured. This module is not a persistent queue and must never
 * mark external work complete without executing and verifying the side effect.
 */
export interface QueueJob {
  id: string;
  type: 'EMAIL_DISPATCH' | 'WEBHOOK_NOTIFY' | 'RPC_BROADCAST';
  payload: unknown;
  attempts: number;
  maxAttempts: number;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED_DLQ';
  createdAt: string;
  lastAttemptAt?: string;
}

class PersistentQueueWorker {
  enqueue(_type: QueueJob['type'], _payload: unknown, _maxAttempts = 3): QueueJob {
    throw new Error('DURABLE_QUEUE_NOT_CONFIGURED: external jobs are not accepted or reported as queued');
  }

  async processQueue(): Promise<void> {
    throw new Error('DURABLE_QUEUE_NOT_CONFIGURED: no durable worker adapter is configured');
  }

  getStats() {
    return {
      available: false,
      totalQueued: 0,
      completed: 0,
      failedDlq: 0,
      status: 'UNAVAILABLE',
      reason: 'DURABLE_QUEUE_NOT_CONFIGURED'
    };
  }
}

export const persistentQueue = new PersistentQueueWorker();
