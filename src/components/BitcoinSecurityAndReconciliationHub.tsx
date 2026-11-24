import React from 'react';
import { ShieldAlert, Bitcoin } from 'lucide-react';
import { usePortfolioStore } from '../store/portfolio-store';

interface BitcoinSecurityAndReconciliationHubProps {
  btcBalance?: number;
  btcAddress?: string;
  btcPriceUsd?: number;
  userName?: string;
  userEmail?: string;
  onSendBtcClick?: () => void;
  onReceiveBtcClick?: () => void;
}

export const BitcoinSecurityAndReconciliationHub: React.FC<BitcoinSecurityAndReconciliationHubProps> = () => {
  const asset = usePortfolioStore(state => state.balances.BITCOIN_BTC);
  const status = usePortfolioStore(state => state.bitcoinSyncStatus);
  const syncedAt = usePortfolioStore(state => state.bitcoinSyncAt);
  const error = usePortfolioStore(state => state.bitcoinSyncError);
  const address = usePortfolioStore(state => state.activeAddresses.bitcoin);

  const live = status === 'live' && asset?.dataStatus === 'LIVE' && !!address;
  const confirmed = Number(asset?.balanceFormatted || 0);
  const pending = Number(asset?.pendingAmount || 0);

  return (
    <div className="max-w-5xl mx-auto space-y-6 py-5 px-3 sm:px-5">
      <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6 text-white">
        <div className="flex items-center gap-3">
          <Bitcoin className="w-7 h-7 text-amber-400" />
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-amber-400 font-mono font-bold">Bitcoin · Evidence status</p>
            <h2 className="text-2xl font-bold mt-1">Security & Reconciliation</h2>
            <p className="text-xs text-slate-400 mt-1">Read-only public address evidence. No private-key or custody claims are made.</p>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Confirmed on-chain balance</div>
            <div className="text-2xl font-mono font-bold mt-2">{live ? confirmed.toFixed(8) : 'Unavailable'} BTC</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Unconfirmed mempool balance</div>
            <div className="text-2xl font-mono font-bold mt-2">{live ? pending.toFixed(8) : 'Unavailable'} BTC</div>
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Address queried</div>
          <div className="mt-2 break-all font-mono text-xs text-slate-200">{live ? address : 'No valid Bitcoin mainnet address has been verified.'}</div>
          <div className="text-[10px] text-slate-500 mt-3">Last successful read: {syncedAt ? new Date(syncedAt).toLocaleString() : 'Not verified'}</div>
          {error && <p className="text-xs text-amber-300 mt-2">{error}</p>}
        </div>
      </section>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-amber-900">Security and reconciliation controls not attested</h3>
            <ul className="text-xs text-amber-800 mt-2 space-y-1 list-disc pl-4">
              <li>Private-key control and signing capability have not been verified.</li>
              <li>Cold-storage locations, backup devices, seed shares and multisig quorum have not been audited by this application.</li>
              <li>Cost basis and acquisition lots are unavailable unless imported from authoritative statements.</li>
              <li>Local ledger parity, proof-of-reserves Merkle roots and settlement status are not asserted from a public address balance.</li>
              <li>Bitcoin spending, fee quotes and ATM cash-out remain disabled until a secure signing and provider settlement adapter is connected.</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};

export default BitcoinSecurityAndReconciliationHub;
