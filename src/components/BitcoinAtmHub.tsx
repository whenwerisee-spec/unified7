import React from 'react';
import { Bitcoin, ShieldAlert, ExternalLink } from 'lucide-react';
import { usePortfolioStore } from '../store/portfolio-store';

interface BitcoinAtmHubProps {
  btcBalance?: number;
  btcAddress?: string;
  onOpenSendReceive?: (action: 'send' | 'receive', prefill?: any) => void;
  showToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
  userEmail?: string;
  [key: string]: any;
}

export default function BitcoinAtmHub(_props: BitcoinAtmHubProps) {
  const asset = usePortfolioStore(state => state.balances.BITCOIN_BTC);
  const status = usePortfolioStore(state => state.bitcoinSyncStatus);
  const syncedAt = usePortfolioStore(state => state.bitcoinSyncAt);
  const error = usePortfolioStore(state => state.bitcoinSyncError);
  const address = usePortfolioStore(state => state.activeAddresses.bitcoin);

  const confirmed = Number(asset?.balanceFormatted || 0);
  const pending = Number(asset?.pendingAmount || 0);
  const live = status === 'live' && asset?.dataStatus === 'LIVE' && !!address;

  return (
    <div className="max-w-5xl mx-auto space-y-6 py-5 px-3 sm:px-5">
      <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6 text-white">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-amber-500/10 p-3"><Bitcoin className="w-7 h-7 text-amber-400" /></div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-amber-400 font-mono font-bold">Bitcoin mainnet · Read-only</p>
            <h2 className="text-2xl font-bold mt-1">Bitcoin Address Inventory</h2>
            <p className="text-xs text-slate-400 mt-1">Confirmed UTXO balance retrieved from public Bitcoin address APIs.</p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-400">Provider response</span>
            <span className={`px-2.5 py-1 rounded-full border text-[10px] font-mono font-bold ${live ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' : 'bg-amber-500/10 text-amber-300 border-amber-500/30'}`}>
              {live ? 'LIVE ADDRESS READ' : status === 'unavailable' ? 'NOT VERIFIED' : 'AWAITING FIRST READ'}
            </span>
          </div>
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Confirmed balance</div>
              <div className="text-3xl font-mono font-bold mt-2">{live ? confirmed.toFixed(8) : 'Unavailable'} <span className="text-base text-amber-400">BTC</span></div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Unconfirmed mempool balance</div>
              <div className="text-2xl font-mono font-bold mt-2">{live ? pending.toFixed(8) : 'Unavailable'} <span className="text-base text-amber-400">BTC</span></div>
            </div>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-800">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Configured address</div>
            <div className="mt-2 break-all font-mono text-xs text-slate-200">{live ? address : 'No valid Bitcoin mainnet address has been verified by the provider.'}</div>
            {live && <a className="inline-flex items-center gap-1.5 mt-3 text-xs text-amber-300 hover:text-amber-200" href={`https://mempool.space/address/${encodeURIComponent(address!)}`} target="_blank" rel="noreferrer">View address on mempool.space <ExternalLink className="w-3 h-3" /></a>}
            <div className="text-[10px] text-slate-500 mt-3">Last successful read: {syncedAt ? new Date(syncedAt).toLocaleString() : 'Not verified'}</div>
            {error && <div className="text-xs text-amber-300 mt-2">{error}</div>}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-amber-900">Bitcoin spending and ATM cash-out are not connected</h3>
            <p className="text-xs text-amber-800 mt-1 leading-relaxed">
              This page verifies address balances only. It does not hold a private key, sign Bitcoin transactions, submit a Localcoin order, or initiate a bank payout. No ATM receiving address, cash-out target, or transaction confirmation is assumed.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
