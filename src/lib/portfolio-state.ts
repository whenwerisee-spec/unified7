import type { Holding } from '../types';

/**
 * Portfolio defaults are empty until a persisted balance or verified provider
 * observation is available. Existing saved values are preserved as-is.
 */
export const DEFAULT_HOLDINGS: Holding[] = [];
export const DEFAULT_USD_BALANCE = 0;

export function preserveStoredHoldings(value: unknown): Holding[] {
  return Array.isArray(value) ? [...value] as Holding[] : [];
}

export function parseStoredUsdBalance(value: string | null): number {
  if (value === null || value.trim() === '') return DEFAULT_USD_BALANCE;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_USD_BALANCE;
}

export const DEFAULT_SOVEREIGN_TOKENS: any[] = [];

export const DEFAULT_SOVEREIGN_INTEL_STATE = {
  stakedEth: 0,
  stakingProvider: 'Not verified',
  rwaAllocated: 0,
  rwaInstrument: 'Not verified',
  multiSigStatus: 'UNVERIFIED',
  timelockDelay: 0,
  lastAuditDate: '',
  nodesOnline: 0,
  autoYieldEnabled: false,
  targetYieldAddress: undefined,
  clientDiversityRatio: 'Not verified',
  yieldHistory: [] as any[],
};

export function createUnverifiedMarshallConfig(address = '') {
  return {
    address,
    ledgerBalance: 0,
    baseline: 0,
    hasPrivateKey: false,
    lastUpdate: '',
    status: 'UNVERIFIED',
    addressEvidence: 'UNVERIFIED_PUBLIC_ADDRESS',
  };
}

export function readProviderPendingYield(token: { pendingYield?: unknown; pending_yield?: unknown; source?: unknown; verificationStatus?: unknown } | null | undefined): number {
  if (token?.source !== 'PROVIDER_API' || token?.verificationStatus !== 'VERIFIED') return 0;
  const pending = Number(token.pendingYield ?? token.pending_yield ?? 0);
  return Number.isFinite(pending) && pending > 0 ? pending : 0;
}
