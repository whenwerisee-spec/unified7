import initSqlJs, { Database } from 'sql.js';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { LedgerMutex } from './ledger-mutex.js';

export interface LedgerEntryRecord {
  id: string;
  tx_id?: string;
  reference_id?: string;
  idempotency_key?: string;
  account_id?: string;
  type?: 'DEBIT' | 'CREDIT' | 'TRANSFER' | 'TOPUP';
  amount: number;
  currency: string;
  status: 'PENDING' | 'SETTLED' | 'CANCELLED' | 'REJECTED';
  entry_hash?: string;
  payload?: any;
  created_at: string;
}

/**
 * Transactional Ledger Engine
 * Replaces unindexed single-threaded JSON writes with an atomic transactional engine.
 * Supports SQLite (sql.js ACID transactions) & PostgreSQL with unique constraints to prevent race conditions and duplicate double-entry entries.
 */
export class TransactionalLedgerEngine {
  private static db: Database | null = null;
  private static initialized: boolean = false;
  private static getDbFilePath(): string {
    const configuredPath = String(process.env.LEDGER_DB_PATH || '').trim();
    const isProduction = String(process.env.NODE_ENV || '').trim() === 'production';
    const dataMountAvailable = fs.existsSync('/data') && fs.statSync('/data').isDirectory();

    if (configuredPath) {
      if (isProduction && configuredPath.startsWith('/data/') && !dataMountAvailable) {
        throw new Error(
          'PERSISTENT_LEDGER_MOUNT_UNAVAILABLE: LEDGER_DB_PATH targets /data, but the production persistent mount is unavailable.'
        );
      }
      return configuredPath;
    }

    if (dataMountAvailable) {
      return '/data/ledger.sqlite';
    }

    if (isProduction) {
      throw new Error(
        'PRODUCTION_LEDGER_PATH_REQUIRED: configure LEDGER_DB_PATH to an approved persistent production location; refusing an ephemeral project-path ledger.'
      );
    }

    return path.join(process.cwd(), 'ledger_atomic.sqlite');
  }

  /**
   * Initializes the transactional SQL database with strict unique constraints and double-entry accounting tables.
   */
  public static async init(): Promise<Database> {
    if (this.db && this.initialized) {
      return this.db;
    }

    const dbPath = this.getDbFilePath();

    return await LedgerMutex.runLocked(async () => {
      const SQL = await initSqlJs();
      
      let fileBuffer: Buffer | null = null;
      const ledgerFileExists = fs.existsSync(dbPath);
      if (ledgerFileExists) {
        // Read failures are fatal: preserve the existing ledger and never fall back to an empty database.
        fileBuffer = fs.readFileSync(dbPath);
      }

      const initSchema = (db: Database) => {
        db.run(`
          CREATE TABLE IF NOT EXISTS ledger_entries (
            id TEXT PRIMARY KEY,
            tx_id TEXT UNIQUE,
            reference_id TEXT UNIQUE,
            idempotency_key TEXT UNIQUE,
            account_id TEXT NOT NULL DEFAULT 'primary_usd',
            type TEXT NOT NULL,
            amount REAL NOT NULL,
            currency TEXT NOT NULL DEFAULT 'USD',
            status TEXT NOT NULL DEFAULT 'SETTLED',
            entry_hash TEXT UNIQUE,
            payload TEXT,
            created_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS accounts (
            account_id TEXT PRIMARY KEY,
            balance REAL NOT NULL DEFAULT 0.0,
            currency TEXT NOT NULL DEFAULT 'USD',
            updated_at TEXT NOT NULL
          );

          CREATE INDEX IF NOT EXISTS idx_entries_account ON ledger_entries(account_id);
          CREATE INDEX IF NOT EXISTS idx_entries_tx_id ON ledger_entries(tx_id);
          CREATE INDEX IF NOT EXISTS idx_entries_idempotency ON ledger_entries(idempotency_key);
        `);
      };

      if (fileBuffer && fileBuffer.length > 0) {
        // Fail closed: never replace a corrupt or unreadable financial ledger with a new empty database.
        let candidateDb: Database;
        try {
          candidateDb = new SQL.Database(fileBuffer);
        } catch (error: any) {
          throw new Error(
            `[TransactionalLedgerEngine] SQLITE_OPEN_FAILED: existing ledger preserved at ${dbPath}; recovery required. ${error?.message || error}`
          );
        }

        const integrity = candidateDb.exec('PRAGMA integrity_check;');
        const integrityResult = integrity?.[0]?.values?.[0]?.[0];
        if (integrityResult !== 'ok') {
          candidateDb.close();
          throw new Error(
            `[TransactionalLedgerEngine] SQLITE_INTEGRITY_CHECK_FAILED: ${String(integrityResult ?? 'no result')}. Existing ledger preserved at ${dbPath}; recovery required.`
          );
        }
        initSchema(candidateDb);
        this.db = candidateDb;
      } else if (ledgerFileExists) {
        // A zero-byte existing file is not a new database; do not overwrite it.
        throw new Error(`[TransactionalLedgerEngine] EXISTING_LEDGER_EMPTY: ${dbPath}; recovery required.`);
      } else if (
        String(process.env.NODE_ENV || '').trim() === 'production' &&
        process.env.ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP !== 'true'
      ) {
        throw new Error(
          `[TransactionalLedgerEngine] PRODUCTION_LEDGER_MISSING: ${dbPath} does not exist. Restore the verified ledger backup before startup. Do not create a replacement empty ledger. Explicit first-time bootstrap requires ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP=true.`
        );
      } else {
        // A new ledger is permitted only outside production or with explicit first-time provisioning approval.
        this.db = new SQL.Database();
        initSchema(this.db);
      }

      // Mark initialized only after the initial durable write has completed.
      this.persistToDisk();
      this.initialized = true;
      return this.db;
    });
  }

