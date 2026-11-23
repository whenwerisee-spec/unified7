import React, { useEffect, useState } from 'react';
import { Shield, Server, Activity, Lock, RefreshCw, Radio, Database, AlertTriangle } from 'lucide-react';

interface GatewayHealth {
  gateway: string;
  category: string;
  endpoint: string | null;
  status: string;
  authenticated?: boolean;
  evidence?: unknown;
}

interface BitcoinRpcState {
  connected: boolean;
  chain?: string;
  blocks?: number;
  verificationprogress?: number;
  error?: string;
}

export function DeploymentDashboard() {
  const [loading, setLoading] = useState(false);
  const [maintenance, setMaintenance] = useState<{ enabled: boolean; reason: string } | null>(null);
  const [bitcoinRpc, setBitcoinRpc] = useState<BitcoinRpcState | null>(null);
  const [gateways, setGateways] = useState<GatewayHealth[]>([]);

  const fetchTelemetry = async () => {
    setLoading(true);
    try {
      const [gRes, mRes, bRes] = await Promise.allSettled([
        fetch('/api/gateways/health').then(async r => { if (!r.ok) throw new Error('Gateway health request failed'); return r.json(); }),
        fetch('/api/admin/maintenance').then(async r => { if (!r.ok) throw new Error('Maintenance status request failed'); return r.json(); }),
        fetch('/api/bitcoin-rpc/info').then(async r => { if (!r.ok) throw new Error('Bitcoin RPC status request failed'); return r.json(); })
      ]);

      setGateways(gRes.status === 'fulfilled' && Array.isArray(gRes.value?.gateways) ? gRes.value.gateways : []);
      setMaintenance(mRes.status === 'fulfilled' && mRes.value?.success
        ? { enabled: !!mRes.value.enabled, reason: mRes.value.reason || 'No reason supplied' }
        : null);
      setBitcoinRpc(bRes.status === 'fulfilled' && typeof bRes.value?.connected === 'boolean' ? bRes.value : null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchTelemetry(); }, []);

  const verifiedGatewayCount = gateways.filter(g =>
    ['API_REACHABLE', 'AUTHENTICATED', 'CAPABILITY_VERIFIED', 'CONNECTED_RECONCILED'].includes(String(g.status).toUpperCase())
    && g.authenticated === true
  ).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10 font-sans">
      <div className="max-w-7xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <div className="flex items-center gap-3"><Shield className="w-8 h-8 text-emerald-400" /><h1 className="text-2xl md:text-3xl font-bold tracking-tight">Unified Gateway Deployment Dashboard</h1></div>
            <p className="text-slate-400 mt-1">Repository: <span className="text-slate-200 font-mono">whenwerisee-spec/unified7</span></p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={fetchTelemetry} disabled={loading} className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-sm font-medium transition border border-slate-700">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh Evidence
            </button>
            <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-950/50 border border-amber-800/60 text-amber-300 rounded-lg text-sm font-medium"><AlertTriangle className="w-4 h-4 text-amber-400" />Live status not verified</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 shadow-lg">
            <div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-400">Maintenance Mode</span><Lock className="w-5 h-5 text-indigo-400" /></div>
            <div className="mt-3 text-lg font-semibold">{maintenance ? (maintenance.enabled ? 'Active (Restricted)' : 'Inactive (Reported)') : 'Not verified'}</div>
            <p className="text-xs text-slate-500 mt-2">{maintenance?.reason || 'No authenticated maintenance-status result received.'}</p>
          </div>
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 shadow-lg">
            <div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-400">Verified Provider Connections</span><Server className="w-5 h-5 text-amber-400" /></div>
            <div className="mt-3 text-2xl font-bold text-slate-100">{verifiedGatewayCount}</div>
            <p className="text-xs text-slate-500 mt-2">Authenticated provider checks only; configured records are not counted as connected.</p>
          </div>
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 shadow-lg">
            <div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-400">Bitcoin JSON-RPC</span><Activity className="w-5 h-5 text-amber-400" /></div>
            <div className="mt-3 text-lg font-semibold text-slate-200">{bitcoinRpc?.connected ? <span className="text-emerald-400">Connected ({bitcoinRpc.blocks ?? 0} blocks)</span> : 'Not verified'}</div>
            <p className="text-xs text-slate-500 mt-2">{bitcoinRpc?.error || 'No confirmed Bitcoin RPC health result received.'}</p>
          </div>
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 shadow-lg">
            <div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-400">Physical Hardware Attestation</span><Radio className="w-5 h-5 text-amber-400" /></div>
            <div className="mt-3 text-lg font-semibold text-amber-300">Not configured / not verified</div>
            <p className="text-xs text-slate-500 mt-2">No authenticated hardware-attestation source is connected to this dashboard.</p>
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
          <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between"><h2 className="text-lg font-semibold text-slate-200">Provider Records</h2><span className="text-xs text-slate-400 font-mono">{gateways.length} records returned</span></div>
          {gateways.length === 0 ? (
            <div className="p-8 text-center text-slate-300">No provider health records returned. This does not prove providers are offline; it means no evidence is available here.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead><tr className="bg-slate-950/60 text-slate-400 text-xs font-semibold uppercase tracking-wider border-b border-slate-800"><th className="px-6 py-3">Provider / Gateway</th><th className="px-6 py-3">Category</th><th className="px-6 py-3">Endpoint</th><th className="px-6 py-3">Status</th></tr></thead>
                <tbody className="divide-y divide-slate-800/60 text-sm">
                  {gateways.map((g, idx) => (
                    <tr key={g.gateway || idx} className="hover:bg-slate-800/30 transition">
                      <td className="px-6 py-4 font-medium text-slate-200 capitalize">{g.gateway}</td>
                      <td className="px-6 py-4 text-slate-400 font-mono text-xs uppercase">{g.category}</td>
                      <td className="px-6 py-4 text-slate-400 font-mono text-xs">{g.endpoint || 'Not supplied'}</td>
                      <td className="px-6 py-4 text-amber-300 font-mono text-xs">{g.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 shadow-lg">
          <div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-400">Database & Encryption Health</span><Database className="w-5 h-5 text-amber-400" /></div>
          <div className="mt-3 text-lg font-semibold text-amber-300">Not verified by this dashboard</div>
          <p className="text-xs text-slate-500 mt-2">Database durability, encryption-at-rest, and backup integrity require direct server-side checks; no success state is inferred from a UI label.</p>
        </div>
      </div>
    </div>
  );
}

export default DeploymentDashboard;
