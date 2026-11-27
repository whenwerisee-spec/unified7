import path from 'node:path';

export interface PersistentStorageHealthInput {
  mountInfo: string;
  dataWritable: boolean;
  jsonLedgerPath: string;
  transactionalLedgerPath: string;
  jsonLedgerExists: boolean;
  transactionalLedgerExists: boolean;
}

function isInsideDataMount(candidatePath: string): boolean {
  const resolved = path.resolve(candidatePath);
  return resolved === '/data' || resolved.startsWith('/data/');
}

export function isPathOnPersistentDataMount(mountInfo: string, candidatePath: string): boolean {
  const dataMountPresent = mountInfo.split('\n').some((line) => {
    const fields = line.split(' ');
    return fields[4] === '/data';
  });
  return dataMountPresent && isInsideDataMount(candidatePath);
}

export function inspectPersistentLedgerStorage(input: PersistentStorageHealthInput) {
  const dataMountPresent = input.mountInfo.split('\n').some((line) => {
    const fields = line.split(' ');
    return fields[4] === '/data';
  });
  const jsonLedgerOnPersistentDisk = isInsideDataMount(input.jsonLedgerPath);
  const transactionalLedgerOnPersistentDisk = isInsideDataMount(input.transactionalLedgerPath);
  const ready =
    dataMountPresent &&
    input.dataWritable &&
    jsonLedgerOnPersistentDisk &&
    transactionalLedgerOnPersistentDisk &&
    input.jsonLedgerExists &&
    input.transactionalLedgerExists;

  return {
    status: ready ? 'MOUNTED_READ_WRITE' : 'VOLUME_MISSING_OR_NON_PERSISTENT',
    dataMountPresent,
    dataWritable: input.dataWritable,
    jsonLedgerPath: path.resolve(input.jsonLedgerPath),
    jsonLedgerExists: input.jsonLedgerExists,
    jsonLedgerOnPersistentDisk,
    transactionalLedgerPath: path.resolve(input.transactionalLedgerPath),
    transactionalLedgerExists: input.transactionalLedgerExists,
    transactionalLedgerOnPersistentDisk
  } as const;
}
