import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { db } from '../src/db/ledger.js';
import { AUTOSORT_CATEGORIES, detectAutoSortMetadata } from '../server/autosort-classifier.js';
import { secretsManager } from '../src/lib/secrets-manager.js';
import { validateAutoSortUpload, AUTOSORT_MAX_FILE_BYTES, AUTOSORT_MAX_BATCH_BYTES, AUTOSORT_MAX_BATCH_FILES } from '../server/autosort-upload-security.js';

export const autosortRouter = express.Router();

const MAX_FILE_BYTES = AUTOSORT_MAX_FILE_BYTES;
const MAX_BATCH_BYTES = AUTOSORT_MAX_BATCH_BYTES;
const MAX_BATCH_FILES = AUTOSORT_MAX_BATCH_FILES;
const INDEX_FILE = 'autosort-index.u7enc';
const MUTATION_LOCK_FILE = 'autosort-index.mutation.lock';

interface AutoSortFileRecord {
  id: string;
  userId: string;
  originalName: string;
  relativePath: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  category: string;
  confidence: number;
  reasons: string[];
  metadata: Record<string, unknown>;
  currencies: string[];
  walletAddresses: Array<{ chain: 'ethereum' | 'bitcoin' | 'solana'; address: string }>;
  preview: string;
  previewRedacted: boolean;
  quarantined: boolean;
  releasedAt?: string;
  createdAt: string;
}

interface AutoSortAuditRecord {
  id: string;
  userId: string;
  action: string;
  timestamp: string;
  ipAddress: string;
  details: Record<string, unknown>;
}

interface AutoSortIndex {
  version: 1;
  files: AutoSortFileRecord[];
  audit: AutoSortAuditRecord[];
}

function requireOwner(req: any, res: any, next: any) {
  if (!req.user?.id) return res.status(401).json({ success: false, error: 'AUTHENTICATION_REQUIRED' });
  next();
}
autosortRouter.use(requireOwner);

async function encryptionKey(): Promise<Buffer | null> {
  const candidates = [
    ['SOVEREIGN_DB_ENCRYPTION_KEY', process.env.SOVEREIGN_DB_ENCRYPTION_KEY],
    ['SOVEREIGN_ENCRYPTION_KEY', process.env.SOVEREIGN_ENCRYPTION_KEY]
  ] as const;
  for (const [name, configured] of candidates) {
    const secret = String(configured || await secretsManager.getSecret(name) || '').trim();
    if (secret.length >= 32) return crypto.scryptSync(secret, 'UNIFIED7-AUTOSORT-FILE-V1', 32);
  }
  return null;
}

function storageRoot(): string {
  const configured = String(process.env.SOVEREIGN_AUTOSORT_DIR || '').trim();
  if (configured) return path.resolve(configured);
  const configuredDb = String(process.env.SOVEREIGN_DB_FILE_PATH || '').trim();
  if (configuredDb) {
    const dbPath = path.resolve(process.cwd(), configuredDb);
    if (dbPath.startsWith('/data' + path.sep)) return path.join(path.dirname(dbPath), 'autosort-files');
  }
  return path.join(process.cwd(), 'data', 'autosort-files');
}

function ownerDirectory(userId: string): string {
  const ownerKey = crypto.createHash('sha256').update(userId).digest('hex').slice(0, 24);
  return path.join(storageRoot(), ownerKey);
}

function indexPath(): string {
  return path.join(storageRoot(), INDEX_FILE);
}

/**
 * Cross-process serialization for every index mutation. The lock is created
 * with O_EXCL so competing processes sharing the same storage root cannot
 * both enter a read-modify-write section. A lock is never stolen based only
 * on age: after a crash it intentionally fails closed until an operator has
 * verified that the owning process is gone and removes the stale lock.
 */
function acquireMutationLock(): () => void {
  const root = storageRoot();
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const lockPath = path.join(root, MUTATION_LOCK_FILE);
  const token = crypto.randomUUID();
  let fd: number;
  try {
    fd = fs.openSync(lockPath, 'wx', 0o600);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error('AUTOSORT_INDEX_BUSY');
    }
    throw error;
  }
  try {
    fs.writeFileSync(fd, JSON.stringify({ token, pid: process.pid, host: os.hostname(), acquiredAt: new Date().toISOString() }));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    try {
      const current = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      if (current?.token === token) fs.unlinkSync(lockPath);
    } catch { /* retain uncertain lock state; never remove another owner's lock */ }
  };
}

