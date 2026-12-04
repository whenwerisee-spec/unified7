/**
 * UNIFIED7 encrypted ledger backup.
 *
 * Copies the existing authenticated encrypted ledger bytes without exporting
 * in-memory account, KYC, bank, wallet, or transaction records as plaintext.
 * Backups are never automatically pruned. This is a local volume backup, not
 * an off-site backup or a substitute for a tested restore.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db } from '../src/db/ledger.js';
import { EncryptedStorage } from '../src/lib/encrypted-db.js';
import { secretsManager } from '../src/lib/secrets-manager.js';

function sha256(bytes: Buffer): string {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function writeJsonExclusive(filePath: string, value: unknown): void {
  const tempPath = `${filePath}.tmp`;
  const json = JSON.stringify(value, null, 2) + '\n';
  fs.writeFileSync(tempPath, json, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  const written = fs.readFileSync(tempPath, 'utf8');
  if (written !== json) {
    fs.unlinkSync(tempPath);
    throw new Error('BACKUP_MANIFEST_VERIFICATION_FAILED');
  }
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(tempPath);
    throw new Error('BACKUP_TARGET_ALREADY_EXISTS');
  }
  fs.renameSync(tempPath, filePath);
}

async function createUnifiedMasterBackup() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const ledgerPath = path.resolve(db.exportEncryptedState().filePath);
  const encryptionKey = process.env.SOVEREIGN_DB_ENCRYPTION_KEY || process.env.SOVEREIGN_ENCRYPTION_KEY;
  const isProduction = String(process.env.NODE_ENV || '').trim() === 'production';
  const dataMountAvailable = fs.existsSync('/data') && fs.statSync('/data').isDirectory();

  if (isProduction && (!dataMountAvailable || !ledgerPath.startsWith('/data/'))) {
    throw new Error('PERSISTENT_LEDGER_MOUNT_REQUIRED: production backup refused on a non-persistent path.');
  }

  if (!fs.existsSync(ledgerPath) || !fs.statSync(ledgerPath).isFile()) {
    throw new Error('SOURCE_LEDGER_NOT_FOUND: refusing to create an empty or replacement backup.');
  }
  if (!encryptionKey || encryptionKey.trim().length < 32) {
    throw new Error('LEDGER_ENCRYPTION_KEY_REQUIRED: encrypted backup verification cannot proceed.');
  }

  const encryptedPayload = EncryptedStorage.readEncryptedFile(ledgerPath, encryptionKey);
  if (!encryptedPayload) {
    throw new Error('SOURCE_LEDGER_AUTHENTICATION_FAILED: source bytes were not changed.');
  }
  JSON.parse(encryptedPayload);

  const sourceBytes = fs.readFileSync(ledgerPath);
  const sourceHash = sha256(sourceBytes);
  const backupDir = path.join(path.dirname(ledgerPath), 'backups', 'unified_master');
  fs.mkdirSync(backupDir, { recursive: true });

  const backupPath = path.join(backupDir, `unified7_ledger_${timestamp}.enc`);
  const tempPath = `${backupPath}.tmp`;
  if (fs.existsSync(backupPath) || fs.existsSync(tempPath)) {
    throw new Error('BACKUP_TARGET_ALREADY_EXISTS');
  }

  fs.writeFileSync(tempPath, sourceBytes, { flag: 'wx', mode: 0o600 });
  const copiedBytes = fs.readFileSync(tempPath);
  const copiedHash = sha256(copiedBytes);
  if (!sourceBytes.equals(copiedBytes) || copiedHash !== sourceHash) {
    fs.unlinkSync(tempPath);
    throw new Error('BACKUP_BYTE_VERIFICATION_FAILED: source ledger remains unchanged.');
  }
  fs.renameSync(tempPath, backupPath);

  const secretsInventory = await secretsManager.getSecretsInventory();
  const safeSecretsInventory = secretsInventory.map((item) => ({
    name: item.name,
    source: item.source,
    lastRefreshedAt: item.lastRefreshedAt,
    isMasked: item.isMasked
  }));

  const manifest = {
    backupName: 'UNIFIED7 encrypted ledger snapshot',
    backupVersion: '2.0.0',
    createdAt: new Date().toISOString(),
    verification: {
      sourceAuthenticated: true,
      byteForByteCopyVerified: true,
      sha256: sourceHash,
      sizeBytes: sourceBytes.length,
      restoreTested: false,
      offsite: false
    },
    ledgerBackup: {
      sourceFileName: path.basename(ledgerPath),
      backupFileName: path.basename(backupPath),
      backupPath
    },
    secretsInventory: {
      metadataOnly: true,
      totalSecretsMapped: safeSecretsInventory.length,
      secrets: safeSecretsInventory
    }
  };

  const manifestPath = path.join(backupDir, `unified7_manifest_${timestamp}.json`);
  writeJsonExclusive(manifestPath, manifest);

  console.log('Encrypted ledger backup created and byte-for-byte verified.');
  console.log(`Ledger backup: ${backupPath}`);
  console.log(`Manifest: ${manifestPath}`);
  console.log('No ledger records or secret values were exported into plaintext JSON.');
  console.log('No existing backups were pruned or deleted.');
}

createUnifiedMasterBackup().catch((err) => {
  console.error('Encrypted ledger backup failed:', err?.message || err);
  process.exit(1);
});
