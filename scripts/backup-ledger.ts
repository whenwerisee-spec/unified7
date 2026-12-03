import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { EncryptedStorage } from '../src/lib/encrypted-db.js';

export type LedgerBackupResult = {
  backupPath: string;
  sizeBytes: number;
  sha256: string;
  payloadClassification: 'PLAINTEXT_JSON' | 'AES_256_GCM_VERIFIED' | 'ENCRYPTION_UNVERIFIED' | 'UNKNOWN_BINARY_OR_ENCRYPTED';
  copyVerification: 'BYTE_FOR_BYTE_MATCH';
  payloadReadbackVerification: 'JSON_PARSE_OK' | 'AES_256_GCM_DECRYPT_AND_JSON_PARSE_OK' | 'OPAQUE_BYTES_ONLY';
  durability: 'DATA_MOUNT_PRESENT_DURABILITY_UNVERIFIED' | 'EPHEMERAL_OR_UNVERIFIED';
  directorySync: 'SYNCED' | 'UNAVAILABLE';
  restoreVerification: 'NOT_PERFORMED';
};

type BackupOptions = {
  ledgerPath?: string;
  backupDir?: string;
  encryptionKey?: string;
  mountInfoText?: string;
  now?: Date;
};

function sha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function decodeMountInfoField(value: string): string {
  return value
    .replace(/\\040/g, ' ')
    .replace(/\\011/g, '\t')
    .replace(/\\012/g, '\n')
    .replace(/\\134/g, '\\');
}

/** True only when mountinfo reports a /data mount containing the resolved target path. */
export function isWithinDataMount(targetPath: string, mountInfoText: string): boolean {
  const resolvedTarget = path.resolve(targetPath);
  if (resolvedTarget !== '/data' && !resolvedTarget.startsWith('/data/')) return false;

  return mountInfoText.split('\n').some((line) => {
    const separator = line.indexOf(' - ');
    if (separator < 0) return false;
    const leftFields = line.slice(0, separator).split(' ');
    const mountPoint = decodeMountInfoField(leftFields[4] || '');
    return mountPoint === '/data';
  });
}

/** A mount is evidence of mount presence only, not backup durability or restoreability. */
export function classifyBackupDurability(targetPath: string, mountInfoText: string): LedgerBackupResult['durability'] {
  return isWithinDataMount(targetPath, mountInfoText)
    ? 'DATA_MOUNT_PRESENT_DURABILITY_UNVERIFIED'
    : 'EPHEMERAL_OR_UNVERIFIED';
}

function readStableSource(sourcePath: string): Buffer {
  const fd = fs.openSync(sourcePath, 'r');
  try {
    const before = fs.fstatSync(fd);
    if (!before.isFile()) throw new Error('LEDGER_SOURCE_NOT_A_FILE');
    const data = fs.readFileSync(fd);
    const after = fs.fstatSync(fd);
    if (
      before.dev !== after.dev ||
      before.ino !== after.ino ||
      before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs ||
      data.length !== after.size
    ) {
      throw new Error('LEDGER_CHANGED_DURING_BACKUP');
    }
    return data;
  } finally {
    fs.closeSync(fd);
  }
}

function classifyPayload(data: Buffer, encryptionKey?: string): {
  payloadClassification: LedgerBackupResult['payloadClassification'];
  payloadReadbackVerification: LedgerBackupResult['payloadReadbackVerification'];
} {
  const text = data.toString('utf8').trim();
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      JSON.parse(text);
      return {
        payloadClassification: 'PLAINTEXT_JSON',
        payloadReadbackVerification: 'JSON_PARSE_OK'
      };
    } catch {
      return {
        payloadClassification: 'ENCRYPTION_UNVERIFIED',
        payloadReadbackVerification: 'OPAQUE_BYTES_ONLY'
      };
    }
  }

  if (encryptionKey) {
    const decrypted = EncryptedStorage.decrypt(text, encryptionKey);
    if (decrypted !== null) {
      try {
        JSON.parse(decrypted);
        return {
          payloadClassification: 'AES_256_GCM_VERIFIED',
          payloadReadbackVerification: 'AES_256_GCM_DECRYPT_AND_JSON_PARSE_OK'
        };
      } catch {
        return {
          payloadClassification: 'ENCRYPTION_UNVERIFIED',
          payloadReadbackVerification: 'OPAQUE_BYTES_ONLY'
        };
      }
    }
    return {
      payloadClassification: 'ENCRYPTION_UNVERIFIED',
      payloadReadbackVerification: 'OPAQUE_BYTES_ONLY'
    };
  }

  return {
    payloadClassification: 'UNKNOWN_BINARY_OR_ENCRYPTED',
    payloadReadbackVerification: 'OPAQUE_BYTES_ONLY'
  };
}

