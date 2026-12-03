import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { EncryptedStorage } from '../src/lib/encrypted-db.js';
import { classifyBackupDurability, createLedgerBackup, isWithinDataMount } from './backup-ledger.js';

async function main() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'unified7-ledger-backup-'));
  const backupDir = path.join(tempRoot, 'backups');
  const plainPath = path.join(tempRoot, 'plain-ledger.json');
  const encryptedPath = path.join(tempRoot, 'encrypted-ledger.bin');
  const encryptionKey = 'backup-test-encryption-key-32-characters-minimum';

  try {
    fs.mkdirSync(backupDir, { recursive: true });
    const retainedFile = path.join(backupDir, 'older-unrelated-backup.bin');
    fs.writeFileSync(retainedFile, 'retain-me');

    const plainPayload = JSON.stringify({ users: [{ id: 'owner-1' }], wallets: [], transactions: [], auditLogs: [] });
    fs.writeFileSync(plainPath, plainPayload, 'utf8');
    const plain = createLedgerBackup({
      ledgerPath: plainPath,
      backupDir,
      mountInfoText: ''
    });
    assert.equal(plain.payloadClassification, 'PLAINTEXT_JSON');
    assert.equal(plain.payloadReadbackVerification, 'JSON_PARSE_OK');
    assert.equal(plain.copyVerification, 'BYTE_FOR_BYTE_MATCH');
    assert.equal(plain.durability, 'EPHEMERAL_OR_UNVERIFIED');
    assert.equal(plain.restoreVerification, 'NOT_PERFORMED');
    assert.equal(fs.readFileSync(plain.backupPath, 'utf8'), plainPayload);
    assert.ok(fs.existsSync(retainedFile), 'Backup creation must not prune unrelated or older files.');
    if (process.platform !== 'win32') {
      assert.equal(fs.statSync(plain.backupPath).mode & 0o077, 0, 'Backup file must be owner-only.');
    }

    EncryptedStorage.writeEncryptedFile(encryptedPath, plainPayload, encryptionKey);
    const encrypted = createLedgerBackup({
      ledgerPath: encryptedPath,
      backupDir,
      encryptionKey,
      mountInfoText: ''
    });
    assert.equal(encrypted.payloadClassification, 'AES_256_GCM_VERIFIED');
    assert.equal(encrypted.payloadReadbackVerification, 'AES_256_GCM_DECRYPT_AND_JSON_PARSE_OK');
    assert.equal(encrypted.copyVerification, 'BYTE_FOR_BYTE_MATCH');
    assert.equal(encrypted.restoreVerification, 'NOT_PERFORMED');
    assert.equal(EncryptedStorage.readEncryptedFile(encrypted.backupPath, encryptionKey), plainPayload);

    const fakeExt4MountInfo = '36 25 0:32 / /data rw,relatime - ext4 /dev/sda rw';
    const fakeTmpfsMountInfo = '37 25 0:33 / /data rw,relatime - tmpfs tmpfs rw';
    assert.equal(isWithinDataMount('/data/backups', fakeExt4MountInfo), true);
    assert.equal(isWithinDataMount('/tmp/backups', fakeExt4MountInfo), false);
    assert.equal(isWithinDataMount('/data/../tmp/backups', fakeExt4MountInfo), false);
    assert.equal(classifyBackupDurability('/data/backups', fakeExt4MountInfo), 'DATA_MOUNT_PRESENT_DURABILITY_UNVERIFIED',
      'Even a mounted filesystem must not be reported as proof of durable backup storage.');
    assert.equal(classifyBackupDurability('/data/backups', fakeTmpfsMountInfo), 'DATA_MOUNT_PRESENT_DURABILITY_UNVERIFIED',
      'A tmpfs mount is mount-presence evidence only, not durable storage.');
    assert.equal(classifyBackupDurability('/tmp/backups', fakeExt4MountInfo), 'EPHEMERAL_OR_UNVERIFIED');

    if (process.platform !== 'win32') {
      const symlinkBackupDir = path.join(tempRoot, 'backups-symlink');
      fs.symlinkSync(tempRoot, symlinkBackupDir, 'dir');
      const symlinkBackup = createLedgerBackup({
        ledgerPath: plainPath,
        backupDir: symlinkBackupDir,
        mountInfoText: fakeExt4MountInfo
      });
      assert.equal(symlinkBackup.durability, 'EPHEMERAL_OR_UNVERIFIED',
        'A symlink under a mount path must not be reported as persistent when its real path is elsewhere.');
    }

    assert.throws(() => createLedgerBackup({
      ledgerPath: path.join(tempRoot, 'missing-ledger.json'),
      backupDir,
      mountInfoText: ''
    }), /LEDGER_SOURCE_NOT_FOUND/);

    console.log('PASS: backup byte verification, encrypted payload readback, mount classification, owner-only file mode, and no pruning.');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
