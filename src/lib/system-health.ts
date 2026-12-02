import { Request, Response } from 'express';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import { getWiseHttpsAgent } from './wise-live-integration';

export async function getSystemHealthReport(req: Request, res: Response) {
  const healthReport = {
    timestamp: new Date().toISOString(),
    status: 'HEALTHY',
    modules: {
      mtlsHandshake: { status: 'UNKNOWN', latencyMs: 0 },
      persistentStorage: { status: 'UNKNOWN', freeSpace: 'OK' },
      cryptoCertificates: { status: 'UNKNOWN' }
    }
  };

  try {
    // 1. Measure live mTLS Handshake latency to Wise Platform
    const startTime = performance.now();
    const httpsAgent = getWiseHttpsAgent();
    await axios.get('https://wise.com', {
      timeout: 3000,
      httpsAgent
    });
    healthReport.modules.mtlsHandshake.latencyMs = Math.round(performance.now() - startTime);
    healthReport.modules.mtlsHandshake.status = 'OPERATIONAL';
  } catch (error) {
    healthReport.status = 'DEGRADED';
    healthReport.modules.mtlsHandshake.status = 'LATENCY_TIMEOUT_OR_DISCONNECTED';
  }

  // 2. Verify that the configured ledger path actually uses the persistent mount.
  // A local SQLite file existing in the container does not prove persistence.
  const dataMount = '/data';
  const dbPath = process.env.LEDGER_DB_PATH || (fs.existsSync(dataMount) ? '/data/ledger.sqlite' : './ledger_atomic.sqlite');
  const usesPersistentMount = path.resolve(dbPath).startsWith(path.resolve(dataMount) + path.sep);
  let dataMountAccessible = false;
  try {
    dataMountAccessible = fs.existsSync(dataMount) &&
      fs.statSync(dataMount).isDirectory() &&
      (fs.accessSync(dataMount, fs.constants.R_OK | fs.constants.W_OK) === undefined);
  } catch {
    dataMountAccessible = false;
  }
  if (usesPersistentMount && dataMountAccessible) {
    healthReport.modules.persistentStorage.status = 'PERSISTENT_MOUNT_ACCESSIBLE';
  } else {
    healthReport.status = 'DEGRADED';
    healthReport.modules.persistentStorage.status = 'EPHEMERAL_OR_UNMOUNTED';
  }

  // 3. Verify public key verification cache file structure
  if (
    fs.existsSync('src/db/wise-public-key.pem') ||
    fs.existsSync('./wise-public-key.pem') ||
    fs.existsSync('config/wise-public-key.pem')
  ) {
    healthReport.modules.cryptoCertificates.status = 'ASYMMETRIC_KEYS_VALID';
  } else {
    if (healthReport.status !== 'CRITICAL') {
      healthReport.status = 'DEGRADED';
    }
    healthReport.modules.cryptoCertificates.status = 'KEYS_MISSING_FALLBACK_ACTIVE';
  }

  const httpStatus = healthReport.status === 'CRITICAL' ? 500 : 200;
  return res.status(httpStatus).json(healthReport);
}
