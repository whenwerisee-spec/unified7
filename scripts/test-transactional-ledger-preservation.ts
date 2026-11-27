import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TransactionalLedgerEngine } from '../src/lib/transactional-ledger.js';

const originalNodeEnv = process.env.NODE_ENV;
const originalLedgerPath = process.env.LEDGER_DB_PATH;
const root = mkdtempSync(join(tmpdir(), 'unified7-ledger-preservation-'));

try {
  process.env.NODE_ENV = 'test';

  const corruptPath = join(root, 'corrupt.sqlite');
  const corruptBytes = Buffer.from('not-a-sqlite-database; preserve this file');
  writeFileSync(corruptPath, corruptBytes);
  process.env.LEDGER_DB_PATH = corruptPath;
  await assert.rejects(
    () => TransactionalLedgerEngine.init(),
    /TRANSACTIONAL_LEDGER_INVALID_FILE_PRESERVED/
  );
  assert.deepEqual(readFileSync(corruptPath), corruptBytes,
    'Invalid existing ledger bytes must remain byte-for-byte unchanged.');
  assert.equal(readdirSync(root).some((name) => name.startsWith('corrupt.sqlite.corrupt.')), false,
    'The engine must not rename or quarantine the original ledger automatically.');

  const emptyPath = join(root, 'empty.sqlite');
  writeFileSync(emptyPath, Buffer.alloc(0));
  process.env.LEDGER_DB_PATH = emptyPath;
  await assert.rejects(
    () => TransactionalLedgerEngine.init(),
    /TRANSACTIONAL_LEDGER_EMPTY_FILE_PRESERVED/
  );
  assert.equal(readFileSync(emptyPath).length, 0,
    'An existing empty ledger file must not be replaced with a new database.');

  console.log('PASS: transactional ledger fails closed and preserves malformed/empty existing files.');
} finally {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalLedgerPath === undefined) delete process.env.LEDGER_DB_PATH;
  else process.env.LEDGER_DB_PATH = originalLedgerPath;
  rmSync(root, { recursive: true, force: true });
}
