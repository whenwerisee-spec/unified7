import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { SqliteWorkerQueue } from './sqlite-worker-queue';

const require = createRequire(import.meta.url);
let sqlite3: any = null;
try { sqlite3 = require('sqlite3'); } catch { /* npm ci --ignore-scripts may omit the native binding */ }
const sqliteDescribe = sqlite3 ? describe : describe.skip;
const temporaryDirectories: string[] = [];

async function makeDatabasePath(): Promise<string> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'unified7-worker-queue-test-'));
  temporaryDirectories.push(directory);
  return path.join(directory, 'queue.sqlite');
}

function openRawDatabase(databasePath: string): Promise<any> {
  return new Promise((resolve, reject) => {
    let database: any;
    database = new sqlite3.Database(databasePath, (error?: Error | null) => {
      if (error) reject(error);
      else resolve(database);
    });
  });
}

function closeRawDatabase(database: any): Promise<void> {
  return new Promise(resolve => database.close(() => resolve()));
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })));
});

sqliteDescribe('SQLite worker queue persistence and concurrency', () => {
  it('allows only one concurrent lease and safely reclaims an expired lease', async () => {
    const databasePath = await makeDatabasePath();
    const first = await SqliteWorkerQueue.open(databasePath);
    const second = await SqliteWorkerQueue.open(databasePath);
    try {
      await first.enqueue({
        id: 'job-1',
        workerId: 'observability',
        queue: 'engineering.observability',
        title: 'Queue concurrency test',
        objective: 'Ensure a job has one active lease',
        risk: 'RESEARCH',
      }, 100);

      const claims = await Promise.all([
        first.claim('observability', 'engineering.observability', 'process-a', 50, 100),
        second.claim('observability', 'engineering.observability', 'process-b', 50, 100),
      ]);
      const initialClaims = claims.filter(Boolean);
      expect(initialClaims).toHaveLength(1);
      const originalToken = initialClaims[0]?.leaseToken;

      const reclaimed = await second.claim(
        'observability',
        'engineering.observability',
        'process-b',
        500,
        151,
      );
      expect(reclaimed).not.toBeNull();
      expect(reclaimed?.leaseToken).not.toBe(originalToken);

      await second.markRunning(reclaimed!.id, 'process-b', reclaimed!.leaseToken!, 152);
      await expect(second.renewLease(reclaimed!.id, 'process-b', reclaimed!.leaseToken!, 1_000, 200))
        .resolves.toBe(1_200);
      await second.complete(reclaimed!.id, 'process-b', reclaimed!.leaseToken!, 201);
      expect((await second.listJobs())[0].state).toBe('SUCCEEDED');
    } finally {
      await first.close();
      await second.close();
    }
  });

  it('serializes overlapping transactions on one SQLite connection', async () => {
    const databasePath = await makeDatabasePath();
    const queue = await SqliteWorkerQueue.open(databasePath);
    try {
      await Promise.all(Array.from({ length: 8 }, (_, index) => queue.enqueue({
        id: `parallel-job-${index}`,
        workerId: 'observability',
        queue: 'engineering.observability',
        title: `parallel enqueue ${index}`,
        objective: 'exercise the per-connection transaction mutex',
        risk: 'RESEARCH',
      }, 100 + index)));
      expect(await queue.listJobs()).toHaveLength(8);
    } finally {
      await queue.close();
    }
  });


  it('keeps lease-renewal telemetry out of the append-only lifecycle audit', async () => {
    const databasePath = await makeDatabasePath();
    const queue = await SqliteWorkerQueue.open(databasePath);
    const db = await openRawDatabase(databasePath);
    try {
      await queue.enqueue({
        id: 'job-renewal-audit',
        workerId: 'observability',
        queue: 'engineering.observability',
        title: 'Lease renewal audit test',
        objective: 'Keep routine lease extensions out of lifecycle audit history',
        risk: 'RESEARCH',
      }, 100);
      const claimed = await queue.claim('observability', 'engineering.observability', 'process-a', 10_000, 100);
      await queue.markRunning(claimed!.id, 'process-a', claimed!.leaseToken!, 101);
      await queue.renewLease(claimed!.id, 'process-a', claimed!.leaseToken!, 10_000, 200);

      const count = await new Promise<number>((resolve, reject) => {
        db.get('SELECT COUNT(*) AS count FROM worker_audit_events WHERE event_type = ?', ['JOB_LEASE_RENEWED'],
          (error: Error | null, row: { count: number } | undefined) => error ? reject(error) : resolve(row?.count ?? -1));
      });
      expect(count).toBe(0);
      expect((await queue.listJobs())[0].leaseExpiresAt).toBe(10_200);
    } finally {
      await closeRawDatabase(db);
      await queue.close();
    }
  });

  it('backs off retryable failures instead of immediately reclaiming them', async () => {
    const databasePath = await makeDatabasePath();
    const queue = await SqliteWorkerQueue.open(databasePath);
    try {
      await queue.enqueue({
        id: 'job-backoff',
        workerId: 'observability',
        queue: 'engineering.observability',
        title: 'Retry backoff test',
        objective: 'avoid a tight retry loop',
        risk: 'RESEARCH',
        maxAttempts: 3,
      }, 100);
      const claimed = await queue.claim('observability', 'engineering.observability', 'process-a', 10_000, 100);
      await queue.markRunning(claimed!.id, 'process-a', claimed!.leaseToken!, 101);
      await queue.fail(claimed!.id, 'process-a', claimed!.leaseToken!, 'EXPECTED_TEST_FAILURE', 102);

      await expect(queue.claim('observability', 'engineering.observability', 'process-b', 10_000, 1_101))
        .resolves.toBeNull();
      await expect(queue.claim('observability', 'engineering.observability', 'process-b', 10_000, 1_102))
        .resolves.toMatchObject({ id: 'job-backoff', attempts: 2 });
    } finally {
      await queue.close();
    }
  });


  it('rolls back a lease claim when its audit insert fails', async () => {
    const databasePath = await makeDatabasePath();
    const queue = await SqliteWorkerQueue.open(databasePath);
    const db = await openRawDatabase(databasePath);
    try {
      await queue.enqueue({
        id: 'job-claim-audit-rollback',
        workerId: 'observability',
        queue: 'engineering.observability',
        title: 'Claim audit rollback test',
        objective: 'Ensure a lease cannot commit without its audit event',
        risk: 'RESEARCH',
      }, 100);
      await new Promise<void>((resolve, reject) => db.run(`
        CREATE TRIGGER reject_claim_audit
        BEFORE INSERT ON worker_audit_events
        WHEN NEW.event_type = 'JOB_LEASED'
        BEGIN SELECT RAISE(ABORT, 'forced claim audit failure'); END;
      `, (error: Error | null) => error ? reject(error) : resolve()));

      await expect(queue.claim('observability', 'engineering.observability', 'process-a', 5_000, 101))
        .rejects.toThrow();
      expect(await queue.listJobs()).toMatchObject([{ id: 'job-claim-audit-rollback', state: 'QUEUED', attempts: 0 }]);
    } finally {
      await closeRawDatabase(db);
      await queue.close();
    }
  });

  it('releases an owned lease back to the queue without overwriting a newer lease', async () => {
    const databasePath = await makeDatabasePath();
    const first = await SqliteWorkerQueue.open(databasePath);
    const second = await SqliteWorkerQueue.open(databasePath);
    try {
      await first.enqueue({
        id: 'job-release',
        workerId: 'observability',
        queue: 'engineering.observability',
        title: 'Lease release test',
        objective: 'return unstarted work to the queue',
        risk: 'RESEARCH',
      }, 100);
      const lease = await first.claim('observability', 'engineering.observability', 'process-a', 5_000, 101);
      await first.releaseLease(lease!.id, 'process-a', lease!.leaseToken!, 102);
      expect(await first.listJobs()).toMatchObject([{ id: 'job-release', state: 'QUEUED', leaseOwner: null }]);

      const newerLease = await second.claim('observability', 'engineering.observability', 'process-b', 5_000, 103);
      await first.releaseLease(newerLease!.id, 'process-a', lease!.leaseToken!, 104);
      expect(await second.listJobs()).toMatchObject([{ id: 'job-release', state: 'LEASED', leaseOwner: 'process-b' }]);
    } finally {
      await first.close();
      await second.close();
    }
  });

  it('rolls back an enqueue when its audit insert fails', async () => {
    const databasePath = await makeDatabasePath();
    const queue = await SqliteWorkerQueue.open(databasePath);
    const db = await openRawDatabase(databasePath);
    try {
      await new Promise<void>((resolve, reject) => db.run(`
        CREATE TRIGGER reject_enqueue_audit
        BEFORE INSERT ON worker_audit_events
        WHEN NEW.event_type = 'JOB_ENQUEUED'
        BEGIN SELECT RAISE(ABORT, 'forced audit failure'); END;
      `, (error: Error | null) => error ? reject(error) : resolve()));

      await expect(queue.enqueue({
        id: 'job-audit-rollback',
        workerId: 'observability',
        queue: 'engineering.observability',
        title: 'Audit rollback test',
        objective: 'Ensure state and audit are atomic',
        risk: 'RESEARCH',
      }, 100)).rejects.toThrow();
      expect(await queue.listJobs()).toHaveLength(0);
    } finally {
      await closeRawDatabase(db);
      await queue.close();
    }
  });

  it('preserves legacy heartbeat rows while upgrading to process-scoped identities', async () => {
    const databasePath = await makeDatabasePath();
    const legacy = await openRawDatabase(databasePath);
    await new Promise<void>((resolve, reject) => legacy.exec(`
      CREATE TABLE worker_heartbeats (
        worker_id TEXT PRIMARY KEY,
        process_id TEXT NOT NULL,
        status TEXT NOT NULL,
        last_seen_at INTEGER NOT NULL,
        current_job_id TEXT
      );
      INSERT INTO worker_heartbeats VALUES ('observability', 'old-process', 'IDLE', 100, NULL);
    `, (error: Error | null) => error ? reject(error) : resolve()));
    await closeRawDatabase(legacy);

    const queue = await SqliteWorkerQueue.open(databasePath);
    const verify = await openRawDatabase(databasePath);
    try {
      await queue.heartbeat('observability', 'new-process', 'POLLING', 200);
      const rows = await new Promise<any[]>((resolve, reject) => {
        verify.all(
          'SELECT process_id AS processId FROM worker_heartbeats WHERE worker_id = ? ORDER BY process_id',
          ['observability'],
          (error: Error | null, result: any[]) => error ? reject(error) : resolve(result),
        );
      });
      expect(rows.map(row => row.processId)).toEqual(['new-process', 'old-process']);
    } finally {
      await closeRawDatabase(verify);
      await queue.close();
    }
  });
});
