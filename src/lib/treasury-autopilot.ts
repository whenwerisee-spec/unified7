/**
 * Treasury Auto-Pilot safety gate.
 *
 * Financial sweeps and staking are intentionally disabled until each action
 * is executed by an authenticated provider adapter and reconciled against
 * independent provider confirmation. Never debit the local wallet or create
 * a completed transaction merely because an automation rule was evaluated.
 */
export interface AutopilotRule {
  id: string;
  name: string;
  assetSymbol: string;
  condition: 'GREATER_THAN' | 'LESS_THAN';
  thresholdAmount: number;
  action: 'CASHOUT_TO_MANULIFE' | 'STAKE_KILN_YIELD' | 'SWAP_TO_USDC';
  actionPercentage: number;
  isEnabled: boolean;
  lastExecutedAt?: string;
}

export const DEFAULT_AUTOPILOT_RULES: AutopilotRule[] = [
  {
    id: 'rule_manulife_sweep_01',
    name: 'Manulife sweep (disabled pending provider-backed settlement)',
    assetSymbol: 'USDC',
    condition: 'GREATER_THAN',
    thresholdAmount: 10000,
    action: 'CASHOUT_TO_MANULIFE',
    actionPercentage: 50,
    isEnabled: false
  },
  {
    id: 'rule_kiln_stake_02',
    name: 'Kiln staking (disabled pending provider-backed staking)',
    assetSymbol: 'ETH',
    condition: 'GREATER_THAN',
    thresholdAmount: 5.0,
    action: 'STAKE_KILN_YIELD',
    actionPercentage: 50,
    isEnabled: false
  }
];

export async function evaluateTreasuryAutopilotRules(_userId: string): Promise<{ executed: number; log: string[] }> {
  return {
    executed: 0,
    log: [
      'AUTOPILOT_DISABLED: No balances were changed. Provider execution, transaction identifiers, and independent settlement confirmation are required before enabling sweeps or staking.'
    ]
  };
}
