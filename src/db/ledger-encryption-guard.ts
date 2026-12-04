import fs from 'fs';
import { EncryptedStorage } from '../lib/encrypted-db.js';

/**
 * Read an existing ledger without downgrade paths.
 * Legacy plaintext files are preserved for separately authorized recovery;
 * they are never accepted as live runtime state.
 */
export function readLedgerPayloadStrict(filePath: string, encryptionKey?: string): string {
  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(filePath);
  } catch {
    throw new Error('LEDGER_READ_FAILED');
  }

  if (bytes.length === 0) throw new Error('LEDGER_PAYLOAD_INVALID');
  const raw = bytes.toString('utf8');
  const trimmed = raw.trim();

  // The legacy JSON format is identifiable without attempting decryption.
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed);
      throw new Error('LEDGER_PLAINTEXT_REQUIRES_APPROVED_RECOVERY');
    } catch (error) {
      if (error instanceof Error && error.message === 'LEDGER_PLAINTEXT_REQUIRES_APPROVED_RECOVERY') throw error;
      throw new Error('LEDGER_PAYLOAD_INVALID');
    }
  }

  if (!encryptionKey) throw new Error('LEDGER_ENCRYPTION_KEY_REQUIRED');

  const decrypted = EncryptedStorage.decrypt(trimmed, encryptionKey);
  if (decrypted === null) throw new Error('LEDGER_DECRYPTION_FAILED');

  try {
    const parsed: unknown = JSON.parse(decrypted);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('LEDGER_PAYLOAD_INVALID');
    }
  } catch {
    throw new Error('LEDGER_PAYLOAD_INVALID');
  }

  return decrypted;
}
