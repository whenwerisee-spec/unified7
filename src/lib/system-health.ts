import { Request, Response } from 'express';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { inspectPersistentLedgerStorage } from './persistent-storage-health.js';
import { performance } from 'perf_hooks';
import { getWiseHttpsAgent } from './wise-live-integration';

export async function getSystemHealthReport(req: Request, res: Response) {
  const healthReport = {
    timestamp: new Date().toISOString(),
    status: 'HEALTHY',
    modules: {
      wiseTlsProbe: { status: 'UNKNOWN', latencyMs: 0, responseStatus: 0, authenticationVerified: false },
      persistentStorage: {
        status: 'UNKNOWN', freeSpace: 'UNKNOWN', dataMountPresent: false, dataWritable: false,
        jsonLedgerPath: '', jsonLedgerExists: false, jsonLedgerOnPersistentDisk: false,
        transactionalLedgerPath: '', transactionalLedgerExists: false, transactionalLedgerOnPersistentDisk: false
      },
      cryptoCertificates: { status: 'UNKNOWN' }
    }
  };

  try {
    // 1. Measure unauthenticated TLS reachability to the Wise API host; this is not an auth/mTLS verification.
    const startTime = performance.now();
    const httpsAgent = getWiseHttpsAgent();
    const response = await axios.get('https://api.wise.com', {
      timeout: 3000,
      httpsAgent,
      validateStatus: () => true
    });
    healthReport.modules.wiseTlsProbe.latencyMs = Math.round(performance.now() - startTime);
    healthReport.modules.wiseTlsProbe.responseStatus = response.status;
    healthReport.modules.wiseTlsProbe.status = 'TLS_REACHABLE_UNAUTHENTICATED';
  } catch (error) {
    healthReport.status = 'DEGRADED';
    healthReport.modules.wiseTlsProbe.status = 'TLS_ENDPOINT_UNREACHABLE';
  }

  // 2. Verify both active ledger paths are backed by an actual /data mount.
  let mountInfo = '';
  let dataWritable = false;
  try {
    mountInfo = fs.readFileSync('/proc/self/mountinfo', 'utf8');
    if (fs.existsSync('/data') && fs.statSync('/data').isDirectory()) {
      fs.accessSync('/data', fs.constants.W_OK);
      dataWritable = true;
    }
  } catch {
    dataWritable = false;
  }
  const jsonLedgerPath = process.env.SOVEREIGN_DB_FILE_PATH
    ? path.resolve(process.cwd(), process.env.SOVEREIGN_DB_FILE_PATH)
    : path.join(process.cwd(), 'src', 'db', 'database.json');
  const dataMountPresent = mountInfo.split('\n').some((line) => line.split(' ')[4] === '/data');
  const transactionalLedgerPath = process.env.LEDGER_DB_PATH
    ? path.resolve(process.cwd(), process.env.LEDGER_DB_PATH)
    : dataMountPresent ? '/data/ledger.sqlite' : path.join(process.cwd(), 'ledger_atomic.sqlite');
  healthReport.modules.persistentStorage = {
    ...healthReport.modules.persistentStorage,
    ...inspectPersistentLedgerStorage({
      mountInfo,
      dataWritable,
      jsonLedgerPath,
      transactionalLedgerPath,
      jsonLedgerExists: fs.existsSync(jsonLedgerPath),
      transactionalLedgerExists: fs.existsSync(transactionalLedgerPath)
    })
  };
  if (healthReport.modules.persistentStorage.status !== 'MOUNTED_READ_WRITE') {
    healthReport.status = 'CRITICAL';
  }

  // 3. Verify public key verification cache file structure
  if (
    fs.existsSync('src/db/wise-public-key.pem') ||
    fs.existsSync('./wise-public-key.pem') ||
    fs.existsSync('config/wise-public-key.pem')
  ) {
    healthReport.modules.cryptoCertificates.status = 'KEY_FILES_PRESENT_UNVERIFIED';
  } else {
    if (healthReport.status !== 'CRITICAL') {
      healthReport.status = 'DEGRADED';
    }
    healthReport.modules.cryptoCertificates.status = 'KEY_FILES_MISSING';
  }

  const httpStatus = healthReport.status === 'CRITICAL' ? 500 : 200;
  return res.status(httpStatus).json(healthReport);
}
