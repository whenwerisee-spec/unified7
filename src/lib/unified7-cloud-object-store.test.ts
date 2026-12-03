import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EncryptedDiskCloudObjectStore, validateCloudObjectOwnerNamespace } from './unified7-cloud-object-store';

const originalKey = process.env.UNIFIED7_CLOUD_ENCRYPTION_KEY;
const tempRoot = path.join(os.tmpdir(), 'unified7-cloud-object-store-test');

afterEach(async () => {
  if (originalKey === undefined) delete process.env.UNIFIED7_CLOUD_ENCRYPTION_KEY;
  else process.env.UNIFIED7_CLOUD_ENCRYPTION_KEY = originalKey;
  await fs.rm(tempRoot, { recursive: true, force: true });
});

describe('UNIFIED7 encrypted cloud object store', () => {
  it('refuses non-dedicated storage roots before opening', async () => {
    await expect(EncryptedDiskCloudObjectStore.open(tempRoot)).rejects.toThrow('CLOUD_STORE_ROOT_NOT_ALLOWED');
  });

  it('requires an externally managed 32-byte encryption key', async () => {
    delete process.env.UNIFIED7_CLOUD_ENCRYPTION_KEY;
    await expect(EncryptedDiskCloudObjectStore.open()).rejects.toThrow('CLOUD_ENCRYPTION_KEY_MISSING_OR_INVALID');
  });

  it('validates owner and namespace path segments before storage access', () => {
    expect(() => validateCloudObjectOwnerNamespace('../ledger', 'reports')).toThrow('CLOUD_OWNER_ID_INVALID');
    expect(() => validateCloudObjectOwnerNamespace('principal-1', '../ledger')).toThrow('CLOUD_NAMESPACE_INVALID');
    expect(validateCloudObjectOwnerNamespace('principal-1', 'reports')).toEqual({ ownerId: 'principal-1', namespace: 'reports' });
  });

});
