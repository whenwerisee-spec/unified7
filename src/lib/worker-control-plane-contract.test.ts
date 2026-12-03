import { describe, expect, it } from 'vitest';
import {
  canTransitionTask,
  createLease,
  decideWorkerTaskPolicy,
  isLeaseCurrent,
  shouldDeadLetter,
  transitionTask,
  type WorkerTask,
} from './worker-control-plane-contract';

const task: WorkerTask = {
  id: 'task-test-1',
  workerId: 'observability',
  queue: 'engineering.observability',
  title: 'Add local health diagnostic',
  objective: 'Create a non-production diagnostic test',
  risk: 'NON_PRODUCTION_BUILD',
  state: 'QUEUED',
  attempts: 0,
  maxAttempts: 3,
  createdAt: 100,
  updatedAt: 100,
};

describe('worker control-plane contracts', () => {
  it('allows non-production work for an independent worker', () => {
    expect(decideWorkerTaskPolicy('INDEPENDENT_NONPROD', 'NON_PRODUCTION_BUILD').allowed).toBe(true);
  });

  it('blocks proposal-only workers from building', () => {
    expect(decideWorkerTaskPolicy('PROPOSE', 'NON_PRODUCTION_BUILD').allowed).toBe(false);
    expect(decideWorkerTaskPolicy('PROPOSE', 'RESEARCH').allowed).toBe(true);
  });

  it('requires explicit approval for financial and production risks', () => {
    expect(decideWorkerTaskPolicy('BUILD_WITH_REVIEW', 'FINANCIAL_WRITE').requiresApproval).toBe(true);
    expect(decideWorkerTaskPolicy('BUILD_WITH_REVIEW', 'FINANCIAL_WRITE').allowed).toBe(false);
    expect(decideWorkerTaskPolicy('BUILD_WITH_REVIEW', 'FINANCIAL_WRITE', true).allowed).toBe(true);
  });

  it('enforces the declared task transition graph', () => {
    expect(canTransitionTask('QUEUED', 'LEASED')).toBe(true);
    expect(canTransitionTask('SUCCEEDED', 'QUEUED')).toBe(false);
    expect(() => transitionTask(task, 'SUCCEEDED', 101)).toThrow('INVALID_TASK_TRANSITION');
  });

  it('requires an approval reference before awaiting approval', () => {
    expect(() => transitionTask(task, 'LEASED', 101)).not.toThrow();
    expect(() => transitionTask({ ...task, state: 'RUNNING' }, 'AWAITING_APPROVAL', 101))
      .toThrow('APPROVAL_REFERENCE_REQUIRED');
  });

  it('creates bounded leases and detects expiry', () => {
    const lease = createLease(task, 'worker-process-a', 100, 30_000);
    expect(lease.expiresAt).toBe(30_100);
    expect(isLeaseCurrent(lease, 30_099)).toBe(true);
    expect(isLeaseCurrent(lease, 30_100)).toBe(false);
  });

  it('only re-leases an expired leased task', () => {
    const expired = { ...task, state: 'LEASED' as const, leaseExpiresAt: 90 };
    expect(() => createLease(expired, 'worker-process-b', 100, 1_000)).not.toThrow();
    expect(() => createLease({ ...expired, leaseExpiresAt: 110 }, 'worker-process-b', 100, 1_000))
      .toThrow('TASK_NOT_AVAILABLE_FOR_LEASE');
  });

  it('dead-letters only failed tasks at or beyond their retry limit', () => {
    expect(shouldDeadLetter({ ...task, state: 'FAILED', attempts: 3 })).toBe(true);
    expect(shouldDeadLetter({ ...task, state: 'FAILED', attempts: 2 })).toBe(false);
    expect(shouldDeadLetter({ ...task, state: 'RUNNING', attempts: 3 })).toBe(false);
  });
});
