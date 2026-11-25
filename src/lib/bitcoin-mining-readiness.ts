/**
 * Independent Bitcoin solo-mining configuration readiness.
 *
 * This module deliberately does not mine, sign transactions, contact a pool,
 * or claim earnings. ASICs and a Bitcoin full node/Stratum server must run on
 * infrastructure suitable for mining; the UNIFIED7 web service is a monitor.
 */
export type MiningMode = 'solo';

export interface MiningEnvironment {
  BITCOIN_MINING_ENABLED?: string;
  BITCOIN_MINING_MODE?: string;
  BITCOIN_MINING_NODE_URL?: string;
  BITCOIN_MINING_RPC_USER?: string;
  BITCOIN_MINING_RPC_PASSWORD?: string;
  BITCOIN_MINING_STRATUM_HOST?: string;
  BITCOIN_MINING_STRATUM_PORT?: string;
  BITCOIN_MINING_PAYOUT_ADDRESS?: string;
}

export interface MiningReadiness {
  enabled: boolean;
  mode: MiningMode;
  state: 'DISABLED' | 'NOT_CONFIGURED' | 'READY_FOR_OPERATOR_VALIDATION';
  blockers: string[];
  configuration: {
    nodeConfigured: boolean;
    rpcCredentialsConfigured: boolean;
    stratumConfigured: boolean;
    payoutAddressConfigured: boolean;
  };
  warnings: string[];
}

const isTruthy = (value?: string): boolean =>
  value?.trim().toLowerCase() === 'true';

const isValidPort = (value?: string): boolean => {
  if (!value || !/^\d{1,5}$/.test(value.trim())) return false;
  const port = Number(value);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
};

// Basic format guard only. It does not prove address ownership or validate
// network/checksum semantics; those checks belong in the wallet verification flow.
const looksLikeBitcoinAddress = (value?: string): boolean =>
  !!value && /^(bc1[ac-hj-np-z02-9]{11,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(value.trim());

export function getBitcoinMiningReadiness(
  env: MiningEnvironment = process.env,
): MiningReadiness {
  const enabled = isTruthy(env.BITCOIN_MINING_ENABLED);
  const mode = (env.BITCOIN_MINING_MODE || 'solo').trim().toLowerCase();
  const nodeConfigured = !!env.BITCOIN_MINING_NODE_URL?.trim();
  const rpcCredentialsConfigured = !!env.BITCOIN_MINING_RPC_USER?.trim()
    && !!env.BITCOIN_MINING_RPC_PASSWORD?.trim();
  const stratumConfigured = !!env.BITCOIN_MINING_STRATUM_HOST?.trim()
    && isValidPort(env.BITCOIN_MINING_STRATUM_PORT);
  const payoutAddressConfigured = looksLikeBitcoinAddress(env.BITCOIN_MINING_PAYOUT_ADDRESS);

  const blockers: string[] = [];
  if (mode !== 'solo') blockers.push('Only independently operated solo mode is supported by this integration.');
  if (!nodeConfigured) blockers.push('Bitcoin full-node RPC endpoint is not configured.');
  if (!rpcCredentialsConfigured) blockers.push('Bitcoin RPC credentials are not configured.');
  if (!stratumConfigured) blockers.push('Your Stratum server host and valid port are not configured.');
  if (!payoutAddressConfigured) blockers.push('A syntactically plausible Bitcoin payout address is not configured.');

  const warnings = [
    'A configured endpoint or address is not proof of connectivity, ownership, hashrate, or mining income.',
    'Never put wallet seed phrases or private keys in UNIFIED7, source control, or mining configuration.',
    'Solo mining has highly variable outcomes; a valid block must be independently confirmed before recording a reward.',
    'Do not run ASIC mining workloads on the UNIFIED7 Render web-service instance.',
  ];

  const state = !enabled
    ? 'DISABLED'
    : blockers.length
      ? 'NOT_CONFIGURED'
      : 'READY_FOR_OPERATOR_VALIDATION';

  return {
    enabled,
    mode: 'solo',
    state,
    blockers: enabled ? blockers : ['Mining remains disabled until hardware, power economics, node security, and payout ownership are verified.'],
    configuration: {
      nodeConfigured,
      rpcCredentialsConfigured,
      stratumConfigured,
      payoutAddressConfigured,
    },
    warnings,
  };
}
