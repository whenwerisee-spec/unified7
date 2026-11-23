/**
 * Sovereign Secrets Manager
 * Integrates Google Cloud Secret Manager and explicitly configured deployment environment secrets.
 * Loads only secrets supplied by the configured secret manager or deployment environment.
 */
import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

export interface SecretMetadata {
  name: string;
  source: 'gcp_secret_manager' | 'environment' | 'runtime_memory';
  lastRefreshedAt: string;
  isMasked: boolean;
  valuePreview?: string;
}

class SovereignSecretsManager {
  private gcpClient: SecretManagerServiceClient | null = null;
  private cache = new Map<string, { value: string; fetchedAt: number; source: SecretMetadata['source'] }>();
  private cacheTtlMs = 15 * 60 * 1000; // 15 minute TTL
  private projectId: string;
  private isInitialized = false;

  constructor() {
    this.projectId = process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '';
    if ((process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT) && this.projectId) {
      try {
        this.gcpClient = new SecretManagerServiceClient();
      } catch (err: any) {
        console.warn('[SECRETS-MANAGER] GCP Secret Manager client initialization notice:', err?.message || err);
      }
    }
  }

  /**
   * Loads configured operational secrets into the in-memory cache on server startup.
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
    console.log(`[SECRETS-MANAGER] Startup initialization complete. Loaded ${loadedCount}/${knownKeys.length} configured secrets.`);
  }

  /**
   * Retrieves secrets only from GCP Secret Manager or explicitly configured environment variables. Caller defaults are never accepted for credential-like keys.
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
        // Continue to the explicitly configured environment variable; never synthesize a credential.
      }
    }

    // 2. Try Environment variables
    const envVal = process.env[key];
    if (envVal) {
      this.cache.set(key, { value: envVal, fetchedAt: Date.now(), source: 'environment' });
      return envVal;
    }

    const credentialLikeKey = /(?:SECRET|TOKEN|_KEY$|PRIVATE|PASSWORD|_PASS$|PIN|CERTIFICATE|XPRV|HMAC|CREDENTIAL)/i.test(key);
    return credentialLikeKey ? '' : defaultValue;
  }

  /**
   * Manually sets or overrides a secret in the process environment and runtime cache.
   */
  setSecretInMemory(key: string, value: string): void {
    this.cache.set(key, { value, fetchedAt: Date.now(), source: 'runtime_memory' });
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
        source: cached?.source || 'environment',
        lastRefreshedAt: new Date(cached?.fetchedAt || Date.now()).toISOString(),
        isMasked: Boolean(val && val.length > 0),
        valuePreview: this.maskSecret(val)
      });
    }

    return inventory;
  }
}

export const secretsManager = new SovereignSecretsManager();