// Serialize all mutating endpoints, including watch-only address registration.
autosortRouter.use((req: any, res: any, next: any) => {
  if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(String(req.method).toUpperCase())) return next();
  let release: (() => void) | undefined;
  try {
    release = acquireMutationLock();
  } catch (error) {
    if (error instanceof Error && error.message === 'AUTOSORT_INDEX_BUSY') {
      res.setHeader('Retry-After', '2');
      return res.status(423).json({ success: false, error: 'AUTOSORT_INDEX_BUSY', retryable: true });
    }
    return res.status(503).json({ success: false, error: 'AUTOSORT_LOCK_UNAVAILABLE' });
  }
  let done = false;
  const unlock = () => {
    if (done) return;
    done = true;
    release?.();
  };
  res.once('finish', unlock);
  res.once('close', unlock);
  next();
});

function sanitizeName(value: unknown): string {
  const raw = path.win32.basename(String(value || 'untitled').replace(/\\/g, '/'));
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/[^a-zA-Z0-9._ -]/g, '_').trim();
  return (clean || 'untitled').slice(0, 180);
}

function sanitizeRelativePath(value: unknown, fallback: string): string {
  const parts = String(value || fallback).replace(/\\/g, '/').split('/')
    .filter((part) => part && part !== '.' && part !== '..')
    .map((part) => part.replace(/[\u0000-\u001f\u007f]/g, '').replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120));
  return parts.join('/').slice(0, 500) || fallback;
}

function encryptBytes(plain: Buffer, key: Buffer): Buffer {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([Buffer.from('U7AS1'), iv, cipher.getAuthTag(), encrypted]);
}

function decryptBytes(envelope: Buffer, key: Buffer): Buffer {
  if (envelope.length < 33 || envelope.subarray(0, 5).toString('ascii') !== 'U7AS1') {
    throw new Error('AUTOSORT_FILE_ENVELOPE_INVALID');
  }
  const iv = envelope.subarray(5, 17);
  const tag = envelope.subarray(17, 33);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(envelope.subarray(33)), decipher.final()]);
}

function emptyIndex(): AutoSortIndex {
  return { version: 1, files: [], audit: [] };
}

function loadIndex(key: Buffer): AutoSortIndex {
  const target = indexPath();
  if (!fs.existsSync(target)) return emptyIndex();
  const plain = decryptBytes(fs.readFileSync(target), key);
  const parsed = JSON.parse(plain.toString('utf8'));
  if (parsed?.version !== 1 || !Array.isArray(parsed.files) || !Array.isArray(parsed.audit)) {
    throw new Error('AUTOSORT_INDEX_FORMAT_INVALID');
  }
  return parsed as AutoSortIndex;
}

function saveIndex(index: AutoSortIndex, key: Buffer): void {
  const root = storageRoot();
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const target = indexPath();
  const temp = target + '.' + crypto.randomUUID() + '.tmp';
  fs.writeFileSync(temp, encryptBytes(Buffer.from(JSON.stringify(index)), key), { flag: 'wx', mode: 0o600 });
  fs.renameSync(temp, target);
}

function appendAudit(index: AutoSortIndex, userId: string, action: string, details: Record<string, unknown>, req: any) {
  index.audit.push({
    id: 'autosort-audit-' + crypto.randomUUID(),
    userId,
    action,
    timestamp: new Date().toISOString(),
    ipAddress: String(req.ip || '').slice(0, 80),
    details
  });
  if (index.audit.length > 5000) index.audit.splice(0, index.audit.length - 5000);
}

function publicRecord(record: AutoSortFileRecord) {
  const { storedName, userId, ...safe } = record;
  return { ...safe, preview: record.quarantined ? '[QUARANTINED — PREVIEW DISABLED]' : record.preview };
}

function findOwnedFile(index: AutoSortIndex, userId: string, fileId: string) {
  return index.files.find((file) => file.userId === userId && file.id === fileId);
}

function dataMountAvailable(): boolean {
  try {
    return fs.readFileSync('/proc/mounts', 'utf8').split('\n').some((line) => {
      const mountPath = line.split(' ')[1]?.replace(/\\040/g, ' ');
      return mountPath === '/data';
    });
  } catch { return false; }
}

function persistentStorageVerified(root = storageRoot()): boolean {
  const resolvedRoot = path.resolve(root);
  if (!(resolvedRoot === '/data' || resolvedRoot.startsWith('/data' + path.sep)) || !dataMountAvailable()) return false;
  try {
    let candidate = resolvedRoot;
    while (!fs.existsSync(candidate)) candidate = path.dirname(candidate);
    const realRoot = fs.realpathSync(candidate);
    return realRoot === '/data' || realRoot.startsWith('/data' + path.sep);
  } catch { return false; }
}

