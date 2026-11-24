import React from 'react';

type SyncStatus = 'never' | 'live' | 'partial' | 'unavailable';

interface SovereignIntelligenceViewProps {
  user?: { uid?: string; email?: string; displayName?: string };
  sovereignTokens?: any[];
  chainSyncStatus?: SyncStatus;
  chainSyncAt?: number | null;
  chainSyncError?: string | null;
  wiseSyncStatus?: 'never' | 'live' | 'unavailable';
  wiseSyncAt?: number | null;
  wiseSyncError?: string | null;
  coinbaseSyncStatus?: 'never' | 'live' | 'unavailable';
  coinbaseSyncAt?: number | null;
  coinbaseSyncError?: string | null;
  bitcoinSyncStatus?: 'never' | 'live' | 'unavailable';
  bitcoinSyncAt?: number | null;
  bitcoinSyncError?: string | null;
  bitcoinAddress?: string | null;
  connectedWalletSyncStatus?: 'never' | 'live' | 'unavailable';
  connectedWalletSyncAt?: number | null;
  connectedWalletSyncError?: string | null;
  connectedWalletAddress?: string | null;
  treasuryAddress?: string | null;
  [key: string]: any;
}

function StatusPill({ status }: { status: string }) {
  const live = status === 'live';
  const partial = status === 'partial';
  const label = live ? 'LIVE RESPONSE' : partial ? 'PARTIAL RESPONSE' : status === 'unavailable' ? 'UNAVAILABLE' : 'AWAITING FIRST SYNC';
  const styles = live
    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
    : partial
      ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
      : 'bg-slate-800 text-slate-300 border-slate-700';
  return <span className={`inline-flex px-2.5 py-1 rounded-full border text-[10px] font-mono font-bold ${styles}`}>{label}</span>;
}

function formatTime(value?: number | null) {
  return value ? new Date(value).toLocaleString() : 'Not yet verified';
}

