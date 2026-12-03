import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'node:child_process';
import { EncryptedStorage } from '../src/lib/encrypted-db.js';

function rememberEnv(keys: string[]): Record<string, string | undefined> {
  return Object.fromEntries(keys.map((key) => [key, process.env[key]]));
}

function restoreEnv(values: Record<string, string | undefined>): void {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function walletBalance(db: any, walletId: string): number {
  const wallet = db.getState().wallets.find((item: any) => item.id === walletId);
  assert.ok(wallet, `Expected wallet ${walletId} to remain present.`);
  return Number(wallet.balance);
}

async function main() {
  const envKeys = [
    'NODE_ENV',
    'SOVEREIGN_DB_FILE_PATH',
    'SOVEREIGN_DB_ENCRYPTION_KEY',
    'BOOTSTRAP_ADMIN_EMAIL',
    'BOOTSTRAP_ADMIN_PASSWORD',
    'BOOTSTRAP_ADMIN_TOTP_SECRET',
    'OWNER_EMAIL',
    'OWNER_OPEN_ID'
  ];
  const originalEnv = rememberEnv(envKeys);
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'unified7-ledger-core-'));
  const dbPath = path.join(tempRoot, 'ledger.enc');
  const encryptionKey = 'core-test-encryption-key-32-characters-minimum';

  try {
    process.env.NODE_ENV = 'test';
    process.env.SOVEREIGN_DB_FILE_PATH = dbPath;
    process.env.SOVEREIGN_DB_ENCRYPTION_KEY = encryptionKey;
    for (const key of ['BOOTSTRAP_ADMIN_EMAIL', 'BOOTSTRAP_ADMIN_PASSWORD', 'BOOTSTRAP_ADMIN_TOTP_SECRET', 'OWNER_EMAIL', 'OWNER_OPEN_ID']) {
      delete process.env[key];
    }

    // A missing production ledger must fail closed without creating a new file.
    const missingProductionPath = path.join(tempRoot, 'missing-production', 'database.json');
    const childCode = `import('./src/db/ledger.js').then(() => process.exit(3)).catch((error) => { if (error?.message === 'JSON_LEDGER_MISSING_FILE_RECOVERY_REQUIRED') process.exit(0); console.error(error); process.exit(2); });`;
    const child = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', childCode], {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'production',
        SOVEREIGN_DB_FILE_PATH: missingProductionPath,
        BOOTSTRAP_ADMIN_EMAIL: '',
        BOOTSTRAP_ADMIN_PASSWORD: '',
        BOOTSTRAP_ADMIN_TOTP_SECRET: '',
        OWNER_EMAIL: '',
        OWNER_OPEN_ID: ''
      }
    });
    assert.equal(child.status, 0, `Missing production ledger should fail closed. stderr: ${child.stderr}`);
    assert.equal(fs.existsSync(missingProductionPath), false, 'Production startup must not create a replacement ledger file.');

    const fixture = {
      users: [{
        id: 'owner-1',
        name: 'Test Owner',
        email: 'owner@example.test',
        passwordHash: 'existing-password-hash',
        salt: 'existing-salt',
        twoFactorSecret: 'EXISTING-TOTP-SECRET',
        twoFactorEnabled: true,
        kycLevel: 2,
        citizenship: 'CA',
        identityLocked: true,
        productionMode: 'live',
        blockchainLinked: true,
        lockedToEmail: 'owner@example.test',
        lockedAt: '2026-01-01T00:00:00.000Z',
        kycFullName: 'Test Owner',
        kycVerifiedAt: '2026-01-01T00:00:00.000Z'
      }],
      wallets: [
        {
          id: 'wallet-owner-usd',
          userId: 'owner-1',
          assetSymbol: 'USD',
          balance: 100,
          publicAddressEthereum: '',
          publicAddressBitcoin: '',
          identityLocked: true,
          productionMode: 'live',
          blockchainLinked: false,
          lockedToEmail: 'owner@example.test',
          lockedAt: '2026-01-01T00:00:00.000Z'
        },
        {
          id: 'wallet-orphan-btc',
          userId: 'orphan-owner',
          assetSymbol: 'BTC',
          balance: 0.25,
          publicAddressEthereum: '',
          publicAddressBitcoin: 'bc1qexampleaddress',
          identityLocked: true,
          productionMode: 'live',
          blockchainLinked: false,
          lockedToEmail: 'owner@example.test',
          lockedAt: '2026-01-02T00:00:00.000Z'
        }
      ],
      transactions: [],
      auditLogs: [],
      bankAccounts: [],
      yieldDestinations: []
    };

    EncryptedStorage.writeEncryptedFile(dbPath, JSON.stringify(fixture), encryptionKey);
    const { db } = await import('../src/db/ledger.js');

    const loaded = db.getState();
    assert.equal(loaded.users.length, 1, 'An orphan wallet must not synthesize a user or KYC profile.');
    assert.equal(loaded.users[0].kycLevel, 2, 'Existing KYC level must remain unchanged.');
    assert.equal(loaded.users[0].identityLocked, true, 'Existing identity lock must remain unchanged.');
    assert.equal(loaded.users[0].lockedAt, '2026-01-01T00:00:00.000Z', 'Existing lock timestamp must remain unchanged.');
    assert.equal(loaded.wallets.length, 2, 'Both original wallet rows must remain present.');
    assert.equal(loaded.wallets[1].balance, 0.25, 'Orphan wallet balance must remain unchanged.');

    const integrity = db.getIntegrityReport();
    assert.ok(integrity.errors.some((finding: any) => finding.code === 'WALLET_ORPHAN_USER'),
      'The integrity report must expose the orphan owner reference instead of fabricating identity data.');

    db.beginTransaction();
    db.execute('UPDATE wallets SET balance = ? WHERE id = ?', [150, 'wallet-owner-usd']);
    db.commit();
    assert.equal(walletBalance(db, 'wallet-owner-usd'), 150, 'Commit must publish staged state.');
    const committedPayload = EncryptedStorage.readEncryptedFile(dbPath, encryptionKey);
    assert.ok(committedPayload, 'Committed encrypted ledger must remain decryptable.');
    assert.equal(JSON.parse(committedPayload!).wallets.find((wallet: any) => wallet.id === 'wallet-owner-usd').balance, 150,
      'Commit must persist the staged balance to disk.');

    db.beginTransaction();
    db.execute('UPDATE wallets SET balance = ? WHERE id = ?', [250, 'wallet-owner-usd']);
    db.rollback();
    assert.equal(walletBalance(db, 'wallet-owner-usd'), 150, 'Rollback must discard staged state.');
    const afterRollback = EncryptedStorage.readEncryptedFile(dbPath, encryptionKey);
    assert.equal(JSON.parse(afterRollback!).wallets.find((wallet: any) => wallet.id === 'wallet-owner-usd').balance, 150,
      'Rollback must not change the persisted ledger.');

    const originalRenameSync = fs.renameSync;
    (fs as any).renameSync = (source: any, destination: any, ...args: any[]) => {
      if (path.resolve(String(destination)) === path.resolve(dbPath)) throw new Error('synthetic persistence failure');
      return originalRenameSync.call(fs, source, destination, ...args);
    };
    try {
      db.beginTransaction();
      db.execute('UPDATE wallets SET balance = ? WHERE id = ?', [300, 'wallet-owner-usd']);
      assert.throws(() => db.commit(), /LEDGER_PERSISTENCE_FAILED/,
        'A failed disk write must not be reported as a successful commit.');
    } finally {
      (fs as any).renameSync = originalRenameSync;
    }
    assert.equal(walletBalance(db, 'wallet-owner-usd'), 150,
      'A failed commit must immediately expose only the last persisted balance.');
    assert.throws(() => db.rollback(), /No transaction in progress/,
      'A failed commit must discard its staged transaction rather than leave it visible to later reads.');

    const originalRenameSync2 = fs.renameSync;
    (fs as any).renameSync = (source: any, destination: any, ...args: any[]) => {
      if (path.resolve(String(destination)) === path.resolve(dbPath)) throw new Error('synthetic persistence failure');
      return originalRenameSync2.call(fs, source, destination, ...args);
    };
    try {
      assert.throws(
        () => db.execute('UPDATE wallets SET balance = ? WHERE id = ?', [999, 'wallet-owner-usd']),
        /LEDGER_PERSISTENCE_FAILED/,
        'Non-transactional writes must surface persistence failure.'
      );
    } finally {
      (fs as any).renameSync = originalRenameSync2;
    }
    assert.equal(walletBalance(db, 'wallet-owner-usd'), 150,
      'A failed non-transactional write must revert in-memory state.');
    const afterFailure = EncryptedStorage.readEncryptedFile(dbPath, encryptionKey);
    assert.equal(JSON.parse(afterFailure!).wallets.find((wallet: any) => wallet.id === 'wallet-owner-usd').balance, 150,
      'A failed write must leave the last persisted encrypted ledger unchanged.');

    if (process.platform !== 'win32') {
      assert.equal(fs.statSync(dbPath).mode & 0o077, 0,
        'Encrypted ledger file must not be group/world accessible.');
    }

    const previousNodeEnv = process.env.NODE_ENV;
    const previousDbEncryptionKey = process.env.SOVEREIGN_DB_ENCRYPTION_KEY;
    const previousEncryptionKey = process.env.SOVEREIGN_ENCRYPTION_KEY;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.SOVEREIGN_DB_ENCRYPTION_KEY;
      delete process.env.SOVEREIGN_ENCRYPTION_KEY;
      assert.throws(
        () => db.execute('UPDATE wallets SET balance = ? WHERE id = ?', [500, 'wallet-owner-usd']),
        /LEDGER_ENCRYPTION_KEY_REQUIRED/,
        'Production writes must fail closed instead of silently writing plaintext when no encryption key is configured.'
      );
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousNodeEnv;
      if (previousDbEncryptionKey === undefined) delete process.env.SOVEREIGN_DB_ENCRYPTION_KEY; else process.env.SOVEREIGN_DB_ENCRYPTION_KEY = previousDbEncryptionKey;
      if (previousEncryptionKey === undefined) delete process.env.SOVEREIGN_ENCRYPTION_KEY; else process.env.SOVEREIGN_ENCRYPTION_KEY = previousEncryptionKey;
    }
    assert.equal(walletBalance(db, 'wallet-owner-usd'), 150,
      'A blocked plaintext fallback must leave the last persisted balance intact.');
    const afterEncryptionGuard = EncryptedStorage.readEncryptedFile(dbPath, encryptionKey);
    assert.equal(JSON.parse(afterEncryptionGuard!).wallets.find((wallet: any) => wallet.id === 'wallet-owner-usd').balance, 150,
      'A blocked production write must leave the existing encrypted ledger bytes readable and unchanged.');

    console.log('PASS: ledger commit/rollback, persistence failure rollback, orphan identity preservation, KYC lock preservation, and encrypted file permissions.');
  } finally {
    restoreEnv(originalEnv);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
