import React, { useState, useEffect } from 'react';
import { ActiveConnectionTelemetry } from '../lib/live-connection-logger';
import { RefreshCw, Activity, Search, Landmark, ShieldCheck } from 'lucide-react';

interface ConnectionsTelemetryHubProps {
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export default function ConnectionsTelemetryHub({ showToast }: ConnectionsTelemetryHubProps) {
  const [telemetryList, setTelemetryList] = useState<ActiveConnectionTelemetry[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');

  const fetchLiveBackendAudit = async () => {
    setIsRefreshing(true);
    try {
      const token = sessionStorage.getItem('cb_auth_jwt_token') || localStorage.getItem('cb_auth_jwt_token');
      const res = await fetch('/api/sovereign/connections/audit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) {
        setTelemetryList([]);
        showToast('Gateway evidence is unavailable. No simulated connections are displayed.', 'error');
        return;
      }
      const data = await res.json();
      if (data.success && Array.isArray(data.telemetry)) {
        setTelemetryList(data.telemetry);
        showToast('Backend gateway records loaded. Provider connectivity still requires independent evidence.', 'info');
      } else {
        setTelemetryList([]);
        showToast('The backend returned no verifiable gateway telemetry.', 'info');
      }
    } catch {
      setTelemetryList([]);
      showToast('Backend audit unavailable. No simulated fallback data was added.', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => { fetchLiveBackendAudit(); }, []);

  const filteredGateways = telemetryList.filter(g => {
    const matchesSearch = searchFilter === '' ||
      g.gatewayName.toLowerCase().includes(searchFilter.toLowerCase()) ||
      g.details.toLowerCase().includes(searchFilter.toLowerCase()) ||
      g.connectionType.toLowerCase().includes(searchFilter.toLowerCase());
    const matchesStatus = selectedStatusFilter === 'ALL' || g.status === selectedStatusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 border border-blue-500/30 rounded-3xl p-6 sm:p-8 text-white shadow-2xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-1 bg-blue-500/20 text-blue-300 border border-blue-500/30 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-blue-400" /> Connection Evidence Center
              </span>
              <span className="px-3 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-full text-xs font-bold uppercase">
                {telemetryList.length} Records Returned
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Provider Connectivity & Evidence</h1>
            <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
              Only backend-returned records are shown. A provider is not considered connected, authenticated, or reconciled unless a real provider probe or settlement confirmation supplies evidence.
            </p>
          </div>
          <button type="button" onClick={fetchLiveBackendAudit} disabled={isRefreshing}
            className="px-5 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-xs rounded-xl shadow-lg flex items-center gap-2 cursor-pointer transition-all active:scale-[0.99] shrink-0">
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} /><span>Refresh Evidence</span>
          </button>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input type="text" value={searchFilter} onChange={e => setSearchFilter(e.target.value)}
            placeholder="Search provider, symbol, or capability..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 font-mono" />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {['ALL', 'NOT_VERIFIED', 'NOT_CONFIGURED', 'AUTHENTICATED', 'CAPABILITY_VERIFIED', 'DEGRADED'].map(st => (
            <button key={st} onClick={() => setSelectedStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-[10px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                selectedStatusFilter === st ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-950 text-slate-400 hover:bg-slate-800 border border-slate-800'
              }`}>{st.replace(/_/g, ' ')}</button>
          ))}
        </div>
      </div>

      {filteredGateways.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-300">
          <ShieldCheck className="w-6 h-6 mx-auto mb-3 text-amber-400" />
          <p className="font-semibold">No verified gateway evidence available</p>
          <p className="text-xs text-slate-400 mt-2">This is not proof that a provider is offline. It means this dashboard has not received a verifiable health result.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredGateways.map(gate => (
            <div key={gate.gatewayId} className="bg-slate-900 border border-slate-800 hover:border-blue-500/40 rounded-2xl p-5 text-white shadow-xl space-y-3 transition-all">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/30">{gate.connectionType}</span>
                <span className="text-[10px] font-extrabold text-amber-300 uppercase tracking-wider font-mono">{gate.status}</span>
              </div>
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2"><Landmark className="h-4 w-4 text-blue-400 shrink-0" /><span>{gate.gatewayName}</span></h3>
              <p className="text-xs text-slate-300 leading-relaxed font-mono">{gate.details}</p>
              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>Latency: <strong className="text-slate-300">{typeof gate.latencyMs === 'number' ? `${gate.latencyMs}ms` : 'Not reported'}</strong></span>
                <span>Heartbeat: {gate.lastHeartbeat ? new Date(gate.lastHeartbeat).toLocaleTimeString() : 'Not reported'}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
