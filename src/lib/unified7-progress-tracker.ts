/**
 * UNIFIED7 Command & Control progress model.
 *
 * Progress is derived from weighted work items and evidence-backed milestones.
 * It is deliberately independent of the financial ledger and does not execute work.
 */

export type WorkItemState =
  | 'PLANNED'
  | 'READY'
  | 'IN_PROGRESS'
  | 'BLOCKED'
  | 'IN_REVIEW'
  | 'APPROVAL_REQUIRED'
  | 'COMPLETED'
  | 'CANCELLED';

export type EvidenceKind =
  | 'COMMIT'
  | 'PULL_REQUEST'
  | 'TEST_RUN'
  | 'BUILD'
  | 'DEPLOYMENT'
  | 'RUNTIME_CHECK'
  | 'APPROVAL'
  | 'ARTIFACT';

export interface ProgressEvidence {
  id: string;
  kind: EvidenceKind;
  reference: string;
  verified: boolean;
  observedAt: number;
  summary: string;
}

export interface ProgressWorkItem {
  id: string;
  projectId: string;
  title: string;
  ownerId: string;
  state: WorkItemState;
  /** Positive relative weight; total project weight is normalized at read time. */
  weight: number;
  createdAt: number;
  updatedAt: number;
  blockedReason?: string;
  evidence: readonly ProgressEvidence[];
}

export interface ProgressMilestone {
  id: string;
  projectId: string;
  title: string;
  requiredEvidence: readonly EvidenceKind[];
  completedAt?: number;
  evidence: readonly ProgressEvidence[];
}

export interface ProjectProgressSnapshot {
  projectId: string;
  generatedAt: number;
  percentComplete: number;
  counts: Record<WorkItemState, number>;
  totalItems: number;
  completedWeight: number;
  totalWeight: number;
  verifiedEvidenceCount: number;
  unverifiedEvidenceCount: number;
  milestonesCompleted: number;
  milestonesTotal: number;
  blockedItems: Array<{ id: string; title: string; reason: string }>;
  activeItems: Array<{ id: string; title: string; ownerId: string; state: WorkItemState }>;
}

const STATES: readonly WorkItemState[] = [
  'PLANNED', 'READY', 'IN_PROGRESS', 'BLOCKED', 'IN_REVIEW',
  'APPROVAL_REQUIRED', 'COMPLETED', 'CANCELLED',
];

function validEvidence(evidence: readonly ProgressEvidence[]): boolean {
  return evidence.every(item =>
    Boolean(item.id && item.reference && item.summary) &&
    Number.isFinite(item.observedAt) &&
    (item.verified === true || item.verified === false),
  );
}

export function validateProgressWorkItem(item: ProgressWorkItem): void {
  if (!item.id || !item.projectId || !item.title || !item.ownerId) {
    throw new Error('PROGRESS_WORK_ITEM_REQUIRED_FIELDS_MISSING');
  }
  if (!Number.isFinite(item.weight) || item.weight <= 0) {
    throw new Error('PROGRESS_WORK_ITEM_WEIGHT_MUST_BE_POSITIVE');
  }
  if (!Number.isFinite(item.createdAt) || !Number.isFinite(item.updatedAt) || item.updatedAt < item.createdAt) {
    throw new Error('PROGRESS_WORK_ITEM_INVALID_TIMESTAMPS');
  }
  if (item.state === 'BLOCKED' && !item.blockedReason?.trim()) {
    throw new Error('BLOCKED_WORK_ITEM_REQUIRES_REASON');
  }
  if (!validEvidence(item.evidence)) throw new Error('INVALID_PROGRESS_EVIDENCE');
}

export function validateProgressMilestone(milestone: ProgressMilestone): void {
  if (!milestone.id || !milestone.projectId || !milestone.title) {
    throw new Error('PROGRESS_MILESTONE_REQUIRED_FIELDS_MISSING');
  }
  if (milestone.completedAt !== undefined && !Number.isFinite(milestone.completedAt)) {
    throw new Error('PROGRESS_MILESTONE_INVALID_COMPLETION_TIME');
  }
  if (!validEvidence(milestone.evidence)) throw new Error('INVALID_PROGRESS_EVIDENCE');
}

export function calculateProjectProgress(
  projectId: string,
  workItems: readonly ProgressWorkItem[],
  milestones: readonly ProgressMilestone[],
  generatedAt = Date.now(),
): ProjectProgressSnapshot {
  if (!projectId || !Number.isFinite(generatedAt)) throw new Error('INVALID_PROGRESS_SNAPSHOT_ARGUMENTS');

  const projectItems = workItems.filter(item => item.projectId === projectId);
  const projectMilestones = milestones.filter(item => item.projectId === projectId);
  projectItems.forEach(validateProgressWorkItem);
  projectMilestones.forEach(validateProgressMilestone);

  const counts = Object.fromEntries(STATES.map(state => [state, 0])) as Record<WorkItemState, number>;
  let totalWeight = 0;
  let completedWeight = 0;
  let verifiedEvidenceCount = 0;
  let unverifiedEvidenceCount = 0;

  for (const item of projectItems) {
    counts[item.state] += 1;
    if (item.state !== 'CANCELLED') totalWeight += item.weight;
    if (item.state === 'COMPLETED') completedWeight += item.weight;
    for (const evidence of item.evidence) {
      if (evidence.verified) verifiedEvidenceCount += 1;
      else unverifiedEvidenceCount += 1;
    }
  }

  for (const milestone of projectMilestones) {
    for (const evidence of milestone.evidence) {
      if (evidence.verified) verifiedEvidenceCount += 1;
      else unverifiedEvidenceCount += 1;
    }
  }

  const completedMilestones = projectMilestones.filter(milestone =>
    milestone.completedAt !== undefined &&
    milestone.requiredEvidence.every(kind =>
      milestone.evidence.some(evidence => evidence.kind === kind && evidence.verified),
    ),
  );

  const activeItems = projectItems
    .filter(item => ['READY', 'IN_PROGRESS', 'IN_REVIEW', 'APPROVAL_REQUIRED'].includes(item.state))
    .map(({ id, title, ownerId, state }) => ({ id, title, ownerId, state }));

  return {
    projectId,
    generatedAt,
    percentComplete: totalWeight === 0 ? 0 : Math.round((completedWeight / totalWeight) * 1000) / 10,
    counts,
    totalItems: projectItems.length,
    completedWeight,
    totalWeight,
    verifiedEvidenceCount,
    unverifiedEvidenceCount,
    milestonesCompleted: completedMilestones.length,
    milestonesTotal: projectMilestones.length,
    blockedItems: projectItems
      .filter(item => item.state === 'BLOCKED')
      .map(item => ({ id: item.id, title: item.title, reason: item.blockedReason! })),
    activeItems,
  };
}

/** Persistence contract: implementations must append events; never overwrite history. */
export interface ProgressEvent {
  id: string;
  projectId: string;
  workItemId?: string;
  actorId: string;
  eventType: 'PROJECT_CREATED' | 'WORK_ITEM_CREATED' | 'WORK_ITEM_STATE_CHANGED' |
    'EVIDENCE_RECORDED' | 'MILESTONE_COMPLETED' | 'BLOCKER_RECORDED';
  occurredAt: number;
  correlationId: string;
  detailCode: string;
}

export interface ProgressEventStore {
  append(event: ProgressEvent): Promise<void>;
  list(projectId: string, limit?: number): Promise<readonly ProgressEvent[]>;
}
