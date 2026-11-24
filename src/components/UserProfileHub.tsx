import React from 'react';
import { usePortfolioStore } from '../store/portfolio-store';

interface UserProfileHubProps {
  userEmail?: string;
  userName?: string;
  marshallConfig?: { address?: string; status?: string };
  wiseLiveBalance?: any;
  [key: string]: any;
}

function SyncBadge({ status }: { status: string }) {
  const live = status === 'live';
  const partial = status === 'partial';
  return (
    <span className={`px-2.5 py-1 rounded-full border text-[10px] font-mono font-bold ${live ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : partial ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
      {live ? 'LIVE' : partial ? 'PARTIAL' : status === 'unavailable' ? 'UNAVAILABLE' : 'AWAITING SYNC'}
    </span>
  );
}

export default function UserProfileHub({ userEmail, userName, marshallConfig }: UserProfileHubProps) {
  const balances = usePortfolioStore(state => state.balances);
  const chainSyncStatus = usePortfolioStore(state => state.chainSyncStatus);
  const chainSyncAt = usePortfolioStore(state => state.chainSyncAt);
  const chainSyncError = usePortfolioStore(state => state.chainSyncError);
  const wiseSyncStatus = usePortfolioStore(state => state.wiseSyncStatus);
  const wiseSyncAt = usePortfolioStore(state => state.wiseSyncAt);
  const wiseSyncError = usePortfolioStore(state => state.wiseSyncError);
  const coinbaseSyncStatus = usePortfolioStore(state => state.coinbaseSyncStatus);
  const coinbaseSyncAt = usePortfolioStore(state => state.coinbaseSyncAt);
  const coinbaseSyncError = usePortfolioStore(state => state.coinbaseSyncError);
  const bitcoinSyncStatus = usePortfolioStore(state => state.bitcoinSyncStatus);
  const bitcoinSyncAt = usePortfolioStore(state => state.bitcoinSyncAt);
  const bitcoinSyncError = usePortfolioStore(state => state.bitcoinSyncError);
  const connectedWalletSyncStatus = usePortfolioStore(state => state.connectedWalletSyncStatus);
  const connectedWalletSyncAt = usePortfolioStore(state => state.connectedWalletSyncAt);
  const connectedWalletSyncError = usePortfolioStore(state => state.connectedWalletSyncError);
  const activeAddresses = usePortfolioStore(state => state.activeAddresses);

  const assets = Object.entries(balances).map(([key, asset]) => ({ key, asset }));
  const knownValue = assets.reduce((sum, { asset }) => sum + (asset.valuationAvailable && asset.dataStatus === 'LIVE' ? Number(asset.fiatValue || 0) : 0), 0);
  const liveAssets = assets.filter(({ asset }) => asset.dataStatus === 'LIVE').length;
  const staleAssets = assets.filter(({ asset }) => asset.dataStatus === 'STALE').length;

  return (
    <div className="max-w-6xl mx-auto space-y-6 py-5 px-3 sm:px-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-blue-700">UNIFIED7 · User profile</p>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-2">{userName || 'Account profile'}</h2>
            <p className="text-sm text-slate-500 mt-1">{userEmail || 'No authenticated email in current session'}</p>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-slate-500 uppercase tracking-wider">Current known provider value</div>
            <div className="text-2xl font-mono font-bold text-slate-900 mt-1">${knownValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD</div>
            <div className="text-[10px] text-amber-700 mt-1">Live-priced balances only; excludes unpriced and stale assets</div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-6">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-slate-800">Blockchain RPC</div>
            <div className="mt-2"><SyncBadge status={chainSyncStatus} /></div>
            <div className="text-[10px] text-slate-500 mt-2">{chainSyncAt ? new Date(chainSyncAt).toLocaleString() : 'No successful read yet'}</div>
            {chainSyncError && <div className="text-[10px] text-amber-700 mt-2">{chainSyncError}</div>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-slate-800">Wise balances</div>
            <div className="mt-2"><SyncBadge status={wiseSyncStatus} /></div>
            <div className="text-[10px] text-slate-500 mt-2">{wiseSyncAt ? new Date(wiseSyncAt).toLocaleString() : 'No successful read yet'}</div>
            {wiseSyncError && <div className="text-[10px] text-amber-700 mt-2">{wiseSyncError}</div>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-slate-800">Coinbase balances</div>
            <div className="mt-2"><SyncBadge status={coinbaseSyncStatus} /></div>
            <div className="text-[10px] text-slate-500 mt-2">{coinbaseSyncAt ? new Date(coinbaseSyncAt).toLocaleString() : 'No successful read yet'}</div>
            {coinbaseSyncError && <div className="text-[10px] text-amber-700 mt-2">{coinbaseSyncError}</div>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-slate-800">Bitcoin mainnet address</div>
            <div className="mt-2"><SyncBadge status={bitcoinSyncStatus} /></div>
            <div className="text-[10px] text-slate-500 mt-2">{bitcoinSyncAt ? new Date(bitcoinSyncAt).toLocaleString() : 'No successful read yet'}</div>
            {bitcoinSyncError && <div className="text-[10px] text-amber-700 mt-2">{bitcoinSyncError}</div>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs font-bold text-slate-800">External wallet</div>
            <div className="mt-2"><SyncBadge status={connectedWalletSyncStatus} /></div>
            <div className="text-[10px] text-slate-500 mt-2">{connectedWalletSyncAt ? new Date(connectedWalletSyncAt).toLocaleString() : 'No connected wallet sync yet'}</div>
            {connectedWalletSyncError && <div className="text-[10px] text-amber-700 mt-2">{connectedWalletSyncError}</div>}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">All connected asset balances</h3>
            <p className="text-xs text-slate-500 mt-1">{liveAssets} live · {staleAssets} last-known · {assets.length} total records</p>
          </div>
          <span className="text-[10px] font-mono text-slate-500">Read-only provider and RPC inventory</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-right">USD value</th>
                <th className="px-4 py-3">Evidence</th>
                <th className="px-4 py-3">Contract / account</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {assets.map(({ key, asset }) => (
                <tr key={key}>
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{asset.symbol}</div>
                    <div className="text-[10px] text-slate-500 mt-1">{asset.name}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{asset.network}</td>
                  <td className="px-4 py-3 text-right font-mono text-slate-900">{asset.balanceFormatted} {asset.symbol}</td>
                  <td className="px-4 py-3 text-right font-mono">{asset.valuationAvailable && asset.dataStatus === 'LIVE' ? `$${Number(asset.fiatValue).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Unavailable'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] font-mono font-bold ${asset.dataStatus === 'LIVE' ? 'text-emerald-700' : asset.dataStatus === 'STALE' ? 'text-amber-700' : 'text-slate-500'}`}>{asset.dataStatus || 'UNVERIFIED'}</span>
                    <div className="text-[9px] text-slate-400 mt-1">{asset.verifiedAt ? new Date(asset.verifiedAt).toLocaleString() : 'No timestamp'}</div>
                  </td>
                  <td className="px-4 py-3 max-w-[220px] break-all font-mono text-[10px] text-slate-500">{asset.contractAddress || (asset.network === 'Wise Banking' || asset.network === 'Coinbase' ? 'Provider account' : 'Native asset')}</td>
                </tr>
              ))}
              {assets.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No live provider or blockchain balances have been returned yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Wallet and account verification</h3>
        <div className="text-[10px] text-slate-500 uppercase tracking-wider">Configured treasury address</div>
        <div className="font-mono text-xs break-all text-slate-800">{activeAddresses.selectedVault || marshallConfig?.address || 'Not configured'}</div>
        <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-3">External wallet address</div>
        <div className="font-mono text-xs break-all text-slate-800">{activeAddresses.connectedWallet || 'No external wallet connected'}</div>
        <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-3">Configured Bitcoin address</div>
        <div className="font-mono text-xs break-all text-slate-800">{activeAddresses.bitcoin || 'Not configured or not verified'}</div>
        <p className="text-xs text-slate-500">A public blockchain balance read does not prove ownership or private-key control. No private key is displayed or inferred.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-xs font-bold text-slate-800">KYC / identity status</div>
            <div className="text-xs text-amber-700 mt-2">Not independently queried by a connected KYC provider</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-xs font-bold text-slate-800">Bank account and settlement status</div>
            <div className="text-xs text-amber-700 mt-2">No independently confirmed bank account or settlement record is connected</div>
          </div>
        </div>
      </section>
    </div>
  );
}
