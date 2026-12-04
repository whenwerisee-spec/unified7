import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { EncryptedStorage } from '../src/lib/encrypted-db.js';
import { readLedgerPayloadStrict } from '../src/db/ledger-encryption-guard.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unified7-ledger-guard-'));
const file = path.join(dir, 'ledger.bin');
const key = 'synthetic-test-key-never-for-production';
const payload = JSON.stringify({ users: [], wallets: [], transactions: [], auditLogs: [] });

try {
  const encrypted = EncryptedStorage.encrypt(payload, key);
  fs.writeFileSync(file, encrypted);
  assert.equal(readLedgerPayloadStrict(file, key), payload, 'valid encrypted fixture reads');

  const originalHash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  assert.throws(() => readLedgerPayloadStrict(file), /LEDGER_ENCRYPTION_KEY_REQUIRED/);
  assert.throws(() => readLedgerPayloadStrict(file, 'wrong-synthetic-key'), /LEDGER_DECRYPTION_FAILED/);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), originalHash,
    'wrong-key read preserves original bytes');
  const tampered = Buffer.from(encrypted, 'base64');
  tampered[tampered.length - 1] ^= 0x01;
  fs.writeFileSync(file, tampered.toString('base64'));
  assert.throws(() => readLedgerPayloadStrict(file, key), /LEDGER_DECRYPTION_FAILED/);
  fs.writeFileSync(file, encrypted.slice(0, 20));
  assert.throws(() => readLedgerPayloadStrict(file, key), /LEDGER_DECRYPTION_FAILED/);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== originalHash, true,
    'test corruption is isolated to synthetic fixture');

  fs.writeFileSync(file, JSON.stringify({ users: [], wallets: [], transactions: [], auditLogs: [] }));
  const plaintextHash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  assert.throws(() => readLedgerPayloadStrict(file, key), /LEDGER_PLAINTEXT_REQUIRES_APPROVED_RECOVERY/);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), plaintextHash,
    'legacy plaintext fixture remains byte-for-byte unchanged');

  fs.writeFileSync(file, '');
  assert.throws(() => readLedgerPayloadStrict(file, key), /LEDGER_PAYLOAD_INVALID/);

  fs.writeFileSync(file, EncryptedStorage.encrypt('not-json', key));
  assert.throws(() => readLedgerPayloadStrict(file, key), /LEDGER_PAYLOAD_INVALID/);

  console.log('PASS ledger encryption fail-closed fixtures');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
