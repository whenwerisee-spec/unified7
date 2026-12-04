import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';

const repoRoot = process.cwd();
const ledgerModulePath = path.resolve(repoRoot, 'src', 'db', 'ledger.ts');

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function importLedger(tag: string) {
  const url = `${pathToFileURL(ledgerModulePath).href}?${tag}-${Date.now()}-${Math.random()}`;
  return import(url);
}

async function main() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'unified7-ledger-storage-'));
  const previousCwd = process.cwd();
  const previousNodeEnv = process.env.NODE_ENV;
  const previousDbPath = process.env.SOVEREIGN_DB_FILE_PATH;
  const previousBootstrap = process.env.ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP;

  try {
    process.chdir(tempRoot);
    process.env.NODE_ENV = 'production';
    delete process.env.SOVEREIGN_DB_FILE_PATH;
    delete process.env.ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP;

    let blocked = false;
    try {
      await importLedger('production-missing-ledger');
    } catch (error: any) {
      blocked = String(error?.message || error).includes('PRODUCTION_LEDGER_PATH_NOT_PERSISTENT');
    }

    const ledgerPath = path.join(tempRoot, 'src', 'db', 'database.json');
    assert(blocked, 'Production startup must reject a project-local ledger path.');
    assert(!fs.existsSync(ledgerPath), 'Production storage protection must not create an empty database file.');

    process.env.NODE_ENV = 'test';
    process.env.ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP = 'true';
    await importLedger('isolated-test-bootstrap');
    assert(fs.existsSync(ledgerPath), 'Explicit first-time bootstrap should initialize the isolated test ledger.');

    console.log('Ledger storage safety tests passed.');
  } finally {
    process.chdir(previousCwd);
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousNodeEnv;
    if (previousDbPath === undefined) delete process.env.SOVEREIGN_DB_FILE_PATH; else process.env.SOVEREIGN_DB_FILE_PATH = previousDbPath;
    if (previousBootstrap === undefined) delete process.env.ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP; else process.env.ALLOW_EMPTY_PRODUCTION_LEDGER_BOOTSTRAP = previousBootstrap;
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
