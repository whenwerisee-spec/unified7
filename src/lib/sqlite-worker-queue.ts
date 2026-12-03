/**
 * SQLite-backed worker queue adapter.
 *
 * Uses a dedicated database file and never imports or writes the financial ledger.
 * Construction is opt-in and requires an explicit path under the configured
 * persistent mount. Callers must not point this at the ledger database.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';

const require = createRequire(path.join(process.cwd(), 'package.json'));
type SqliteDatabase = {
  run(sql: string, params: unknown[], callback: (this: { changes: number; lastID: number }, error?: Error | null) => void): void;
  get<T>(sql: string, params: unknown[], callback: (error: Error | null, row: T | undefined) => void): void;
  all<T>(sql: string, params: unknown[], callback: (error: Error | null, rows: T[]) => void): void;
  close(callback: (error?: Error | null) => void): void;
};

export interface QueueJob {
  id: string;
  workerId: string;
  queue: string;
  title: string;
  objective: string;
  risk: string;
  state: string;
  attempts: number;
  maxAttempts: number;
  createdAt: number;
  updatedAt: number;
  availableAt: number;
  leaseOwner?: string | null;
  leaseExpiresAt?: number | null;
  leaseToken?: string | null;
  approvalId?: string | null;
  lastErrorCode?: string | null;
}

export interface EnqueueJob {
  id: string;
  workerId: string;
  queue: string;
  title: string;
  objective: string;
  risk: string;
  maxAttempts?: number;
}

function run(db: SqliteDatabase, sql: string, params: unknown[] = []): Promise<void> {
  return new Promise((resolve, reject) => db.run(sql, params, error => error ? reject(error) : resolve()));
}
function get<T>(db: SqliteDatabase, sql: string, params: unknown[] = []): Promise<T | undefined> {
  return new Promise((resolve, reject) => db.get<T>(sql, params, (error, row) => error ? reject(error) : resolve(row)));
}
function all<T>(db: SqliteDatabase, sql: string, params: unknown[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => db.all<T>(sql, params, (error, rows) => error ? reject(error) : resolve(rows)));
}

const ALLOWED_RISKS = new Set(['RESEARCH', 'NON_PRODUCTION_BUILD', 'PRODUCTION_CHANGE', 'FINANCIAL_WRITE', 'WALLET_SIGNING', 'SECRET_CHANGE', 'IDENTITY_OR_KYC_CHANGE', 'DESTRUCTIVE_DATA_CHANGE', 'PAID_INFRASTRUCTURE']);

export class SqliteWorkerQueue {
  private transactionTail: Promise<void> = Promise.resolve();

  private constructor(private readonly db: SqliteDatabase, readonly databasePath: string) {}

  static async open(databasePath: string): Promise<SqliteWorkerQueue> {
    if (!databasePath || !path.isAbsolute(databasePath)) throw new Error('WORKER_QUEUE_ABSOLUTE_PATH_REQUIRED');
    const resolved = path.resolve(databasePath);
    // CI may use isolated temporary databases; production must prove a real /data mount.
    const isolatedTestDatabase = process.env.NODE_ENV === 'test'
      && resolved.startsWith(path.join(os.tmpdir(), 'unified7-worker-queue-test-') + path.sep);
    if (!isolatedTestDatabase) {
      if (!resolved.startsWith('/data/')) throw new Error('WORKER_QUEUE_MUST_USE_PERSISTENT_MOUNT');
      let mountInfo = '';
      try { mountInfo = fs.readFileSync('/proc/self/mountinfo', 'utf8'); } catch { throw new Error('WORKER_QUEUE_PERSISTENT_MOUNT_NOT_VERIFIED'); }
      const dataMount = mountInfo.split('\n').find(line => line.split(' ')[4]?.replaceAll('\\040', ' ') === '/data');
      const fsType = dataMount?.split(' - ')[1]?.split(' ')[0];
      if (!dataMount || !fsType || ['overlay', 'tmpfs', 'ramfs'].includes(fsType)) throw new Error('WORKER_QUEUE_PERSISTENT_MOUNT_NOT_VERIFIED');
    }
    const configuredLedgerPath = String(process.env.SOVEREIGN_DB_FILE_PATH || '').trim();
    const resolvedLedgerPath = configuredLedgerPath
      ? path.resolve(process.cwd(), configuredLedgerPath)
      : path.resolve(process.cwd(), 'src', 'db', 'database.json');
    if (resolved === resolvedLedgerPath || resolved === '/data/ledger.sqlite' || resolved.endsWith('/database.json')) {
      throw new Error('WORKER_QUEUE_MUST_NOT_USE_LEDGER_PATH');
    }
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    if (!isolatedTestDatabase) {
      const realParent = fs.realpathSync(path.dirname(resolved));
      if (realParent !== '/data' && !realParent.startsWith('/data/')) {
        throw new Error('WORKER_QUEUE_PATH_ESCAPES_PERSISTENT_MOUNT');
      }
      if (fs.existsSync(resolved) && fs.lstatSync(resolved).isSymbolicLink()) {
        throw new Error('WORKER_QUEUE_SYMLINK_PATH_NOT_ALLOWED');
      }
      const canonicalPath = path.join(realParent, path.basename(resolved));
      if (canonicalPath === resolvedLedgerPath || canonicalPath === '/data/ledger.sqlite') {
        throw new Error('WORKER_QUEUE_MUST_NOT_USE_LEDGER_PATH');
      }
    }
    const sqlite3 = require('sqlite3');
    const Database = sqlite3.Database ?? sqlite3.default?.Database;
    if (!Database) throw new Error('SQLITE3_DATABASE_CONSTRUCTOR_UNAVAILABLE');
    const db = await new Promise<SqliteDatabase>((resolve, reject) => {
      const instance = new Database(resolved, (error?: Error | null) => error ? reject(error) : resolve(instance));
    });
    const queue = new SqliteWorkerQueue(db, resolved);
    await queue.initialize();
    return queue;
  }

  private async serialize<T>(work: () => Promise<T>): Promise<T> {
    const previous = this.transactionTail;
    let release!: () => void;
    this.transactionTail = new Promise<void>(resolve => { release = resolve; });
    await previous;
    try {
      return await work();
    } finally {
      release();
    }
  }

  private async transaction<T>(work: () => Promise<T>): Promise<T> {
    // One SQLite connection cannot safely host overlapping BEGIN/COMMIT scopes.
    // Serialize local callers; BEGIN IMMEDIATE plus busy_timeout handles other processes.
    return this.serialize(async () => {
      let began = false;
      try {
        await run(this.db, 'BEGIN IMMEDIATE');
        began = true;
        const result = await work();
        await run(this.db, 'COMMIT');
        began = false;
        return result;
      } catch (error) {
        if (began) await run(this.db, 'ROLLBACK').catch(() => undefined);
        throw error;
      }
    });
  }

  private async initialize(): Promise<void> {
    await run(this.db, 'PRAGMA journal_mode = WAL');
    await run(this.db, 'PRAGMA busy_timeout = 5000');
    await run(this.db, `CREATE TABLE IF NOT EXISTS worker_jobs (
      id TEXT PRIMARY KEY,
      worker_id TEXT NOT NULL,
      queue_name TEXT NOT NULL,
      title TEXT NOT NULL,
      objective TEXT NOT NULL,
      risk TEXT NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('QUEUED','LEASED','RUNNING','AWAITING_APPROVAL','SUCCEEDED','FAILED','CANCELLED','DEAD_LETTER')),
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 3,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      available_at INTEGER NOT NULL DEFAULT 0,
      lease_owner TEXT,
      lease_expires_at INTEGER,
      lease_token TEXT,
      approval_id TEXT,
      last_error_code TEXT
    )`);
    const jobColumns = await all<{ name: string }>(this.db, 'PRAGMA table_info(worker_jobs)');
    if (!jobColumns.some(column => column.name === 'available_at')) {
      await run(this.db, 'ALTER TABLE worker_jobs ADD COLUMN available_at INTEGER NOT NULL DEFAULT 0');
    }
    await run(this.db, 'CREATE INDEX IF NOT EXISTS worker_jobs_queue_state ON worker_jobs(queue_name, state, created_at)');
    await run(this.db, 'CREATE INDEX IF NOT EXISTS worker_jobs_lease_expiry ON worker_jobs(state, lease_expires_at)');
    await run(this.db, `CREATE TABLE IF NOT EXISTS worker_heartbeats (
      worker_id TEXT NOT NULL,
      process_id TEXT NOT NULL,
      status TEXT NOT NULL,
      last_seen_at INTEGER NOT NULL,
      current_job_id TEXT,
      PRIMARY KEY (worker_id, process_id)
    )`);
    // Upgrade the earlier role-only primary key without discarding heartbeat rows.
    const heartbeatColumns = await all<{ name: string; pk: number }>(this.db, 'PRAGMA table_info(worker_heartbeats)');
    if (heartbeatColumns.some(column => column.name === 'worker_id' && column.pk === 1)
      && !heartbeatColumns.some(column => column.name === 'process_id' && column.pk === 2)) {
      await this.transaction(async () => {
        await run(this.db, 'ALTER TABLE worker_heartbeats RENAME TO worker_heartbeats_legacy');
        await run(this.db, `CREATE TABLE worker_heartbeats (
          worker_id TEXT NOT NULL, process_id TEXT NOT NULL, status TEXT NOT NULL,
          last_seen_at INTEGER NOT NULL, current_job_id TEXT,
          PRIMARY KEY (worker_id, process_id)
        )`);
        await run(this.db, `INSERT OR REPLACE INTO worker_heartbeats(worker_id, process_id, status, last_seen_at, current_job_id)
          SELECT worker_id, process_id, status, last_seen_at, current_job_id FROM worker_heartbeats_legacy`);
        await run(this.db, 'DROP TABLE worker_heartbeats_legacy');
      });
    }
    await run(this.db, `CREATE TABLE IF NOT EXISTS worker_audit_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      worker_id TEXT,
      job_id TEXT,
      occurred_at INTEGER NOT NULL,
      detail_code TEXT NOT NULL
    )`);
  }

  async enqueue(input: EnqueueJob, now = Date.now()): Promise<void> {
    if (!input.id || !input.workerId || !input.queue || !input.title || !input.objective) {
      throw new Error('WORKER_JOB_REQUIRED_FIELDS_MISSING');
    }
    if (!ALLOWED_RISKS.has(input.risk)) throw new Error('WORKER_JOB_RISK_INVALID');
    const maxAttempts = input.maxAttempts ?? 3;
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) throw new Error('WORKER_JOB_MAX_ATTEMPTS_INVALID');
    await this.transaction(async () => {
      await run(this.db, `INSERT INTO worker_jobs
        (id, worker_id, queue_name, title, objective, risk, state, attempts, max_attempts, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'QUEUED', 0, ?, ?, ?)`,
      [input.id, input.workerId, input.queue, input.title, input.objective, input.risk, maxAttempts, now, now]);
      await this.audit('JOB_ENQUEUED', input.workerId, input.id, now, 'QUEUED');
    });
  }

  async claim(workerId: string, queueName: string, ownerId: string, leaseMs: number, now = Date.now()): Promise<QueueJob | null> {
    if (!workerId || !queueName || !ownerId || !Number.isFinite(leaseMs) || leaseMs <= 0) throw new Error('INVALID_WORKER_CLAIM');
    return this.transaction(async () => {
      const expired = await all<{ id: string }>(this.db, `SELECT id FROM worker_jobs
        WHERE worker_id = ? AND queue_name = ? AND attempts >= max_attempts AND (state = 'FAILED' OR (state IN ('LEASED','RUNNING') AND lease_expires_at <= ?))`, [workerId, queueName, now]);
      await run(this.db, `UPDATE worker_jobs SET state = 'DEAD_LETTER', lease_owner = NULL, lease_expires_at = NULL, lease_token = NULL, updated_at = ?
        WHERE worker_id = ? AND queue_name = ? AND attempts >= max_attempts AND (state = 'FAILED' OR (state IN ('LEASED','RUNNING') AND lease_expires_at <= ?))`, [now, workerId, queueName, now]);
      for (const item of expired) await this.audit('JOB_DEAD_LETTERED', workerId, item.id, now, 'RETRY_LIMIT_REACHED');
      const candidate = await get<{ id: string }>(this.db, `SELECT id FROM worker_jobs
        WHERE worker_id = ? AND queue_name = ? AND attempts < max_attempts AND (
          state = 'QUEUED' OR (state = 'FAILED' AND available_at <= ?) OR (state IN ('LEASED','RUNNING') AND lease_expires_at <= ?)
        ) ORDER BY created_at ASC LIMIT 1`, [workerId, queueName, now, now]);
      if (!candidate) return null;
      const leaseToken = randomUUID();
      await run(this.db, `UPDATE worker_jobs SET state = 'LEASED', lease_owner = ?, lease_token = ?,
        lease_expires_at = ?, updated_at = ?, attempts = attempts + 1
        WHERE id = ? AND worker_id = ? AND attempts < max_attempts AND (state = 'QUEUED' OR (state = 'FAILED' AND available_at <= ?) OR (state IN ('LEASED','RUNNING') AND lease_expires_at <= ?))`,
      [ownerId, leaseToken, now + leaseMs, now, candidate.id, workerId, now, now]);
      const claimed = await get<QueueJob>(this.db, `SELECT id, worker_id AS workerId, queue_name AS queue,
        title, objective, risk, state, attempts, max_attempts AS maxAttempts,
        created_at AS createdAt, updated_at AS updatedAt, available_at AS availableAt, lease_owner AS leaseOwner,
        lease_expires_at AS leaseExpiresAt, lease_token AS leaseToken, approval_id AS approvalId, last_error_code AS lastErrorCode
        FROM worker_jobs WHERE id = ? AND lease_owner = ? AND lease_token = ? AND state = 'LEASED'`, [candidate.id, ownerId, leaseToken]);
      if (claimed) await this.audit('JOB_LEASED', claimed.workerId, claimed.id, now, ownerId);
      return claimed ?? null;
    });
  }

  async releaseLease(jobId: string, ownerId: string, leaseToken: string, now = Date.now()): Promise<void> {
    if (!jobId || !ownerId || !leaseToken) throw new Error('INVALID_WORKER_LEASE_RELEASE');
    await this.transaction(async () => {
      const changes = await this.updateOwnedJob(
        "UPDATE worker_jobs SET state = 'QUEUED', available_at = ?, updated_at = ?, lease_owner = NULL, lease_expires_at = NULL, lease_token = NULL WHERE id = ? AND state = 'LEASED' AND lease_owner = ? AND lease_token = ?",
        [now, now, jobId, ownerId, leaseToken],
      );
      // A zero-row update means the lease was already reclaimed or transitioned.
      // Never overwrite a newer owner's state.
      if (changes === 1) await this.audit('JOB_RELEASED', null, jobId, now, 'COORDINATOR_STOPPING');
    });
  }

  async awaitApproval(jobId: string, ownerId: string, leaseToken: string, approvalId: string, now = Date.now()): Promise<void> {
    await this.transaction(async () => {
      const changes = await this.updateOwnedJob(
        "UPDATE worker_jobs SET state = 'AWAITING_APPROVAL', approval_id = ?, updated_at = ?, lease_owner = NULL, lease_expires_at = NULL, lease_token = NULL WHERE id = ? AND state = 'LEASED' AND lease_owner = ? AND lease_token = ? AND lease_expires_at > ?",
        [approvalId, now, jobId, ownerId, leaseToken, now],
      );
      if (changes !== 1) throw new Error('WORKER_LEASE_NOT_OWNED');
      await this.audit('JOB_AWAITING_APPROVAL', null, jobId, now, approvalId);
    });
  }

  async markRunning(jobId: string, ownerId: string, leaseToken: string, now = Date.now()): Promise<void> {
    await this.transaction(async () => {
      const changes = await this.updateOwnedJob(
        "UPDATE worker_jobs SET state = 'RUNNING', updated_at = ? WHERE id = ? AND state = 'LEASED' AND lease_owner = ? AND lease_token = ? AND lease_expires_at > ?",
        [now, jobId, ownerId, leaseToken, now],
      );
      if (changes !== 1) throw new Error('WORKER_LEASE_NOT_OWNED');
      await this.audit('JOB_STARTED', null, jobId, now, 'RUNNING');
    });
  }

  async renewLease(jobId: string, ownerId: string, leaseToken: string, leaseMs: number, now = Date.now()): Promise<number> {
    if (!Number.isFinite(leaseMs) || leaseMs <= 0) throw new Error('INVALID_LEASE_DURATION');
    return this.transaction(async () => {
      const expiresAt = now + leaseMs;
      const changes = await this.updateOwnedJob(
        "UPDATE worker_jobs SET lease_expires_at = ?, updated_at = ? WHERE id = ? AND state = 'RUNNING' AND lease_owner = ? AND lease_token = ? AND lease_expires_at > ?",
        [expiresAt, now, jobId, ownerId, leaseToken, now],
      );
      if (changes !== 1) throw new Error('WORKER_LEASE_NOT_OWNED');
      // Lease renewal is operational churn, not a lifecycle transition. Keep it out
      // of the append-only audit stream to prevent long-running jobs from growing it
      // without bound; the renewed expiry remains visible on the job record.
      return expiresAt;
    });
  }

  async complete(jobId: string, ownerId: string, leaseToken: string, now = Date.now()): Promise<void> {
    await this.transaction(async () => {
      const changes = await this.updateOwnedJob(
        "UPDATE worker_jobs SET state = 'SUCCEEDED', updated_at = ?, lease_owner = NULL, lease_expires_at = NULL, lease_token = NULL WHERE id = ? AND state = 'RUNNING' AND lease_owner = ? AND lease_token = ? AND lease_expires_at > ?",
        [now, jobId, ownerId, leaseToken, now],
      );
      if (changes !== 1) throw new Error('WORKER_LEASE_NOT_OWNED');
      await this.audit('JOB_SUCCEEDED', null, jobId, now, 'SUCCEEDED');
    });
  }

  async fail(jobId: string, ownerId: string, leaseToken: string, errorCode: string, now = Date.now()): Promise<void> {
    await this.transaction(async () => {
      const current = await get<{ attempts: number; maxAttempts: number }>(this.db,
        "SELECT attempts, max_attempts AS maxAttempts FROM worker_jobs WHERE id = ? AND state = 'RUNNING' AND lease_owner = ? AND lease_token = ? AND lease_expires_at > ?",
        [jobId, ownerId, leaseToken, now]);
      if (!current) throw new Error('WORKER_LEASE_NOT_OWNED');
      const nextState = current.attempts >= current.maxAttempts ? 'DEAD_LETTER' : 'FAILED';
      const retryDelayMs = nextState === 'FAILED'
        ? Math.min(15 * 60_000, 1_000 * (2 ** Math.max(0, current.attempts - 1)))
        : 0;
      const changes = await this.updateOwnedJob(
        "UPDATE worker_jobs SET state = ?, updated_at = ?, available_at = ?, lease_owner = NULL, lease_expires_at = NULL, lease_token = NULL, last_error_code = ? WHERE id = ? AND state = 'RUNNING' AND lease_owner = ? AND lease_token = ? AND lease_expires_at > ?",
        [nextState, now, now + retryDelayMs, errorCode.slice(0, 120), jobId, ownerId, leaseToken, now],
      );
      if (changes !== 1) throw new Error('WORKER_LEASE_NOT_OWNED');
      await this.audit('JOB_FAILED', null, jobId, now, nextState);
    });
  }

  private async updateOwnedJob(sql: string, params: unknown[]): Promise<number> {
    return new Promise((resolve, reject) => this.db.run(sql, params, function (error) {
      if (error) reject(error);
      else resolve(this.changes);
    }));
  }

  async heartbeat(workerId: string, processId: string, status: string, now = Date.now(), currentJobId?: string): Promise<void> {
    if (!workerId || !processId || !status) throw new Error('INVALID_WORKER_HEARTBEAT');
    await this.transaction(async () => {
      await run(this.db, `INSERT INTO worker_heartbeats(worker_id, process_id, status, last_seen_at, current_job_id)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(worker_id, process_id) DO UPDATE SET status=excluded.status,
        last_seen_at=excluded.last_seen_at, current_job_id=excluded.current_job_id`,
      [workerId, processId, status, now, currentJobId ?? null]);
      // Heartbeats are mutable operational telemetry, not append-only audit events.
    });
  }

  async listJobs(limit = 100): Promise<QueueJob[]> {
    const bounded = Math.max(1, Math.min(500, Math.floor(limit)));
    return this.serialize(() => all<QueueJob>(this.db, `SELECT id, worker_id AS workerId, queue_name AS queue,
      title, objective, risk, state, attempts, max_attempts AS maxAttempts,
      created_at AS createdAt, updated_at AS updatedAt, available_at AS availableAt, lease_owner AS leaseOwner,
      lease_expires_at AS leaseExpiresAt, lease_token AS leaseToken, approval_id AS approvalId, last_error_code AS lastErrorCode
      FROM worker_jobs ORDER BY created_at DESC LIMIT ?`, [bounded]));
  }

  private async audit(type: string, workerId: string | null, jobId: string | null, now: number, detail: string): Promise<void> {
    await run(this.db, 'INSERT INTO worker_audit_events(event_type, worker_id, job_id, occurred_at, detail_code) VALUES (?, ?, ?, ?, ?)',
      [type, workerId, jobId, now, detail.slice(0, 120)]);
  }

  async close(): Promise<void> {
    await this.transactionTail;
    await new Promise<void>((resolve, reject) => this.db.close(error => error ? reject(error) : resolve()));
  }
}
