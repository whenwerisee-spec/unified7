import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TransactionalLedgerEngine } from '../src/lib/transactional-ledger.js';

const originalNodeEnv = process.env.NODE_ENV;
const originalLedgerPath = process.env.LEDGER_DB_PATH;
const originalBootstrap = process.env.ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP;
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'unified7-transactional-ledger-guard-'));
const ledgerPath = path.join(directory, 'ledger.sqlite');

function restoreEnvironment(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

try {
  process.env.NODE_ENV = 'production';
  process.env.LEDGER_DB_PATH = ledgerPath;
  delete process.env.ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP;

  await assert.rejects(
    TransactionalLedgerEngine.init(),
    /PRODUCTION_LEDGER_MISSING/,
    'production must not create a replacement ledger when the configured file is absent'
  );
  assert.equal(fs.existsSync(ledgerPath), false, 'missing-ledger check must not create a file');

  fs.writeFileSync(ledgerPath, Buffer.alloc(0));
  await assert.rejects(
    TransactionalLedgerEngine.init(),
    /EXISTING_LEDGER_EMPTY/,
    'an existing zero-byte ledger must fail closed'
  );
  assert.equal(fs.statSync(ledgerPath).size, 0, 'zero-byte ledger must remain untouched');

  const corruptBytes = Buffer.from('not-a-sqlite-ledger');
  fs.writeFileSync(ledgerPath, corruptBytes);
  const originalHash = crypto.createHash('sha256').update(fs.readFileSync(ledgerPath)).digest('hex');
  await assert.rejects(
    TransactionalLedgerEngine.init(),
    /(SQLITE_OPEN_FAILED|SQLITE_INTEGRITY_CHECK_FAILED)/,
    'a malformed existing ledger must fail closed'
  );
  const afterHash = crypto.createHash('sha256').update(fs.readFileSync(ledgerPath)).digest('hex');
  assert.equal(afterHash, originalHash, 'corrupt ledger bytes must remain unchanged');

  const blockerPath = path.join(directory, 'not-a-directory');
  fs.writeFileSync(blockerPath, 'preserve-this-parent-file');
  process.env.LEDGER_DB_PATH = path.join(blockerPath, 'ledger.sqlite');
  process.env.ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP = 'true';
  await assert.rejects(
    TransactionalLedgerEngine.init(),
    /PERSISTENCE_WRITE_FAILED/,
    'a failed durable write must be surfaced instead of reporting initialization success'
  );
  assert.equal(fs.readFileSync(blockerPath, 'utf8'), 'preserve-this-parent-file',
    'failed persistence must not overwrite the parent file');

  console.log('PASS transactional ledger missing, empty, corrupt, and persistence-failure fixtures');
} finally {
  restoreEnvironment('NODE_ENV', originalNodeEnv);
  restoreEnvironment('LEDGER_DB_PATH', originalLedgerPath);
  restoreEnvironment('ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP', originalBootstrap);
  fs.rmSync(directory, { recursive: true, force: true });
}
