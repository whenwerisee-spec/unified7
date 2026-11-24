import React from 'react';
import { CreditCard, ShieldAlert } from 'lucide-react';
import { usePortfolioStore } from '../store/portfolio-store';

export default function CoinbaseCard(_props: Record<string, any>) {
  const balances = usePortfolioStore(state => state.balances);
  const status = usePortfolioStore(state => state.coinbaseSyncStatus);
  const lastSync = usePortfolioStore(state => state.coinbaseSyncAt);
  const error = usePortfolioStore(state => state.coinbaseSyncError);

  const assets = Object.entries(balances).filter(([key]) => key.startsWith('COINBASE_'));

  return (
    <div className="max-w-5xl mx-auto space-y-6 py-5">
      <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6 text-white">
        <div className="flex items-center gap-3">
          <CreditCard className="w-6 h-6 text-blue-400" />
          <div>
            <h2 className="text-xl font-bold">Coinbase account & card status</h2>
            <p className="text-xs text-slate-400 mt-1">Authenticated Coinbase balances are displayed separately from card capabilities.</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <span className={`px-2.5 py-1 rounded-full border text-[10px] font-mono font-bold ${status === 'live' ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' : status === 'unavailable' ? 'bg-amber-500/10 text-amber-300 border-amber-500/30' : 'bg-slate-800 text-slate-300 border-slate-700'}`}>
            {status === 'live' ? 'COINBASE LIVE RESPONSE' : status === 'unavailable' ? 'COINBASE UNAVAILABLE' : 'AWAITING FIRST SYNC'}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">Last successful sync: {lastSync ? new Date(lastSync).toLocaleString() : 'Not verified'}</span>
        </div>
        {error && <p className="text-xs text-amber-300 mt-3">{error}</p>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h3 className="text-sm font-extrabold text-slate-900">Coinbase provider balances</h3>
          <p className="text-xs text-slate-500 mt-1">Only balances returned by the authenticated Coinbase API are shown.</p>
        </div>
        <div className="divide-y divide-slate-100">
          {assets.map(([key, asset]) => (
            <div key={key} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-slate-900">{asset.symbol} · {asset.name}</div>
                <div className="text-[10px] text-slate-500 mt-1">{asset.network} · {asset.dataStatus === 'LIVE' ? 'Provider verified' : asset.dataStatus === 'STALE' ? 'Last known' : 'Unverified'}</div>
              </div>
              <div className="text-right">
                <div className="text-sm font-mono font-bold text-slate-900">{asset.balanceFormatted} {asset.symbol}</div>
                <div className="text-[10px] text-slate-500 mt-1">{asset.valuationAvailable ? `USD value: $${asset.fiatValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'USD valuation unavailable'}</div>
              </div>
            </div>
          ))}
          {assets.length === 0 && <div className="p-8 text-center text-sm text-slate-500">No Coinbase balances have been verified yet.</div>}
        </div>
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-amber-900">Coinbase Card is not connected to this app</h3>
            <p className="text-xs text-amber-800 mt-1 leading-relaxed">
              Card number, freeze controls, spending limits, merchant authorization and cashback are not available from the current provider integration. Local purchase simulations and local balance debits have been removed. No card purchase can be submitted from this page.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
