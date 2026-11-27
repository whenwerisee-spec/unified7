import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DealConfig } from '../types';
import { KeyRound, RefreshCw, Search, ShieldCheck, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

interface SecretsManagerViewProps {
  config: DealConfig;
  onCopy: (text: string, title: string) => void;
  onShowToast: (type: 'success' | 'info' | 'error', title: string, message?: string) => void;
  onNavigateToTab?: (tab: any) => void;
}

interface SecretInventoryItem {
  name: string;
  source: 'gcp_secret_manager' | 'in_memory_override' | 'environment' | 'missing';
  configured: boolean;
  lastRefreshedAt?: string;
}

interface SecretInventoryResponse {
  success: boolean;
  secrets?: SecretInventoryItem[];
  timestamp?: string;
  error?: string;
  message?: string;
}

type SecretCategory =
  | 'Banking & RTGS Rails'
  | 'HSM & Cryptographic Enclave'
  | 'Serverless Email & Dispatch'
  | 'Cloud & Infrastructure'
  | 'Legal, Identity & Compliance';

function categoryForSecret(name: string): SecretCategory {
  if (/MAIL|SMTP|EMAIL/i.test(name)) return 'Serverless Email & Dispatch';
  if (/ENCRYPTION|JWT|WALLET|HSM|TAPROOT|NITRO/i.test(name)) return 'HSM & Cryptographic Enclave';
  if (/RUNNER|RPC|GOOGLE|GCP/i.test(name)) return 'Cloud & Infrastructure';
  if (/FINTRAC|DEALROOM|TWILIO/i.test(name)) return 'Legal, Identity & Compliance';
  return 'Banking & RTGS Rails';
}

function sourceLabel(source: SecretInventoryItem['source']): string {
  switch (source) {
    case 'gcp_secret_manager': return 'Google Secret Manager';
    case 'in_memory_override': return 'Process memory only';
    case 'environment': return 'Runtime environment';
    default: return 'Not configured';
  }
}

export const SecretsManagerView: React.FC<SecretsManagerViewProps> = ({ config }) => {
  const [secrets, setSecrets] = useState<SecretInventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checkedAt, setCheckedAt] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/secrets/inventory', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' }
      });
      const payload = await response.json() as SecretInventoryResponse;
      if (!response.ok || !payload.success || !Array.isArray(payload.secrets)) {
        if (response.status === 401) {
          throw new Error('Your session is not authenticated. Sign in again to view secret metadata.');
        }
        if (response.status === 403) {
          throw new Error(payload.message || 'Administrator access and an MFA-verified session are required.');
        }
        throw new Error(payload.message || payload.error || 'The server did not return a valid secrets inventory.');
      }
      setSecrets(payload.secrets);
      setCheckedAt(payload.timestamp || new Date().toISOString());
    } catch (err) {
      setSecrets([]);
      setError(err instanceof Error ? err.message : 'Unable to load secret metadata.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const categories = [
    'All',
    'Banking & RTGS Rails',
    'HSM & Cryptographic Enclave',
    'Serverless Email & Dispatch',
    'Cloud & Infrastructure',
    'Legal, Identity & Compliance'
  ];

  const filteredSecrets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return secrets.filter((secret) => {
      const category = categoryForSecret(secret.name);
      const matchesCategory = selectedCategory === 'All' || category === selectedCategory;
      return matchesCategory && (!query || secret.name.toLowerCase().includes(query) || category.toLowerCase().includes(query));
    });
  }, [secrets, searchQuery, selectedCategory]);

  const configuredCount = secrets.filter((secret) => secret.configured).length;
  const missingCount = secrets.length - configuredCount;

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-200">
      <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
        <strong>Live, metadata-only inventory.</strong>
        <div className="mt-1">This page reads the server-side Secrets Manager registry. Secret values and partial value previews are never returned to the browser. Configure credentials through the approved server environment or Google Secret Manager; process-memory overrides are temporary and do not survive a restart.</div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-violet-800">
            <ShieldCheck className="h-3.5 w-3.5" /> Module 10 / Security Infrastructure
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight text-slate-900">Secrets &amp; Key Enclave Manager</h1>
          <p className="mt-1 text-sm text-slate-600">Credential configuration status for {config.projectName}</p>
        </div>
        <button
          type="button"
          onClick={() => void loadInventory()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh inventory
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div><strong>Inventory unavailable</strong><div className="mt-1">{error}</div></div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500"><KeyRound className="h-4 w-4" /> Registered keys</div>
          <div className="mt-1 text-2xl font-black text-slate-900">{loading ? '—' : secrets.length}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Configured</div>
          <div className="mt-1 text-2xl font-black text-emerald-700">{loading ? '—' : configuredCount}</div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500"><XCircle className="h-4 w-4 text-amber-600" /> Missing</div>
          <div className="mt-1 text-2xl font-black text-amber-700">{loading ? '—' : missingCount}</div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search registered key names..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>
          <span className="text-xs text-slate-500">Showing {filteredSecrets.length} of {secrets.length} registered keys</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${selectedCategory === category ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {!loading && !error && filteredSecrets.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No registered keys match this filter.</div>
        )}
        {filteredSecrets.map((secret) => (
          <div key={secret.name} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="break-all font-mono text-sm font-bold text-slate-900">{secret.name}</div>
              <div className="mt-1 text-xs text-slate-500">{categoryForSecret(secret.name)}</div>
              {secret.lastRefreshedAt && <div className="mt-1 text-[11px] text-slate-400">Last loaded: {new Date(secret.lastRefreshedAt).toLocaleString()}</div>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${secret.configured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {secret.configured ? 'Configured' : 'Missing'}
              </span>
              <span className="text-right text-xs text-slate-500">{sourceLabel(secret.source)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="text-xs text-slate-500">
        {checkedAt ? `Last inventory check: ${new Date(checkedAt).toLocaleString()}` : 'Inventory has not yet been checked.'}
      </div>
    </div>
  );
};
