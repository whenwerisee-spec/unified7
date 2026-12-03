/**
 * UNIFIED7 worker control-plane contracts.
 *
 * Pure policy and lifecycle primitives only. This module does not start workers,
 * persist jobs, access credentials, or execute task payloads. A durable adapter
 * must provide transactional storage, leases, heartbeats, and audit events.
 */

import type { WorkerAutonomy } from './engineering-worker-catalog.js';

export type WorkerTaskState =
  | 'QUEUED'
  | 'LEASED'
  | 'RUNNING'
  | 'AWAITING_APPROVAL'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED'
  | 'DEAD_LETTER';

export type WorkerTaskRisk =
  | 'RESEARCH'
  | 'NON_PRODUCTION_BUILD'
  | 'PRODUCTION_CHANGE'
  | 'FINANCIAL_WRITE'
  | 'WALLET_SIGNING'
  | 'SECRET_CHANGE'
  | 'IDENTITY_OR_KYC_CHANGE'
  | 'DESTRUCTIVE_DATA_CHANGE'
  | 'PAID_INFRASTRUCTURE';

export interface WorkerTask {
  id: string;
  workerId: string;
  queue: string;
  title: string;
  objective: string;
  risk: WorkerTaskRisk;
  state: WorkerTaskState;
  attempts: number;
  maxAttempts: number;
  createdAt: number;
  updatedAt: number;
  leaseOwner?: string;
  leaseExpiresAt?: number;
  approvalId?: string;
  lastErrorCode?: string;
}

export interface WorkerLease {
  taskId: string;
  workerId: string;
  ownerId: string;
  expiresAt: number;
}

export interface WorkerPolicyDecision {
  allowed: boolean;
  requiresApproval: boolean;
  reason: string;
}

const APPROVAL_REQUIRED: ReadonlySet<WorkerTaskRisk> = new Set([
  'PRODUCTION_CHANGE',
  'FINANCIAL_WRITE',
  'WALLET_SIGNING',
  'SECRET_CHANGE',
  'IDENTITY_OR_KYC_CHANGE',
  'DESTRUCTIVE_DATA_CHANGE',
  'PAID_INFRASTRUCTURE',
]);

const TRANSITIONS: Readonly<Record<WorkerTaskState, readonly WorkerTaskState[]>> = {
  QUEUED: ['LEASED', 'CANCELLED'],
  LEASED: ['RUNNING', 'QUEUED', 'CANCELLED'],
  RUNNING: ['SUCCEEDED', 'FAILED', 'AWAITING_APPROVAL', 'CANCELLED'],
  AWAITING_APPROVAL: ['QUEUED', 'CANCELLED'],
  SUCCEEDED: [],
  FAILED: ['QUEUED', 'DEAD_LETTER'],
  CANCELLED: [],
  DEAD_LETTER: [],
};

export function decideWorkerTaskPolicy(
  autonomy: WorkerAutonomy,
  risk: WorkerTaskRisk,
  hasExplicitApproval = false,
): WorkerPolicyDecision {
  if (APPROVAL_REQUIRED.has(risk)) {
    return hasExplicitApproval
      ? { allowed: true, requiresApproval: false, reason: 'Explicit approval recorded; execute only within its exact scope.' }
      : { allowed: false, requiresApproval: true, reason: 'Principal approval is required for this risk class.' };
  }

  if (autonomy === 'PROPOSE' && risk !== 'RESEARCH') {
    return { allowed: false, requiresApproval: false, reason: 'PROPOSE workers may research and prepare proposals only.' };
  }

  return {
    allowed: true,
    requiresApproval: false,
    reason: autonomy === 'INDEPENDENT_NONPROD'
      ? 'Allowed within isolated non-production scope.'
      : 'Allowed within assigned scope and required review gates.',
  };
}

export function canTransitionTask(
  from: WorkerTaskState,
  to: WorkerTaskState,
): boolean {
  return TRANSITIONS[from].includes(to);
}

export function transitionTask(
  task: WorkerTask,
  next: WorkerTaskState,
  now: number,
  details: { errorCode?: string; approvalId?: string } = {},
): WorkerTask {
  if (!canTransitionTask(task.state, next)) {
    throw new Error(`INVALID_TASK_TRANSITION:${task.state}->${next}`);
  }

  if (!Number.isFinite(now) || now < task.updatedAt) {
    throw new Error('INVALID_TASK_TIMESTAMP');
  }

  if (next === 'AWAITING_APPROVAL' && !details.approvalId) {
    throw new Error('APPROVAL_REFERENCE_REQUIRED');
  }

  return {
    ...task,
    state: next,
    updatedAt: now,
    ...(details.errorCode ? { lastErrorCode: details.errorCode } : {}),
    ...(details.approvalId ? { approvalId: details.approvalId } : {}),
    ...(next === 'QUEUED' || next === 'SUCCEEDED' || next === 'FAILED' || next === 'CANCELLED' || next === 'DEAD_LETTER'
      ? { leaseOwner: undefined, leaseExpiresAt: undefined }
      : {}),
  };
}

export function createLease(
  task: WorkerTask,
  ownerId: string,
  now: number,
  leaseDurationMs: number,
): WorkerLease {
  if (task.state !== 'QUEUED' && !(task.state === 'LEASED' && (task.leaseExpiresAt ?? 0) <= now)) {
    throw new Error('TASK_NOT_AVAILABLE_FOR_LEASE');
  }
  if (!ownerId.trim() || !Number.isFinite(now) || !Number.isFinite(leaseDurationMs) || leaseDurationMs <= 0) {
    throw new Error('INVALID_LEASE_ARGUMENTS');
  }
  return {
    taskId: task.id,
    workerId: task.workerId,
    ownerId,
    expiresAt: now + leaseDurationMs,
  };
}

export function isLeaseCurrent(lease: WorkerLease, now: number): boolean {
  return Number.isFinite(now) && lease.expiresAt > now;
}

export function shouldDeadLetter(task: WorkerTask): boolean {
  return task.state === 'FAILED' && task.attempts >= task.maxAttempts;
}
