import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EncryptedStorage } from '../src/lib/encrypted-db.js';

function sha256(bytes: Buffer): string {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function writeManifestExclusive(filePath: string, value: unknown): void {
  const tempPath = `${filePath}.tmp`;
  const json = JSON.stringify(value, null, 2) + '\n';
  fs.writeFileSync(tempPath, json, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  if (fs.readFileSync(tempPath, 'utf8') !== json || fs.existsSync(filePath)) {
    fs.unlinkSync(tempPath);
    throw new Error('BACKUP_MANIFEST_VERIFICATION_FAILED');
  }
  fs.renameSync(tempPath, filePath);
}

console.log('Starting non-destructive ledger backup...');

const defaultLedgerPath = fs.existsSync('./src/db/database.json')
  ? './src/db/database.json'
  : './ledger_db.json';
const ledgerPath = path.resolve(process.env.SOVEREIGN_LEDGER_PATH || defaultLedgerPath);
const backupDir = path.join(path.dirname(ledgerPath), 'backups');

if (!fs.existsSync(ledgerPath) || !fs.statSync(ledgerPath).isFile()) {
  console.error(`Ledger file not found at: ${ledgerPath}. Backup aborted.`);
  process.exit(1);
}

const encryptionKey = process.env.SOVEREIGN_DB_ENCRYPTION_KEY || process.env.SOVEREIGN_ENCRYPTION_KEY;
const isProduction = String(process.env.NODE_ENV || '').trim() === 'production';
const dataMountAvailable = fs.existsSync('/data') && fs.statSync('/data').isDirectory();
if (isProduction && (!dataMountAvailable || !ledgerPath.startsWith('/data/'))) {
  console.error('Production backup requires the verified /data persistent mount. No backup was written.');
  process.exit(1);
}
let encryptedAndAuthenticated = false;

if (encryptionKey && encryptionKey.trim().length >= 32) {
  const decrypted = EncryptedStorage.readEncryptedFile(ledgerPath, encryptionKey);
  if (decrypted) {
    JSON.parse(decrypted);
    encryptedAndAuthenticated = true;
  }
}

if (isProduction && !encryptedAndAuthenticated) {
  console.error('Production ledger is not authenticated encrypted data. Backup aborted without modifying the source.');
  process.exit(1);
}

fs.mkdirSync(backupDir, { recursive: true });

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupExtension = encryptedAndAuthenticated ? 'enc' : 'backup';
const backupPath = path.join(backupDir, `ledger_db_backup_${timestamp}.${backupExtension}`);
const tempPath = `${backupPath}.tmp`;

try {
  if (fs.existsSync(backupPath) || fs.existsSync(tempPath)) {
    throw new Error('BACKUP_TARGET_ALREADY_EXISTS');
  }

  const sourceBytes = fs.readFileSync(ledgerPath);
  const sourceHash = sha256(sourceBytes);
  fs.writeFileSync(tempPath, sourceBytes, { flag: 'wx', mode: 0o600 });

  const copiedBytes = fs.readFileSync(tempPath);
  const copiedHash = sha256(copiedBytes);
  if (!sourceBytes.equals(copiedBytes) || copiedHash !== sourceHash) {
    fs.unlinkSync(tempPath);
    throw new Error('BACKUP_BYTE_VERIFICATION_FAILED');
  }

  fs.renameSync(tempPath, backupPath);

  const manifestPath = `${backupPath}.manifest.json`;
  writeManifestExclusive(manifestPath, {
    createdAt: new Date().toISOString(),
    sourceFileName: path.basename(ledgerPath),
    backupFileName: path.basename(backupPath),
    sizeBytes: sourceBytes.length,
    sha256: sourceHash,
    encryptedAndAuthenticated: encryptedAndAuthenticated,
    byteForByteCopyVerified: true,
    restoreTested: false,
    offsite: false
  });

  console.log(`Verified ledger backup created: ${backupPath}`);
  console.log(`SHA-256: ${sourceHash}`);
  console.log('Existing backups were preserved; automatic pruning is disabled.');
} catch (err: any) {
  console.error('Failed to write verified ledger backup:', err?.message || err);
  process.exit(1);
}
