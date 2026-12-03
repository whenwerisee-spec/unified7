import crypto from 'node:crypto';

export const AUTOSORT_QUARANTINE_DEFAULT = true;
export const AUTOSORT_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const AUTOSORT_MAX_BATCH_BYTES = 12 * 1024 * 1024;
export const AUTOSORT_MAX_BATCH_FILES = 10;

const MIME_ALLOWLIST = new Set([
  'application/pdf', 'application/zip', 'application/gzip', 'application/json',
  'application/octet-stream', 'text/plain', 'text/csv', 'text/tab-separated-values',
  'image/png', 'image/jpeg', 'image/gif', 'image/webp'
]);

function sniff(buffer: Buffer): string | null {
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF') return 'application/pdf';
  if (buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.subarray(0, 6).toString('ascii').match(/^GIF8[79]a$/)) return 'image/gif';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && [3,5,7].includes(buffer[2]) && [4,6,8].includes(buffer[3])) return 'application/zip';
  if (buffer[0] === 0x1f && buffer[1] === 0x8b) return 'application/gzip';
  if (buffer.subarray(0, 16).toString('ascii').startsWith('SQLite format 3')) return 'application/octet-stream';
  if (buffer.subarray(0, 2).toString('ascii') === 'MZ' || buffer.subarray(0, 4).equals(Buffer.from([0x7f,0x45,0x4c,0x46]))) return 'BLOCKED_EXECUTABLE';
  const head = buffer.subarray(0, 2048).toString('utf8').trimStart().toLowerCase();
  if (/^(?:<!doctype\s+html|<html\b|<svg\b|<script\b)/i.test(head)) return 'BLOCKED_ACTIVE_CONTENT';
  if (buffer.includes(0)) return null;
  const controls = buffer.filter((b) => b < 0x09 || (b > 0x0d && b < 0x20)).length;
  if (controls / Math.max(buffer.length, 1) > 0.02) return null;
  return 'text/plain';
}

export function validateAutoSortUpload(input: { contentBase64: unknown; sizeBytes: unknown; mimeType: unknown; originalName?: unknown }) {
  const extension = String(input.originalName || '').split('.').pop()?.toLowerCase() || '';
  if (['html','htm','svg','js','mjs','cjs','ts','tsx','jsx','sh','bash','bat','cmd','ps1','exe','dll','so','dylib','apk','jar','class'].includes(extension)) throw new Error('ACTIVE_OR_EXECUTABLE_FILE_TYPE_BLOCKED');
  const encoded = String(input.contentBase64 ?? '').replace(/\s/g, '');
  if (!encoded || encoded.length > Math.ceil(AUTOSORT_MAX_FILE_BYTES / 3) * 4 ||
      encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) {
    throw new Error('INVALID_BASE64_FILE_CONTENT');
  }
  const buffer = Buffer.from(encoded, 'base64');
  if (!buffer.length || buffer.length > AUTOSORT_MAX_FILE_BYTES || buffer.toString('base64') !== encoded) {
    throw new Error('FILE_SIZE_OR_ENCODING_INVALID');
  }
  if (Number(input.sizeBytes) !== buffer.length) throw new Error('FILE_SIZE_MISMATCH');
  const suppliedMime = String(input.mimeType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
  if (!MIME_ALLOWLIST.has(suppliedMime)) throw new Error('MIME_TYPE_NOT_ALLOWED');
  const detectedMime = sniff(buffer);
  if (detectedMime === 'BLOCKED_EXECUTABLE') throw new Error('EXECUTABLE_CONTENT_BLOCKED');
  if (detectedMime === 'BLOCKED_ACTIVE_CONTENT') throw new Error('ACTIVE_CONTENT_BLOCKED');
  if (detectedMime && detectedMime !== 'text/plain' && suppliedMime !== detectedMime && suppliedMime !== 'application/octet-stream') {
    throw new Error('MIME_SIGNATURE_MISMATCH');
  }
  if (detectedMime === 'text/plain' && !['text/plain','text/csv','text/tab-separated-values','application/json','application/octet-stream'].includes(suppliedMime)) {
    throw new Error('MIME_SIGNATURE_MISMATCH');
  }
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return { buffer, suppliedMime, detectedMime: detectedMime || 'application/octet-stream', sha256, quarantined: true as const };
}
