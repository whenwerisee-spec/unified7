import assert from 'node:assert/strict';
import { inspectPersistentLedgerStorage, isPathOnPersistentDataMount } from '../src/lib/persistent-storage-health.js';

const mounted = '36 25 0:32 / /data rw,relatime - ext4 /dev/sdb rw\n';
const missingMount = inspectPersistentLedgerStorage({
  mountInfo: '',
  dataWritable: false,
  jsonLedgerPath: '/data/database.json',
  transactionalLedgerPath: '/data/ledger.sqlite',
  jsonLedgerExists: true,
  transactionalLedgerExists: true
});
assert.equal(missingMount.status, 'VOLUME_MISSING_OR_NON_PERSISTENT');

const jsonOnAppFilesystem = inspectPersistentLedgerStorage({
  mountInfo: mounted,
  dataWritable: true,
  jsonLedgerPath: '/opt/render/project/src/src/db/database.json',
  transactionalLedgerPath: '/data/ledger.sqlite',
  jsonLedgerExists: true,
  transactionalLedgerExists: true
});
assert.equal(jsonOnAppFilesystem.status, 'VOLUME_MISSING_OR_NON_PERSISTENT');
assert.equal(jsonOnAppFilesystem.jsonLedgerOnPersistentDisk, false);

const ready = inspectPersistentLedgerStorage({
  mountInfo: mounted,
  dataWritable: true,
  jsonLedgerPath: '/data/database.json',
  transactionalLedgerPath: '/data/ledger.sqlite',
  jsonLedgerExists: true,
  transactionalLedgerExists: true
});
assert.equal(ready.status, 'MOUNTED_READ_WRITE');
assert.equal(isPathOnPersistentDataMount(mounted, '/data/backups'), true,
  'A backup directory under the verified /data mount is durable.');
assert.equal(isPathOnPersistentDataMount('', '/data/backups'), false,
  'A /data-looking path without an actual mount is not durable.');
assert.equal(isPathOnPersistentDataMount(mounted, '/data/../tmp/backups'), false,
  'Path traversal outside /data must not be classified as persistent.');

const traversal = inspectPersistentLedgerStorage({
  mountInfo: mounted,
  dataWritable: true,
  jsonLedgerPath: '/data/../opt/app/database.json',
  transactionalLedgerPath: '/data/ledger.sqlite',
  jsonLedgerExists: true,
  transactionalLedgerExists: true
});
assert.equal(traversal.jsonLedgerOnPersistentDisk, false);

console.log('PASS: storage health requires a real /data mount and both ledger files on that mount.');
