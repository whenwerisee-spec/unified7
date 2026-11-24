import React from 'react';
import { RefreshCw, CreditCard, ShieldAlert } from 'lucide-react';
import { usePortfolioStore } from '../store/portfolio-store';

interface WiseCardDashboardProps {
  userName?: string;
  userEmail?: string;
  onRefreshGlobalState?: () => void | Promise<void>;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onAddTransaction?: (tx: any) => void;
}

export default function WiseCardDashboard({ onRefreshGlobalState, showToast }: WiseCardDashboardProps) {
  const balances = usePortfolioStore(state => state.balances);
  const wiseSyncStatus = usePortfolioStore(state => state.wiseSyncStatus);
  const wiseSyncAt = usePortfolioStore(state => state.wiseSyncAt);
  const wiseSyncError = usePortfolioStore(state => state.wiseSyncError);

  const wiseBalances = Object.entries(balances)
    .filter(([key]) => key.startsWith('WISE_'))
    .map(([key, asset]) => ({ key, asset }));

  const handleRefresh = async () => {
    try {
      await onRefreshGlobalState?.();
    } catch {
      showToast?.('Wise refresh failed. No card or payment action was performed.', 'error');
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 py-4 px-2 sm:px-4">
      <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5 md:p-7 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-300 text-[10px] font-mono uppercase tracking-widest font-bold">
              <CreditCard className="w-4 h-4" /> Wise provider account
            </div>
            <h2 className="text-2xl font-bold mt-2">Wise Card & Balance Status</h2>
            <p className="text-sm text-slate-400 mt-2 max-w-2xl">
              Currency balances below come from the authenticated Wise balance API. Card numbers, limits, transactions and wallet tokens are not shown unless Wise returns verified card records.
            </p>
          </div>
          <button onClick={() => void handleRefresh()} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-bold hover:bg-slate-800">
            <RefreshCw className="w-4 h-4" /> Refresh provider
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <span className={`px-2.5 py-1 rounded-full border text-[10px] font-mono font-bold ${wiseSyncStatus === 'live' ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' : wiseSyncStatus === 'unavailable' ? 'bg-amber-500/10 text-amber-300 border-amber-500/30' : 'bg-slate-800 text-slate-300 border-slate-700'}`}>
            {wiseSyncStatus === 'live' ? 'WISE LIVE RESPONSE' : wiseSyncStatus === 'unavailable' ? 'WISE UNAVAILABLE' : 'AWAITING FIRST SYNC'}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">Last successful sync: {wiseSyncAt ? new Date(wiseSyncAt).toLocaleString() : 'Not verified'}</span>
        </div>
        {wiseSyncError && <p className="mt-3 text-xs text-amber-300">{wiseSyncError}</p>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h3 className="text-sm font-extrabold text-slate-900">Wise multi-currency balances</h3>
          <p className="text-xs text-slate-500 mt-1">Only balances returned by Wise are listed; account coordinates are not inferred.</p>
        </div>
        <div className="divide-y divide-slate-100">
          {wiseBalances.map(({ key, asset }) => (
            <div key={key} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-slate-900">{asset.symbol} · {asset.name}</div>
                <div className="text-[10px] text-slate-500 mt-1">Wise Banking · {asset.dataStatus === 'LIVE' ? 'Provider verified' : asset.dataStatus === 'STALE' ? 'Last known balance' : 'Unverified'}</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-mono font-bold text-slate-900">{asset.balanceFormatted} {asset.symbol}</div>
                <div className="text-[10px] text-slate-500 mt-1">{asset.valuationAvailable ? `USD value: $${asset.fiatValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'USD valuation unavailable'}</div>
              </div>
            </div>
          ))}
          {wiseBalances.length === 0 && <div className="p-8 text-center text-sm text-slate-500">No Wise currency balances have been verified yet.</div>}
        </div>
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-amber-900">Wise card controls are not connected</h3>
            <p className="text-xs text-amber-800 mt-1 leading-relaxed">
              Card issuance, freeze/unfreeze, spending-limit changes, POS authorization, 3-D Secure, Google Wallet provisioning and card transaction history are disabled until authenticated Wise card endpoints return verifiable provider records. No local card number, CVV, limit, or transaction is generated.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