autosortRouter.get('/status', async (_req: any, res: any) => {
  const root = storageRoot();
  const underData = root === '/data' || root.startsWith('/data' + path.sep);
  const persistentMountAvailable = persistentStorageVerified(root);
  res.setHeader('Cache-Control', 'private, no-store');
  res.json({
    success: true,
    encryptionConfigured: Boolean(await encryptionKey()),
    storageMode: underData && persistentMountAvailable ? 'configured_data_mount' : 'local_or_unverified_storage',
    persistentMountAvailable,
    indexPresent: fs.existsSync(indexPath()),
    mutationLockPresent: fs.existsSync(path.join(root, MUTATION_LOCK_FILE)),
    maxFileBytes: MAX_FILE_BYTES,
    maxBatchBytes: MAX_BATCH_BYTES,
    maxBatchFiles: MAX_BATCH_FILES,
    googleDriveImport: 'NOT_YET_CONNECTED'
  });
});

autosortRouter.get('/files', async (req: any, res: any) => {
  const key = await encryptionKey();
  if (!key) return res.status(503).json({ success: false, error: 'AUTOSORT_ENCRYPTION_KEY_UNAVAILABLE' });
  try {
    const index = loadIndex(key);
    const userId = String(req.user.id);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ success: true, categories: AUTOSORT_CATEGORIES, files: index.files.filter((file) => file.userId === userId).map(publicRecord) });
  } catch {
    res.status(503).json({ success: false, error: 'AUTOSORT_INDEX_UNAVAILABLE' });
  }
});

autosortRouter.post('/upload', async (req: any, res: any) => {
  const key = await encryptionKey();
  if (!key) return res.status(503).json({ success: false, error: 'AUTOSORT_ENCRYPTION_KEY_UNAVAILABLE', message: 'A strong server-side encryption key is required before storing files.' });
  if (!dataMountAvailable()) return res.status(503).json({ success: false, error: 'AUTOSORT_DURABLE_STORAGE_UNVERIFIED', message: 'Uploads are disabled until a verified persistent /data mount is configured.' });
  try { fs.mkdirSync(storageRoot(), { recursive: true, mode: 0o700 }); } catch { return res.status(503).json({ success: false, error: 'AUTOSORT_STORAGE_UNAVAILABLE' }); }
  if (!persistentStorageVerified()) return res.status(503).json({ success: false, error: 'AUTOSORT_DURABLE_STORAGE_UNVERIFIED', message: 'AutoSort storage path could not be verified under /data.' });
  const files = req.body?.files;
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_BATCH_FILES) {
    return res.status(400).json({ success: false, error: 'INVALID_FILE_BATCH', message: `Upload between 1 and ${MAX_BATCH_FILES} files per batch.` });
  }

  const userId = String(req.user.id);
  const createdPaths: string[] = [];
  let totalBytes = 0;
  try {
    const index = loadIndex(key);
    const knownHashes = new Set(index.files.filter((file) => file.userId === userId).map((file) => file.sha256));
    const dir = ownerDirectory(userId);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const realRoot = fs.realpathSync(storageRoot());
    const realOwnerDir = fs.realpathSync(dir);
    if (!(realOwnerDir === realRoot || realOwnerDir.startsWith(realRoot + path.sep))) throw new Error('AUTOSORT_OWNER_STORAGE_PATH_ESCAPE');
    const batchId = 'autosort-' + crypto.randomUUID();
    const records: AutoSortFileRecord[] = [];

    for (const item of files) {
      const originalName = sanitizeName(item?.originalName);
      const relativePath = sanitizeRelativePath(item?.relativePath, originalName);
      const validated = validateAutoSortUpload({
        contentBase64: item?.contentBase64,
        sizeBytes: item?.sizeBytes,
        mimeType: item?.mimeType,
        originalName
      });
      const buffer = validated.buffer;
      totalBytes += buffer.length;
      if (totalBytes > MAX_BATCH_BYTES) throw new Error('BATCH_SIZE_LIMIT_EXCEEDED');
      const sha256 = validated.sha256;
      if (knownHashes.has(sha256)) continue;
      knownHashes.add(sha256);

      const id = 'asf-' + crypto.randomUUID();
      const storedName = id + '.u7enc';
      const destination = path.resolve(dir, storedName);
      if (!destination.startsWith(dir + path.sep)) throw new Error('INVALID_STORAGE_PATH');
      fs.writeFileSync(destination, encryptBytes(buffer, key), { flag: 'wx', mode: 0o600 });
      createdPaths.push(destination);

      const mimeType = validated.detectedMime;
      const detected = detectAutoSortMetadata({ originalName, relativePath, mimeType, buffer });
      records.push({
        id, userId, originalName, relativePath, storedName, mimeType,
        sizeBytes: buffer.length, sha256, category: detected.category,
        confidence: detected.confidence, reasons: detected.reasons,
        metadata: detected.metadata, currencies: detected.currencies,
        walletAddresses: detected.walletAddresses, preview: detected.preview,
        previewRedacted: detected.previewRedacted, quarantined: true, createdAt: new Date().toISOString()
      });
    }

    index.files.push(...records);
    appendAudit(index, userId, 'AUTOSORT_FILES_INGESTED', { batchId, received: files.length, stored: records.length }, req);
    saveIndex(index, key);
    res.status(201).json({
      success: true, batchId, received: files.length, stored: records.length,
      duplicatesSkipped: files.length - records.length,
      files: records.map(publicRecord)
    });
  } catch (error) {
    for (const filePath of createdPaths) {
      try { fs.unlinkSync(filePath); } catch { /* best-effort cleanup */ }
    }
    const message = error instanceof Error ? error.message : 'AUTOSORT_UPLOAD_FAILED';
    res.status(400).json({ success: false, error: message });
  }
});

