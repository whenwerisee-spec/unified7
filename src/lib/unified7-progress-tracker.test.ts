import { describe, expect, it } from 'vitest';
import {
  calculateProjectProgress,
  validateProgressWorkItem,
  type ProgressEvidence,
  type ProgressWorkItem,
} from './unified7-progress-tracker';

const verifiedCommit: ProgressEvidence = {
  id: 'ev-1',
  kind: 'COMMIT',
  reference: 'https://github.com/example/repo/commit/abc123',
  verified: true,
  observedAt: 100,
  summary: 'Commit exists on the feature branch',
};

const item = (overrides: Partial<ProgressWorkItem> = {}): ProgressWorkItem => ({
  id: 'work-1',
  projectId: 'project-a',
  title: 'Implement progress model',
  ownerId: 'worker-observability',
  state: 'COMPLETED',
  weight: 2,
  createdAt: 10,
  updatedAt: 100,
  evidence: [verifiedCommit],
  ...overrides,
});

describe('UNIFIED7 progress tracker', () => {
  it('calculates weighted completion and excludes cancelled work', () => {
    const snapshot = calculateProjectProgress('project-a', [
      item(),
      item({ id: 'work-2', state: 'IN_PROGRESS', weight: 2, evidence: [] }),
      item({ id: 'work-3', state: 'CANCELLED', weight: 50, evidence: [] }),
    ], [], 200);

    expect(snapshot.percentComplete).toBe(50);
    expect(snapshot.totalWeight).toBe(4);
    expect(snapshot.completedWeight).toBe(2);
    expect(snapshot.counts.COMPLETED).toBe(1);
    expect(snapshot.counts.CANCELLED).toBe(1);
    expect(snapshot.activeItems).toHaveLength(1);
  });

  it('does not invent completion for an empty project', () => {
    expect(calculateProjectProgress('empty', [], [], 200).percentComplete).toBe(0);
  });

  it('reports blockers with their required explanation', () => {
    const snapshot = calculateProjectProgress('project-a', [
      item({ state: 'BLOCKED', blockedReason: 'Waiting for independent review', evidence: [] }),
    ], [], 200);
    expect(snapshot.blockedItems).toEqual([{
      id: 'work-1',
      title: 'Implement progress model',
      reason: 'Waiting for independent review',
    }]);
  });

  it('rejects blocked work without a reason and non-positive weights', () => {
    expect(() => validateProgressWorkItem(item({ state: 'BLOCKED' })))
      .toThrow('BLOCKED_WORK_ITEM_REQUIRES_REASON');
    expect(() => validateProgressWorkItem(item({ weight: 0 })))
      .toThrow('PROGRESS_WORK_ITEM_WEIGHT_MUST_BE_POSITIVE');
  });

  it('counts only verified evidence toward verified evidence totals', () => {
    const unverified = { ...verifiedCommit, id: 'ev-2', verified: false };
    const snapshot = calculateProjectProgress('project-a', [
      item({ evidence: [verifiedCommit, unverified] }),
    ], [], 200);
    expect(snapshot.verifiedEvidenceCount).toBe(1);
    expect(snapshot.unverifiedEvidenceCount).toBe(1);
  });

  it('requires verified milestone evidence before counting a milestone complete', () => {
    const snapshot = calculateProjectProgress('project-a', [], [{
      id: 'milestone-1',
      projectId: 'project-a',
      title: 'Build verified',
      requiredEvidence: ['BUILD'],
      completedAt: 150,
      evidence: [{
        ...verifiedCommit,
        id: 'ev-build',
        kind: 'BUILD',
        verified: false,
      }],
    }], 200);
    expect(snapshot.milestonesCompleted).toBe(0);
    expect(snapshot.milestonesTotal).toBe(1);
  });
});