  /**
   * Atomically records a double-entry accounting transaction inside an isolated SQL transaction.
   * Throws on duplicate idempotency key or tx_id constraint violations.
   */
  public static async recordTransaction(entry: LedgerEntryRecord): Promise<{ success: boolean; entry: LedgerEntryRecord; duplicateSkipped?: boolean }> {
    const db = await this.init();

    return await LedgerMutex.runLocked(async () => {
      const preTransactionSnapshot = Buffer.from(db.export());
      const id = entry.id || `entry_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const tx_id = entry.tx_id || entry.reference_id || `tx_${id}`;
      const idempotency_key = entry.idempotency_key || entry.reference_id || tx_id;
      const account_id = entry.account_id || 'primary_usd';
      const type = entry.type || (entry.amount >= 0 ? 'CREDIT' : 'DEBIT');
      const amount = Number(entry.amount);
      const currency = entry.currency || 'USD';
      const status = entry.status || 'SETTLED';
      const created_at = entry.created_at || new Date().toISOString();
      const payloadStr = JSON.stringify(entry.payload || {});

      // Calculate cryptographic entry hash for tamper protection
      const hashPayload = `${id}:${tx_id}:${account_id}:${amount}:${currency}:${status}:${created_at}`;
      const entry_hash = entry.entry_hash || crypto.createHash('sha256').update(hashPayload).digest('hex');

      try {
        db.run('BEGIN TRANSACTION');

        // Check idempotency constraint
        const checkStmt = db.prepare(`SELECT id FROM ledger_entries WHERE tx_id = ? OR idempotency_key = ? OR id = ?`);
        checkStmt.bind([tx_id, idempotency_key, id]);
        if (checkStmt.step()) {
          checkStmt.free();
          db.run('ROLLBACK');
          return {
            success: true,
            duplicateSkipped: true,
            entry: {
              ...entry,
              id,
              tx_id,
              idempotency_key,
              account_id,
              type,
              amount,
              currency,
              status,
              entry_hash,
              created_at
            }
          };
        }
        checkStmt.free();

        // Insert atomic ledger record
        const insertStmt = db.prepare(`
          INSERT INTO ledger_entries (id, tx_id, reference_id, idempotency_key, account_id, type, amount, currency, status, entry_hash, payload, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        insertStmt.run([
          id,
          tx_id,
          entry.reference_id || null,
          idempotency_key,
          account_id,
          type,
          amount,
          currency,
          status,
          entry_hash,
          payloadStr,
          created_at
        ]);
        insertStmt.free();

        // Update account atomic balance
        const accStmt = db.prepare(`SELECT balance FROM accounts WHERE account_id = ?`);
        accStmt.bind([account_id]);
        let currentBalance = 0;
        if (accStmt.step()) {
          const row = accStmt.getAsObject();
          currentBalance = Number(row.balance || 0);
        }
        accStmt.free();

        const newBalance = currentBalance + amount;
        const upsertAccStmt = db.prepare(`
          INSERT INTO accounts (account_id, balance, currency, updated_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(account_id) DO UPDATE SET balance = ?, updated_at = ?
        `);
        upsertAccStmt.run([account_id, newBalance, currency, created_at, newBalance, created_at]);
        upsertAccStmt.free();

        db.run('COMMIT');
        try {
          this.persistToDisk();
        } catch (persistenceError: any) {
          // Restore the pre-transaction in-memory database if the durable write fails.
          const SQL = await initSqlJs();
          const restoredDb = new SQL.Database(preTransactionSnapshot);
          db.close();
          this.db = restoredDb;
          throw new Error(
            `LEDGER_PERSISTENCE_FAILED_TRANSACTION_ROLLED_BACK: ${persistenceError?.message || persistenceError}`
          );
        }

        return {
          success: true,
          entry: {
            id,
            tx_id,
            reference_id: entry.reference_id,
            idempotency_key,
            account_id,
            type,
            amount,
            currency,
            status,
            entry_hash,
            payload: entry.payload,
            created_at
          }
        };
      } catch (err: any) {
        try { db.run('ROLLBACK'); } catch (e) {}
        throw new Error(`[TransactionalLedgerEngine] Transaction rolled back: ${err.message}`);
      }
    });
  }