autosortRouter.patch('/files/:id/category', async (req: any, res: any) => {
  const key = await encryptionKey();
  if (!key) return res.status(503).json({ success: false, error: 'AUTOSORT_ENCRYPTION_KEY_UNAVAILABLE' });
  const category = String(req.body?.category || '');
  if (!AUTOSORT_CATEGORIES.includes(category as any)) return res.status(400).json({ success: false, error: 'INVALID_AUTOSORT_CATEGORY' });
  try {
    const index = loadIndex(key);
    const userId = String(req.user.id);
    const file = findOwnedFile(index, userId, String(req.params.id));
    if (!file) return res.status(404).json({ success: false, error: 'AUTOSORT_FILE_NOT_FOUND' });
    file.category = category;
    file.confidence = 100;
    file.reasons = ['Manually assigned by authenticated owner'];
    appendAudit(index, userId, 'AUTOSORT_FILE_RECATEGORIZED', { fileId: file.id, category }, req);
    saveIndex(index, key);
    res.json({ success: true });
  } catch {
    res.status(503).json({ success: false, error: 'AUTOSORT_INDEX_UNAVAILABLE' });
  }
});

autosortRouter.post('/files/:id/import-addresses', async (req: any, res: any) => {
  const key = await encryptionKey();
  if (!key) return res.status(503).json({ success: false, error: 'AUTOSORT_ENCRYPTION_KEY_UNAVAILABLE' });
  try {
    const index = loadIndex(key);
    const userId = String(req.user.id);
    const file = findOwnedFile(index, userId, String(req.params.id));
    if (!file) return res.status(404).json({ success: false, error: 'AUTOSORT_FILE_NOT_FOUND' });
    const valid = (file.walletAddresses || []).filter((item) =>
      (item.chain === 'ethereum' && /^0x[a-fA-F0-9]{40}$/.test(item.address)) ||
      (item.chain === 'bitcoin' && /^bc1[a-zA-HJ-NP-Z0-9]{25,59}$/.test(item.address)) ||
      (item.chain === 'solana' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(item.address))
    );
    if (req.body?.ownerApproval !== true) return res.status(403).json({ success: false, error: 'EXPLICIT_OWNER_APPROVAL_REQUIRED' });
    if (!valid.length) return res.json({ success: true, imported: 0, message: 'No supported public addresses were detected.' });
    const imported = db.registerWatchAddresses(userId, valid);
    appendAudit(index, userId, 'AUTOSORT_PUBLIC_ADDRESSES_IMPORTED_AS_WATCH_ONLY', { fileId: file.id, imported }, req);
    saveIndex(index, key);
    res.json({ success: true, imported, ownership: 'UNVERIFIED_PUBLIC_WATCH_ADDRESSES', balancesChanged: false });
  } catch {
    res.status(503).json({ success: false, error: 'AUTOSORT_ADDRESS_IMPORT_FAILED' });
  }
});

