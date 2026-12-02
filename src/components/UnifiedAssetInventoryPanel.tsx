import React from 'react';

interface UnifiedAssetInventoryPanelProps { snapshot?: any; compact?: boolean; }

/** Read-only inventory shared by wallet, trade, yield, and treasury views. */
export default function UnifiedAssetInventoryPanel({ snapshot, compact = false }: UnifiedAssetInventoryPanelProps) {
  const observations = Array.isArray(snapshot?.observations) ? snapshot.observations : [];
  const onChain = observations.filter((item: any) => item?.source === 'ONCHAIN_RPC');
  const networks = Array.isArray(snapshot?.networks) ? snapshot.networks : [];
  return (
    <section className="u7-inventory-panel rounded-2xl border border-slate-200 bg-white p-4 space-y-3" aria-label="Unified asset inventory">
      <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-bold text-slate-900">Unified asset inventory</h3><p className="text-[11px] text-slate-500">Read-only observations · ledger and chain records remain separate</p></div><span className="text-[10px] rounded-full px-2 py-1 bg-slate-100 text-slate-700">{snapshot?.success ? 'SYNC RESPONSE' : 'AWAITING SYNC'}</span></div>
      {snapshot?.success ? (
        <>
          <div className="flex flex-wrap gap-2 text-xs"><span className="rounded-lg bg-slate-50 px-2 py-1 text-slate-700">{observations.length} total records</span><span className="rounded-lg bg-slate-50 px-2 py-1 text-slate-700">{onChain.length} chain observations</span><span className="rounded-lg bg-slate-50 px-2 py-1 text-slate-700">{Number(snapshot.sourceCounts?.IMPORTED_REGISTRY || 0)} imported/unverified</span><span className="rounded-lg bg-slate-50 px-2 py-1 text-slate-700">{Number(snapshot.sourceCounts?.PROVIDER_API || 0)} provider balances</span><span className="rounded-lg bg-slate-50 px-2 py-1 text-slate-700">{networks.length} network checks</span><span className="rounded-lg bg-slate-50 px-2 py-1 text-slate-700">Valuation: {snapshot.valuation?.status || 'unavailable'}</span></div>
          {networks.length > 0 && <div className="flex flex-wrap gap-1.5">{networks.map((network: any, index: number) => <span key={String(network.network) + index} className="rounded-md border border-slate-200 px-2 py-1 text-[10px] text-slate-600">{String(network.network)} · {String(network.status)}</span>)}</div>}
          <div className={compact ? 'max-h-36 overflow-auto divide-y divide-slate-100' : 'max-h-72 overflow-auto divide-y divide-slate-100'}>
            {observations.map((item: any) => <div key={String(item.id)} className="py-2 flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-xs font-semibold text-slate-800">{String(item.symbol || 'Unknown asset')}</div><div className="text-[10px] text-slate-500 truncate">{String(item.network || 'Unknown network')} · {item.source === 'ONCHAIN_RPC' ? 'On-chain observation' : item.source === 'PROVIDER_API' ? 'Provider API' : item.source === 'IMPORTED_REGISTRY' ? 'Imported registry (unverified)' : 'Internal ledger'}</div></div><div className="text-right shrink-0"><div className="text-xs font-medium tabular-nums text-slate-800">{String(item.amount)}</div>{Number(item.priceUsd) > 0 && <div className="text-[10px] text-slate-500 tabular-nums">${Number(item.priceUsd).toLocaleString(undefined, { maximumFractionDigits: 6 })} / unit</div>}</div></div>)}
            {observations.length === 0 && <p className="py-3 text-xs text-slate-500">No observations were returned for the configured wallet records.</p>}
          </div>
          <p className="text-[10px] text-slate-500">Ownership, signer authority, and spendability are not established by a balance observation. Internal ledger entries are not added to on-chain balances.</p>
        </>
      ) : <p className="text-xs text-slate-500">The authenticated asset snapshot will appear after a successful wallet sync.</p>}
    </section>
  );
}