function syncDirectoryBestEffort(directory: string): LedgerBackupResult['directorySync'] {
  try {
    const fd = fs.openSync(directory, 'r');
    try {
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    return 'SYNCED';
  } catch {
    return 'UNAVAILABLE';
  }
}

/**
 * Writes a byte-preserving snapshot and verifies the stored copy by size and SHA-256.
 * This is not an application restore test; restoreVerification intentionally remains NOT_PERFORMED.
 */
export function createLedgerBackup(options: BackupOptions = {}): LedgerBackupResult {
  const defaultLedgerPath = fs.existsSync(path.join(process.cwd(), 'src', 'db', 'database.json'))
    ? path.join(process.cwd(), 'src', 'db', 'database.json')
    : path.join(process.cwd(), 'ledger_db.json');
  const sourcePath = path.resolve(options.ledgerPath || process.env.SOVEREIGN_LEDGER_PATH || defaultLedgerPath);
  const backupDir = path.resolve(options.backupDir || process.env.SOVEREIGN_BACKUP_DIR || path.join(process.cwd(), 'backups'));

  if (!fs.existsSync(sourcePath)) throw new Error('LEDGER_SOURCE_NOT_FOUND');

  const sourceData = readStableSource(sourcePath);
  fs.mkdirSync(backupDir, { recursive: true });

  const timestamp = (options.now || new Date()).toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupDir, `ledger_db_backup_${timestamp}_${crypto.randomUUID()}.bin`);
  const tempPath = `${backupPath}.tmp`;
  let fd: number | null = null;

  try {
    fd = fs.openSync(tempPath, 'wx', 0o600);
    fs.writeFileSync(fd, sourceData);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tempPath, backupPath);
  } catch {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch { /* preserve original write failure */ }
    }
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Preserve the original write failure.
    }
    throw new Error('LEDGER_BACKUP_WRITE_FAILED');
  }

  const storedData = fs.readFileSync(backupPath);
  const sourceHash = sha256(sourceData);
  const storedHash = sha256(storedData);
  if (sourceData.length !== storedData.length || sourceHash !== storedHash) {
    throw new Error('LEDGER_BACKUP_CHECKSUM_MISMATCH');
  }

  const payload = classifyPayload(storedData, options.encryptionKey || process.env.SOVEREIGN_DB_ENCRYPTION_KEY || process.env.SOVEREIGN_ENCRYPTION_KEY);
  let mountInfoText = options.mountInfoText;
  if (mountInfoText === undefined) {
    try {
      mountInfoText = fs.readFileSync('/proc/self/mountinfo', 'utf8');
    } catch {
      mountInfoText = '';
    }
  }

  // Resolve symlinks before assigning persistence status. A path lexically
  // under /data that points elsewhere is not a persistent /data backup.
  let realBackupDir = '';
  try {
    realBackupDir = fs.realpathSync(backupDir);
  } catch {
    realBackupDir = '';
  }

  return {
    backupPath,
    sizeBytes: storedData.length,
    sha256: storedHash,
    ...payload,
    copyVerification: 'BYTE_FOR_BYTE_MATCH',
    durability: classifyBackupDurability(realBackupDir, mountInfoText),
    directorySync: syncDirectoryBestEffort(backupDir),
    restoreVerification: 'NOT_PERFORMED'
  };
}

function runFromCommandLine(): void {
  try {
    const result = createLedgerBackup();
    console.log('[LEDGER BACKUP] Snapshot written and byte-for-byte verified.', {
      backupPath: result.backupPath,
      sizeBytes: result.sizeBytes,
      sha256: result.sha256,
      payloadClassification: result.payloadClassification,
      payloadReadbackVerification: result.payloadReadbackVerification,
      durability: result.durability,
      directorySync: result.directorySync,
      restoreVerification: result.restoreVerification
    });
  } catch (error: any) {
    console.error('[LEDGER BACKUP] Failed:', error?.message || 'LEDGER_BACKUP_FAILED');
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runFromCommandLine();
}