autosortRouter.post('/files/:id/release', async (req: any, res: any) => {
  if (req.body?.ownerApproval !== true) return res.status(403).json({ success: false, error: 'EXPLICIT_OWNER_APPROVAL_REQUIRED' });
  const key = await encryptionKey();
  if (!key) return res.status(503).json({ success: false, error: 'AUTOSORT_ENCRYPTION_KEY_UNAVAILABLE' });
  try {
    const index = loadIndex(key);
    const userId = String(req.user.id);
    const file = findOwnedFile(index, userId, String(req.params.id));
    if (!file) return res.status(404).json({ success: false, error: 'AUTOSORT_FILE_NOT_FOUND' });
    if (file.quarantined) {
      file.quarantined = false;
      file.releasedAt = new Date().toISOString();
      appendAudit(index, userId, 'AUTOSORT_FILE_RELEASED_FROM_QUARANTINE', { fileId: file.id, sha256: file.sha256 }, req);
      saveIndex(index, key);
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ success: true, quarantined: false });
  } catch { res.status(503).json({ success: false, error: 'AUTOSORT_RELEASE_FAILED' }); }
});

autosortRouter.get('/files/:id/download', async (req: any, res: any) => {
  const key = await encryptionKey();
  if (!key) return res.status(503).json({ success: false, error: 'AUTOSORT_ENCRYPTION_KEY_UNAVAILABLE' });
  try {
    const index = loadIndex(key);
    const userId = String(req.user.id);
    const file = findOwnedFile(index, userId, String(req.params.id));
    if (!file) return res.status(404).json({ success: false, error: 'AUTOSORT_FILE_NOT_FOUND' });
    if (file.quarantined) return res.status(423).json({ success: false, error: 'AUTOSORT_FILE_QUARANTINED', releaseRequired: true });
    const dir = ownerDirectory(userId);
    const resolved = path.resolve(dir, file.storedName);
    if (!resolved.startsWith(dir + path.sep)) return res.status(400).json({ success: false, error: 'INVALID_STORAGE_PATH' });
    const plain = decryptBytes(fs.readFileSync(resolved), key);
    if (crypto.createHash('sha256').update(plain).digest('hex') !== file.sha256) {
      return res.status(409).json({ success: false, error: 'AUTOSORT_FILE_INTEGRITY_MISMATCH' });
    }
    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.originalName)}`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(plain);
  } catch {
    res.status(404).json({ success: false, error: 'AUTOSORT_FILE_UNAVAILABLE_OR_DECRYPTION_FAILED' });
  }
});

autosortRouter.delete('/files/:id', async (req: any, res: any) => {
  if (req.body?.ownerApproval !== true) return res.status(403).json({ success: false, error: 'EXPLICIT_OWNER_APPROVAL_REQUIRED' });
  const key = await encryptionKey();
  if (!key) return res.status(503).json({ success: false, error: 'AUTOSORT_ENCRYPTION_KEY_UNAVAILABLE' });
  try {
    const index = loadIndex(key);
    const userId = String(req.user.id);
    const file = findOwnedFile(index, userId, String(req.params.id));
    if (!file) return res.status(404).json({ success: false, error: 'AUTOSORT_FILE_NOT_FOUND' });
    const removed = { ...file };
    index.files = index.files.filter((item) => !(item.userId === userId && item.id === file.id));
    appendAudit(index, userId, 'AUTOSORT_FILE_DELETED', { fileId: removed.id, sha256: removed.sha256 }, req);
    saveIndex(index, key);
    const dir = ownerDirectory(userId);
    const filePath = path.resolve(dir, removed.storedName);
    if (filePath.startsWith(dir + path.sep)) {
      try { fs.unlinkSync(filePath); } catch { /* encrypted orphan can be cleaned separately */ }
    }
    res.json({ success: true });
  } catch {
    res.status(503).json({ success: false, error: 'AUTOSORT_DELETE_FAILED' });
  }
});

autosortRouter.get('/manifest', async (req: any, res: any) => {
  const key = await encryptionKey();
  if (!key) return res.status(503).json({ success: false, error: 'AUTOSORT_ENCRYPTION_KEY_UNAVAILABLE' });
  try {
    const index = loadIndex(key);
    const files = index.files.filter((file) => file.userId === String(req.user.id)).map(publicRecord);
    const categories: Record<string, unknown[]> = Object.fromEntries(AUTOSORT_CATEGORIES.map((category) => [category, []]));
    for (const file of files) (categories[file.category] ||= []).push(file);
    res.setHeader('Content-Disposition', 'attachment; filename="unified7-autosort-manifest.json"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ generatedAt: new Date().toISOString(), system: 'UNIFIED7 AutoSort', totalFiles: files.length, categories });
  } catch {
    res.status(503).json({ success: false, error: 'AUTOSORT_INDEX_UNAVAILABLE' });
  }
});
