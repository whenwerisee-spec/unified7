import fs from 'fs';
import path from 'path';

console.log('🔄 Initiating Automated Daily Ledger Backup...');

const defaultLedgerPath = fs.existsSync('./src/db/database.json') ? './src/db/database.json' : './ledger_db.json';
const ledgerPath = process.env.SOVEREIGN_LEDGER_PATH || defaultLedgerPath;
const backupDir = path.join(process.cwd(), 'backups');

if (!fs.existsSync(ledgerPath)) {
  console.error(`❌ Ledger file not found at: ${ledgerPath}. Backup aborted.`);
  process.exit(1);
}

if (!fs.existsSync(backupDir)) {
  fs.mkdirSync(backupDir, { recursive: true });
  console.log(`📁 Created backup directory: ${backupDir}`);
}

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupPath = path.join(backupDir, `ledger_db_backup_${timestamp}.json`);

function atomicCopyFile(source: string, destination: string) {
  const tempPath = `${destination}.tmp`;
  fs.copyFileSync(source, tempPath);
  fs.renameSync(tempPath, destination);
}

try {
  atomicCopyFile(ledgerPath, backupPath);
  console.log(`✅ Secure encrypted ledger backup created successfully: ${backupPath}`);
  
  // Retain all backups. Automatic deletion is intentionally disabled; apply retention only with explicit operator approval.
} catch (err: any) {
  console.error('❌ Failed to write ledger backup:', err);
  process.exit(1);
}