export default function SovereignIntelligenceView(props: SovereignIntelligenceViewProps) {
  const {
    sovereignTokens = [],
    chainSyncStatus = 'never',
    chainSyncAt = null,
    chainSyncError = null,
    wiseSyncStatus = 'never',
    wiseSyncAt = null,
    wiseSyncError = null,
    coinbaseSyncStatus = 'never',
    coinbaseSyncAt = null,
    coinbaseSyncError = null,
    bitcoinSyncStatus = 'never',
    bitcoinSyncAt = null,
    bitcoinSyncError = null,
    bitcoinAddress = null,
    connectedWalletSyncStatus = 'never',
    connectedWalletSyncAt = null,
    connectedWalletSyncError = null,
    connectedWalletAddress = null,
    treasuryAddress = null
  } = props;

  const assets = Array.isArray(sovereignTokens) ? sovereignTokens : [];
  const liveCount = assets.filter(asset => asset?.dataStatus === 'LIVE').length;
  const staleCount = assets.filter(asset => asset?.dataStatus === 'STALE').length;
  const unpricedCount = assets.filter(asset => asset?.usdValue === 'Unavailable').length;

  return (
    <div className="space-y-6 text-slate-100">
      <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5 md:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-amber-400 font-mono font-bold">Unified7 · Production Asset Intelligence</p>
            <h2 className="text-2xl md:text-3xl font-bold mt-2">Live Asset Inventory</h2>
            <p className="text-sm text-slate-400 mt-2 max-w-3xl">
              Read-only balances from authenticated Wise provider data and public blockchain RPCs. A balance is shown as live only when its source returned it successfully.
            </p>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[10px] text-amber-200 font-mono">
            READ-ONLY · NO TRANSACTIONS SENT
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3 mt-6">
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300 font-bold">EVM blockchain RPC</span>
              <StatusPill status={chainSyncStatus} />
            </div>
            <p className="text-[11px] text-slate-500 mt-2">Last successful read: {formatTime(chainSyncAt)}</p>
            {chainSyncError && <p className="text-[11px] text-amber-300 mt-2">{chainSyncError}</p>}
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300 font-bold">Wise multi-currency provider</span>
              <StatusPill status={wiseSyncStatus} />
            </div>
            <p className="text-[11px] text-slate-500 mt-2">Last successful read: {formatTime(wiseSyncAt)}</p>
            {wiseSyncError && <p className="text-[11px] text-amber-300 mt-2">{wiseSyncError}</p>}
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300 font-bold">Coinbase provider</span>
              <StatusPill status={coinbaseSyncStatus} />
            </div>
            <p className="text-[11px] text-slate-500 mt-2">Last successful read: {formatTime(coinbaseSyncAt)}</p>
            {coinbaseSyncError && <p className="text-[11px] text-amber-300 mt-2">{coinbaseSyncError}</p>}
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300 font-bold">Bitcoin mainnet</span>
              <StatusPill status={bitcoinSyncStatus} />
            </div>
            <p className="text-[11px] text-slate-500 mt-2">Last successful read: {formatTime(bitcoinSyncAt)}</p>
            {bitcoinAddress && <p className="text-[10px] text-slate-500 mt-2 break-all">{bitcoinAddress}</p>}
            {bitcoinSyncError && <p className="text-[11px] text-amber-300 mt-2">{bitcoinSyncError}</p>}
          </div>
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300 font-bold">External wallet</span>
              <StatusPill status={connectedWalletSyncStatus} />
            </div>
            <p className="text-[11px] text-slate-500 mt-2">Last successful read: {formatTime(connectedWalletSyncAt)}</p>
            {connectedWalletAddress && <p className="text-[10px] text-slate-500 mt-2 break-all">{connectedWalletAddress}</p>}
            {connectedWalletSyncError && <p className="text-[11px] text-amber-300 mt-2">{connectedWalletSyncError}</p>}
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-slate-900/70 border border-slate-800 p-4">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider font-mono">Configured treasury address</div>
          <div className="mt-2 break-all font-mono text-xs text-slate-200">{treasuryAddress || 'Not configured'}</div>
          <p className="text-[10px] text-slate-500 mt-2">
            This identifies the address queried by the app. A public balance read does not prove legal ownership or control of its private keys.
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold">Observed assets</h3>
            <p className="text-xs text-slate-500 mt-1">{liveCount} live · {staleCount} last-known · {unpricedCount} without a USD quote</p>
          </div>
          <span className="text-[10px] text-slate-500 font-mono">Provider/network evidence only</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-slate-900 text-slate-400 uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Asset</th>
                <th className="px-4 py-3">Network / Provider</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3 text-right">USD Value</th>
                <th className="px-4 py-3">Evidence</th>
                <th className="px-4 py-3">Contract</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {assets.map((asset, index) => (
                <tr key={asset?.id || `${asset?.symbol || 'asset'}-${asset?.network || 'source'}-${index}`} className="hover:bg-slate-900/70">
                  <td className="px-4 py-3">
                    <div className="font-bold text-white">{asset?.symbol || '—'}</div>
                    <div className="text-[10px] text-slate-500 mt-1">{asset?.name || 'Unknown asset'}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{asset?.chainType || asset?.network || 'Unknown source'}</td>
                  <td className="px-4 py-3 text-right font-mono text-white">{asset?.balance ?? 'Unavailable'}</td>
                  <td className="px-4 py-3 text-right font-mono">{asset?.usdValue === 'Unavailable' ? <span className="text-amber-300">Unpriced</span> : <span className="text-slate-200">${String(asset?.usdValue ?? '—')}</span>}</td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] font-mono ${asset?.dataStatus === 'LIVE' ? 'text-emerald-300' : asset?.dataStatus === 'STALE' ? 'text-amber-300' : 'text-slate-500'}`}>
                      {asset?.dataStatus || 'UNVERIFIED'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[10px] text-slate-500 break-all">{asset?.contractAddress || (asset?.chainType === 'Wise Banking' || asset?.chainType === 'Coinbase' ? 'Provider account' : 'Native asset')}</td>
                </tr>
              ))}
              {assets.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No nonzero provider balances have been verified yet. The inventory will populate after authenticated provider and RPC reads succeed.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
          <div className="text-xs font-bold">Staking & validator positions</div>
          <div className="text-sm text-amber-300 mt-2">Not verified</div>
          <p className="text-[11px] text-slate-500 mt-2">No authenticated staking-provider position or on-chain validator proof is connected.</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
          <div className="text-xs font-bold">RWA / yield allocations</div>
          <div className="text-sm text-amber-300 mt-2">Not verified</div>
          <p className="text-[11px] text-slate-500 mt-2">No custodian statement, fund registry, or verified token position is connected to confirm an allocation or APY.</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
          <div className="text-xs font-bold">Multisig / MPC security</div>
          <div className="text-sm text-amber-300 mt-2">Not attested</div>
          <p className="text-[11px] text-slate-500 mt-2">No live signer quorum, contract configuration, or HSM/MPC attestation is being asserted.</p>
        </div>
      </section>

      <section className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
        <div className="text-xs font-bold text-amber-200">Execution safeguards</div>
        <p className="text-xs text-amber-100/80 mt-2">
          Trading, staking, yield claims, treasury delegation, NFC payments, and bank payouts remain disabled until their provider adapters, authorization checks, idempotency, and settlement evidence are independently verified. This page will not mark a strategy as executed from a local UI action.
        </p>
      </section>
    </div>
  );
}
