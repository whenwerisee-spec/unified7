import assert from 'node:assert/strict';
import { validateAutoSortUpload, AUTOSORT_MAX_FILE_BYTES } from '../server/autosort-upload-security.ts';

function input(bytes, mime = 'text/plain', originalName = 'synthetic.txt') {
  return { contentBase64: Buffer.from(bytes).toString('base64'), sizeBytes: Buffer.byteLength(bytes), mimeType: mime, originalName };
}

const text = validateAutoSortUpload(input('synthetic statement\nCAD,USD'));
assert.equal(text.detectedMime, 'text/plain');
assert.equal(text.quarantined, true);
assert.equal(text.buffer.toString(), 'synthetic statement\nCAD,USD');

const pdf = validateAutoSortUpload(input('%PDF-1.7\nsynthetic-only', 'application/pdf'));
assert.equal(pdf.detectedMime, 'application/pdf');

assert.throws(() => validateAutoSortUpload(input('MZ\x00synthetic executable', 'application/octet-stream')), /EXECUTABLE_CONTENT_BLOCKED/);
assert.throws(() => validateAutoSortUpload(input('<svg><script>alert(1)</script></svg>', 'text/plain')), /ACTIVE_CONTENT_BLOCKED/);
assert.throws(() => validateAutoSortUpload(input('synthetic script', 'text/plain', 'run.js')), /ACTIVE_OR_EXECUTABLE_FILE_TYPE_BLOCKED/);
assert.throws(() => validateAutoSortUpload(input('%PDF synthetic', 'image/png')), /MIME_SIGNATURE_MISMATCH/);
assert.throws(() => validateAutoSortUpload({ ...input('ok'), contentBase64: 'abc!' }), /INVALID_BASE64_FILE_CONTENT/);
assert.throws(() => validateAutoSortUpload({ contentBase64: Buffer.alloc(AUTOSORT_MAX_FILE_BYTES + 1).toString('base64'), sizeBytes: AUTOSORT_MAX_FILE_BYTES + 1, mimeType: 'application/octet-stream' }), /INVALID_BASE64_FILE_CONTENT|FILE_SIZE_OR_ENCODING_INVALID/);
assert.throws(() => validateAutoSortUpload({ ...input('ok'), sizeBytes: 99 }), /FILE_SIZE_MISMATCH/);

console.log('AutoSort upload security tests passed (synthetic only): MIME allowlist/signature checks, active/executable rejection, canonical base64, size and quarantine.');
