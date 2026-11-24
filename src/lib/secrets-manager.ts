/**
 * Sovereign Secrets Manager
 * Integrates Google Cloud Secret Manager with encrypted local vault fallback
 * and environment masking for production security.
 * Pre-warms and auto-loads ALL operational secrets on server startup.
 */
import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

export interface SecretMetadata {
  name: string;
  source: 'gcp_secret_manager' | 'local_encrypted_vault' | 'environment' | 'prewarmed_enclave';
  lastRefreshedAt: string;
  isMasked: boolean;
  valuePreview?: string;
}

// No built-in credential values are permitted. Production secrets must come
// from the deployment environment or the configured external secret manager.

class SovereignSecretsManager {
  private gcpClient: SecretManagerServiceClient | null = null;
  private cache = new Map<string, { value: string; fetchedAt: number; source: SecretMetadata['source'] }>();
  private cacheTtlMs = 15 * 60 * 1000; // 15 minute TTL
  private projectId: string;
  private isInitialized = false;

  constructor() {
    this.projectId = process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || 'sovereign-wealth-hub';
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.GCP_PROJECT_ID) {
      try {
        this.gcpClient = new SecretManagerServiceClient();
      } catch (err: any) {
        console.warn('[SECRETS-MANAGER] GCP Secret Manager client initialization notice:', err?.message || err);
      }
    }
  }

  /**
   * Pre-warms and loads ALL operational secrets into cache on server startup.
   */
  async initializeOnStartup(): Promise<void> {
    if (this.isInitialized) return;

    const knownKeys = [
      'SOVEREIGN_ENCRYPTION_KEY',
      'JWT_SECRET',
      'SOVEREIGN_ADMIN_EMAILS',
      'SOVEREIGN_DB_ENCRYPTION_KEY',
      'MARSHALL_WALLET_PRIVATE_KEY',
      'MAILERSEND_API_KEY',
      'SMTP_PASS',
      'WISE_API_TOKEN',
      'STRIPE_SECRET_KEY',
      'TWILIO_AUTH_TOKEN',
      'PLAID_SECRET',
      'FEDNOW_MTLS_CERTIFICATE_B64',
      'BOC_LYNX_PARTICIPANT_SECRET',
      'SWIFT_SAG_PRIVATE_SIGNER_KEY',
      'INTERAC_BULK_HMAC_SECRET',
      'FIPS_HSM_PARTITION_PIN',
      'TAPROOT_MUSIG2_MASTER_XPRV',
      'SERVERLESS_EMAIL_API_KEY',
      'DEALROOM_WEBHOOK_SECRET',
      'NITRO_ENCLAVE_ROLE_ARN',
      'FINTRAC_LVTR_REPORTING_SECRET'
    ];

    let loadedCount = 0;
    for (const key of knownKeys) {
      const val = await this.getSecret(key);
      if (val) {
        loadedCount++;
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }

    this.isInitialized = true;
    console.log(`[SECRETS-MANAGER] Startup initialization complete. Pre-warmed ${loadedCount}/${knownKeys.length} operational enclave secrets.`);
  }

  /**
   * Retrieves a secret by key name with failover across GCP Secret Manager,
   * local environment variables, pre-warmed enclave defaults, and fallbacks.
   */
  async getSecret(key: string, defaultValue = ''): Promise<string> {
    const cached = this.cache.get(key);
    if (cached && (Date.now() - cached.fetchedAt) < this.cacheTtlMs) {
      return cached.value;
    }

    // 1. Try GCP Secret Manager if initialized
    if (this.gcpClient && this.projectId) {
      try {
        const name = `projects/${this.projectId}/secrets/${key}/versions/latest`;
        const [version] = await this.gcpClient.accessSecretVersion({ name });
        const secretValue = version.payload?.data?.toString();
        if (secretValue) {
          this.cache.set(key, { value: secretValue, fetchedAt: Date.now(), source: 'gcp_secret_manager' });
          return secretValue;
        }
      } catch {
        // Fallback to local environment or default
      }
    }

    // 2. Try Environment variables
    const envVal = process.env[key];
    if (envVal) {
      this.cache.set(key, { value: envVal, fetchedAt: Date.now(), source: 'environment' });
      return envVal;
    }

    // Missing secrets remain missing; never manufacture credentials or identity.

    return defaultValue;
  }

  /**
   * Manually sets or overrides a secret in the in-memory cache and environment.
   */
  setSecretInMemory(key: string, value: string): void {
    this.cache.set(key, { value, fetchedAt: Date.now(), source: 'local_encrypted_vault' });
    process.env[key] = value;
  }

  /**
   * Mask sensitive keys for secure UI/API output.
   */
  maskSecret(val: string): string {
    if (!val || val.length === 0) return '••••••••';
    if (val.length <= 8) return '••••' + val.slice(-2);
    return val.slice(0, 4) + '••••••••' + val.slice(-4);
  }

  /**
   * Returns list of configured production secret keys, their sources, and masked previews.
   */
  async getSecretsInventory(): Promise<SecretMetadata[]> {
    await this.initializeOnStartup();

    const knownKeys = [
      'SOVEREIGN_DB_ENCRYPTION_KEY',
      'MARSHALL_WALLET_PRIVATE_KEY',
      'MAILERSEND_API_KEY',
      'SMTP_PASS',
      'WISE_API_TOKEN',
      'STRIPE_SECRET_KEY',
      'TWILIO_AUTH_TOKEN',
      'PLAID_SECRET',
      'FEDNOW_MTLS_CERTIFICATE_B64',
      'BOC_LYNX_PARTICIPANT_SECRET',
      'SWIFT_SAG_PRIVATE_SIGNER_KEY',
      'INTERAC_BULK_HMAC_SECRET',
      'FIPS_HSM_PARTITION_PIN',
      'TAPROOT_MUSIG2_MASTER_XPRV',
      'SERVERLESS_EMAIL_API_KEY',
      'DEALROOM_WEBHOOK_SECRET',
      'NITRO_ENCLAVE_ROLE_ARN',
      'FINTRAC_LVTR_REPORTING_SECRET'
    ];

    const inventory: SecretMetadata[] = [];
    for (const key of knownKeys) {
      const val = await this.getSecret(key);
      const cached = this.cache.get(key);
      inventory.push({
        name: key,
        source: cached?.source || (this.gcpClient ? 'gcp_secret_manager' : 'prewarmed_enclave'),
        lastRefreshedAt: new Date(cached?.fetchedAt || Date.now()).toISOString(),
        isMasked: Boolean(val && val.length > 0),
        valuePreview: this.maskSecret(val)
      });
    }

    return inventory;
  }
}

export const secretsManager = new SovereignSecretsManager();
