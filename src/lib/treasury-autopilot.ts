/**
 * Treasury Auto-Pilot & Smart Sweep Rules Engine
 * Evaluates automated zero-touch sweep rules for liquid balances, cashouts,
 * and validator yield staking.
 */
import { db } from '../db/ledger.js';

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
    name: 'Auto-Cashout USDC Surplus to Manulife Bank (*5740)',
    assetSymbol: 'USDC',
    condition: 'GREATER_THAN',
    thresholdAmount: 10000,
    action: 'CASHOUT_TO_MANULIFE',
    actionPercentage: 50,
    isEnabled: false
  },
  {
    id: 'rule_kiln_stake_02',
    name: 'Auto-Stake ETH Surplus into Kiln Validator (5.65% APY)',
    assetSymbol: 'ETH',
    condition: 'GREATER_THAN',
    thresholdAmount: 5.0,
    action: 'STAKE_KILN_YIELD',
    actionPercentage: 50,
    isEnabled: false
  }
];

export async function evaluateTreasuryAutopilotRules(userId: string): Promise<{ executed: number; log: string[] }> {
  const log: string[] = [];
  const normalizedUserId = String(userId || '').trim();
  if (!normalizedUserId) {
    return { executed: 0, log: ['[AUTOPILOT] No authenticated user context; no rules evaluated.'] };
  }

  for (const rule of DEFAULT_AUTOPILOT_RULES) {
    if (!rule.isEnabled) continue;

    const wallets = db.execute(
      'SELECT * FROM wallets WHERE user_id = ? AND asset_symbol = ?',
      [normalizedUserId, rule.assetSymbol]
    ) as any[];
    const currentBal = wallets.length > 0 ? Number(wallets[0].balance || 0) : 0;
    const thresholdReached = rule.condition === 'GREATER_THAN'
      ? currentBal > rule.thresholdAmount
      : currentBal < rule.thresholdAmount;

    if (thresholdReached) {
      log.push(
        `[AUTOPILOT] Rule "${rule.name}" matched its threshold but was NOT executed: no verified ${rule.action} provider adapter is connected. No wallet balance or ledger record was changed.`
      );
    }
  }

  return { executed: 0, log };
}
