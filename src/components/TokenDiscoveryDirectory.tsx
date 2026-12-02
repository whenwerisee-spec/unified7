import React, { useCallback, useEffect, useMemo, useState } from 'react';

type AssetObservation = {
  id: string;
  symbol: string;
  network: string;
  amount: string;
  source: string;
  contractAddress: string | null;
  evidence: string;
};
type NetworkStatus = { network: string; status: string; observationCount: number; errors: number };

export default function TokenDiscoveryDirectory() {
  const [assets, setAssets] = useState<AssetObservation[]>([]);
  const [networkStatuses, setNetworkStatuses] = useState<NetworkStatus[]>([]);
  const [query, setQuery] = useState('');
  const [network, setNetwork] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/assets/unified', {
        credentials: 'include',
        headers: { accept: 'application/json' }
      });
      if (!response.ok) {
        throw new Error(response.status === 401
          ? 'Sign in to view wallet asset discovery.'
          : 'Live asset observations are temporarily unavailable.');
      }
      const payload = await response.json();
      if (!payload?.success) throw new Error(payload?.message || 'Asset inventory is unavailable.');
      setAssets(Array.isArray(payload.observations) ? payload.observations : []);
      setNetworkStatuses(Array.isArray(payload.networks) ? payload.networks : []);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Asset inventory is unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const networkOptions = useMemo(
    () => [...new Set(assets.map((item) => item.network))].sort((a, b) => a.localeCompare(b)),
    [assets]
  );
  const visibleAssets = useMemo(() => assets.filter((item) => {
    const term = query.trim().toLowerCase();
    const matchesQuery = !term || [
      item.symbol, item.network, item.contractAddress || '', item.source
    ].some((value) => value.toLowerCase().includes(term));
    return matchesQuery && (network === 'all' || item.network === network);
  }).sort((a, b) =>
    a.symbol.localeCompare(b.symbol) ||
    a.network.localeCompare(b.network) ||
    String(a.contractAddress || '').localeCompare(String(b.contractAddress || ''))
  ), [assets, query, network]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Automatic discovery</p>
          <h2 className="mt-1 text-xl font-bold text-slate-900">Networks & token directory</h2>
          <p className="mt-1 text-sm text-slate-600">
            Assets observed on your connected wallet addresses, alphabetized by token symbol and network.
          </p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          {loading ? 'Refreshing…' : 'Refresh discovery'}
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
        <input value={query} onChange={(event) => setQuery(event.target.value)}
          placeholder="Search token, symbol, network or contract address"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900" />
        <select value={network} onChange={(event) => setNetwork(event.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900">
          <option value="all">All detected networks</option>
          {networkOptions.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>

      {loading && <p className="mt-4 text-sm text-slate-500">Loading authenticated wallet observations…</p>}
      {error && <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{error}</p>}
      {!loading && !error && visibleAssets.length === 0 &&
        <p className="mt-4 text-sm text-slate-500">No matching observations are available. A missing result is not proof of a zero balance.</p>}

      <div className="mt-3 divide-y divide-slate-100">
        {visibleAssets.map((asset) => (
          <div key={asset.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{asset.symbol}</p>
              <p className="truncate text-xs text-slate-500">
                {asset.network}{asset.contractAddress ? ' · ' + asset.contractAddress : ' · Native asset'}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-sm font-semibold tabular-nums text-slate-900">{asset.amount}</p>
              <p className="text-xs text-slate-500">{asset.source}</p>
            </div>
            <span className="w-fit rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
              {asset.evidence === 'RPC_READ_AT_BLOCK' || String(asset.evidence).includes('UTXO_AUDIT')
                ? 'On-chain observed' : 'Source-labelled'}
            </span>
          </div>
        ))}
      </div>

      {networkStatuses.length > 0 && <div className="mt-4 border-t border-slate-200 pt-3">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Network scan status</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {networkStatuses.map((item) => (
            <span key={item.network} className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-700">
              {item.network}: {item.status} · {item.observationCount} assets · {item.errors} scan errors
            </span>
          ))}
        </div>
      </div>}

      <p className="mt-4 text-xs leading-5 text-slate-500">
        This view displays assets actually discovered for connected addresses, not every token contract ever deployed.
        A global catalogue and manual add-to-watchlist action require trusted token registries and explicit network
        adapters. Unknown contracts must remain unverified until their identity and legitimacy are checked.
      </p>
    </section>
  );
}
