import React, { useEffect, useMemo, useState } from 'react';
import { DealConfig } from '../types';
import { SECRET_CATALOG } from '../data/secret-catalog';
import { AlertTriangle, CheckCircle2, CircleHelp, KeyRound, Lock, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';

interface SecretsManagerViewProps {
  config: DealConfig;
  onCopy: (text: string, title: string) => void;
  onShowToast: (type: 'success' | 'info' | 'error', title: string, message?: string) => void;
  onNavigateToTab?: (tab: any) => void;
}

interface ServerSecretMetadata {
  name: string;
  source: string;
  configured: boolean;
}

type InventoryStatus = 'loading' | 'connected' | 'owner_unbound' | 'unauthorized' | 'forbidden' | 'unavailable';

const sourceLabel = (source?: string): string => {
  switch (source) {
    case 'gcp_secret_manager': return 'Google Cloud Secret Manager';
    case 'environment': return 'Server environment';
    case 'in_memory_override': return 'Process memory only';
    case 'missing': return 'Not configured';
    default: return 'Not verified';
  }
};

export const SecretsManagerView: React.FC<SecretsManagerViewProps> = ({ config }) => {
  const [inventory, setInventory] = useState<Record<string, ServerSecretMetadata>>({});
  const [status, setStatus] = useState<InventoryStatus>('loading');
  const [configuredCount, setConfiguredCount] = useState(0);
  const [serverTotal, setServerTotal] = useState(0);
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const loadInventory = async () => {
      setStatus('loading');
      try {
        const response = await fetch('/api/secrets/inventory', {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' }
        });
        const payload = await response.json().catch(() => ({}));
        if (cancelled) return;

        if (!response.ok) {
          if (payload?.error === 'SECRETS_OWNER_BINDING_NOT_CONFIGURED') setStatus('owner_unbound');
          else if (response.status === 401) setStatus('unauthorized');
          else if (response.status === 403) setStatus('forbidden');
          else setStatus('unavailable');
          return;
        }

        const next: Record<string, ServerSecretMetadata> = {};
        for (const item of (Array.isArray(payload?.secrets) ? payload.secrets : [])) {
          if (item && typeof item.name === 'string') {
            next[item.name] = {
              name: item.name,
              source: String(item.source || 'missing'),
              configured: Boolean(item.configured)
            };
          }
        }
        setInventory(next);
        setConfiguredCount(Number(payload?.configuredCount) || 0);
        setServerTotal(Number(payload?.totalCount) || 0);
        setStatus('connected');
      } catch {
        if (!cancelled) setStatus('unavailable');
      }
    };

    void loadInventory();
    return () => { cancelled = true; };
  }, [refreshNonce]);

  const groupedCatalog = useMemo(() => {
    const groups: Record<string, typeof SECRET_CATALOG[number][]> = {};
    for (const item of SECRET_CATALOG) {
      (groups[item.category] ||= []).push(item);
    }
    return groups;
  }, []);

  const statusMessage = (() => {
    switch (status) {
      case 'loading': return 'Checking the authenticated server-side inventory…';
      case 'connected': return 'Connected. Only configuration metadata is returned; secret values stay on the server.';
      case 'owner_unbound': return 'Owner identity binding is not configured on the server. No secret metadata or values were returned.';
      case 'unauthorized': return 'Sign in with the owner account to inspect secret configuration metadata.';
      case 'forbidden': return 'This signed-in account is not authorized to inspect the secrets inventory.';
      default: return 'The server-side secrets inventory is unavailable. Configuration status is not verified.';
    }
  })();

  const StatusIcon = status === 'connected' ? CheckCircle2 :
    status === 'loading' ? RefreshCw :
    status === 'owner_unbound' || status === 'unavailable' ? AlertTriangle :
    status === 'unauthorized' || status === 'forbidden' ? XCircle : CircleHelp;

  const total = status === 'connected' ? serverTotal : SECRET_CATALOG.length;

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-violet-100 text-violet-800 border border-violet-200">
              Module 10 / Security Infrastructure
            </span>
            <span className="text-xs text-slate-500">Server-side secret metadata</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Secrets &amp; Key Enclave Manager
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Configuration inventory for {config.projectName}. Secret values are never sent to this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRefreshNonce((value) => value + 1)}
          disabled={status === 'loading'}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${status === 'loading' ? 'animate-spin' : ''}`} />
          Refresh inventory
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <StatusIcon className={`w-5 h-5 ${status === 'connected' ? 'text-emerald-600' : status === 'loading' ? 'text-slate-500' : 'text-amber-600'}`} />
          <strong className="text-sm text-slate-900">Server inventory status</strong>
        </div>
        <p className="text-sm text-slate-700">{statusMessage}</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-xs text-slate-500">Expected keys</div>
            <div className="text-xl font-bold text-slate-900">{total}</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-xs text-slate-500">Configured</div>
            <div className="text-xl font-bold text-slate-900">{status === 'connected' ? configuredCount : '—'}</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 col-span-2 sm:col-span-1">
            <div className="text-xs text-slate-500">Missing</div>
            <div className="text-xl font-bold text-slate-900">{status === 'connected' ? Math.max(0, serverTotal - configuredCount) : '—'}</div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <div className="flex items-start gap-2">
          <Lock className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            <strong>Values are deliberately not revealable here.</strong>
            <p className="mt-1">This page reports whether a key is available and which server-side source supplied it. It does not expose, copy, export, rotate, import or delete credentials. “Process memory only” is not durable secret storage.</p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {Object.entries(groupedCatalog).map(([category, items]) => (
          <section key={category} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
              <KeyRound className="w-4 h-4 text-violet-600" />
              <h2 className="text-sm font-bold text-slate-900">{category}</h2>
              <span className="ml-auto text-xs text-slate-500">{items.length} keys</span>
            </div>
            <div className="divide-y divide-slate-100">
              {items.map((item) => {
                const serverItem = inventory[item.name];
                const verified = status === 'connected' && Boolean(serverItem);
                const configured = verified && serverItem.configured;
                return (
                  <div key={item.name} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="font-mono text-xs font-semibold text-slate-900 break-all">{item.name}</div>
                      <div className="text-xs text-slate-500 mt-1">{item.description}</div>
                    </div>
                    <div className="flex items-center gap-2 sm:justify-end sm:min-w-[230px]">
                      {verified ? (
                        configured ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-slate-400" />
                      ) : <CircleHelp className="w-4 h-4 text-amber-600" />}
                      <span className={`text-xs font-semibold ${verified ? (configured ? 'text-emerald-700' : 'text-slate-500') : 'text-amber-700'}`}>
                        {verified ? (configured ? 'Configured' : 'Missing') : 'Not verified'}
                      </span>
                      <span className="text-[11px] text-slate-500 sm:text-right">
                        {verified ? sourceLabel(serverItem.source) : 'Server status unavailable'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <div className="text-xs text-slate-500 flex items-start gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <p>Configuration presence is not proof that a provider accepts the credential, that an account is connected, or that a financial rail is operational. Provider verification remains a separate health check.</p>
      </div>
    </div>
  );
};
