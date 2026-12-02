/**
 * Legacy command name retained for compatibility.
 *
 * This is a read-only Wise provider observation, not a ledger reconciliation.
 * Wise balances and UNIFIED7 ledger balances are separate accounts until a
 * verified ownership/funding relationship and statement adapter are supplied.
 */

import { fetchWiseProfiles, fetchWiseLiveBalances } from './src/lib/wise-live-integration.js';

export async function reconcileWiseWithLedger() {
  try {
    const profiles = await fetchWiseProfiles();
    const balances = await fetchWiseLiveBalances();
    return {
      success: true,
      status: 'READ_ONLY_PROVIDER_OBSERVATION',
      reconciled: false,
      profiles: profiles.map(profile => ({ id: profile.id, type: profile.type })),
      wiseBalances: balances,
      localLedgerBalance: null,
      variance: null,
      externalSettlementVerified: false,
      message: 'Wise balances were read from the provider. No UNIFIED7 ledger balance was changed or matched; no reconciliation or settlement is asserted.'
    };
  } catch (error: any) {
    return {
      success: false,
      status: 'PROVIDER_READ_FAILED',
      reconciled: false,
      error: String(error?.message || 'Wise provider read failed'),
      ledgerMutation: false
    };
  }
}

if (typeof process !== 'undefined' && process.argv?.[1]?.includes('reconcile-wise-ledger')) {
  reconcileWiseWithLedger().then(result => {
    console.log(JSON.stringify(result, null, 2));
    if (!result.success) process.exitCode = 1;
  }).catch(error => {
    console.error('[WISE READ-ONLY OBSERVATION FAILED]', String(error?.message || error));
    process.exitCode = 1;
  });
}