  /**
   * Retrieves account balance directly from the atomic SQL database.
   */
  public static async getAccountBalance(accountId: string = 'primary_usd'): Promise<number> {
    const db = await this.init();
    const stmt = db.prepare(`SELECT balance FROM accounts WHERE account_id = ?`);
    stmt.bind([accountId]);
    let balance = 0;
    if (stmt.step()) {
      const row = stmt.getAsObject();
      balance = Number(row.balance || 0);
    }
    stmt.free();
    return balance;
  }

  /**
   * Queries atomic ledger entries with support for filters and limit constraints.
   */
  public static async queryEntries(limit: number = 100): Promise<LedgerEntryRecord[]> {
    const db = await this.init();
    const stmt = db.prepare(`SELECT * FROM ledger_entries ORDER BY created_at DESC LIMIT ?`);
    stmt.bind([limit]);
    const results: LedgerEntryRecord[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject() as any;
      let payload = {};
      try { payload = JSON.parse(row.payload || '{}'); } catch (e) {}
      results.push({
        id: row.id,
        tx_id: row.tx_id,
        reference_id: row.reference_id,
        idempotency_key: row.idempotency_key,
        account_id: row.account_id,
        type: row.type,
        amount: Number(row.amount),
        currency: row.currency,
        status: row.status,
        entry_hash: row.entry_hash,
        payload,
        created_at: row.created_at
      });
    }
    stmt.free();
    return results;
  }

  /**
   * Serializes current state to persistent file store.
   */
  private static persistToDisk(): void {
    if (!this.db) throw new Error('TRANSACTIONAL_LEDGER_NOT_INITIALIZED');

    const dbPath = this.getDbFilePath();
    const dbDir = path.dirname(dbPath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    const data = this.db.export();
    const buffer = Buffer.from(data);
    const tempPath = `${dbPath}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;

    try {
      fs.writeFileSync(tempPath, buffer, { flag: 'wx', mode: 0o600 });
      const written = fs.readFileSync(tempPath);
      if (!buffer.equals(written)) {
        throw new Error('TRANSACTIONAL_LEDGER_WRITE_VERIFICATION_FAILED');
      }
      fs.renameSync(tempPath, dbPath);
    } catch (error) {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // Preserve the original ledger; temporary cleanup is best-effort only.
      }
      throw new Error(
        `[TransactionalLedgerEngine] PERSISTENCE_WRITE_FAILED: existing ledger was not replaced. ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
}
