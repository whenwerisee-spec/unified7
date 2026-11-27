import React, { useEffect, useState } from 'react';
import { DealConfig, SovereignSecret, SecretCategory } from '../types';
import { 
  KeyRound, 
  Lock, 
  ShieldCheck, 
  Search, 
  AlertTriangle, 
  Clock, 
  X,
  } from 'lucide-react';

interface SecretsManagerViewProps {
  config: DealConfig;
  onCopy: (text: string, title: string) => void;
  onShowToast: (type: 'success' | 'info' | 'error', title: string, message?: string) => void;
  onNavigateToTab?: (tab: any) => void;
}

type SecretInventoryRecord = { name: string; source: string; isConfigured: boolean; lastRefreshedAt: string };

export const SecretsManagerView: React.FC<SecretsManagerViewProps> = ({ config }) => {
  // Read-only metadata from the authenticated server-side Secrets Manager.
  // Secret values are never requested or stored in browser state.
  const [inventory, setInventory] = useState<SecretInventoryRecord[]>([]);
  const [inventoryState, setInventoryState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/admin/secrets/inventory', {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
      signal: controller.signal
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('SECRETS_INVENTORY_UNAVAILABLE');
        const payload = await response.json();
        if (!payload?.success || !Array.isArray(payload.inventory)) throw new Error('INVALID_SECRETS_INVENTORY');
        setInventory(payload.inventory);
        setInventoryState('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setInventoryState('error');
      });
    return () => controller.abort();
  }, []);

  const getCategory = (name: string): SecretCategory => {
    if (/WALLET|HSM|SIGNER|ENCRYPTION|PIN|XPRV|JWT|HMAC/.test(name)) return 'HSM & Cryptographic Enclave';
    if (/WISE|STRIPE|COINBASE|KRAKEN|PLAID|FEDNOW|LYNX|INTERAC/.test(name)) return 'Banking & RTGS Rails';
    if (/MAIL|SMTP|TWILIO|SERVERLESS/.test(name)) return 'Serverless Email & Dispatch';
    if (/FINTRAC|DEALROOM/.test(name)) return 'Legal, Identity & Compliance';
    return 'Cloud & Infrastructure';
  };

  const secrets: SovereignSecret[] = inventory.map((item) => ({
    id: item.name,
    name: item.name.replace(/_/g, ' '),
    category: getCategory(item.name),
    value: item.isConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
    description: 'Server-side configuration metadata only. Secret values are never sent to the browser.',
    envVariable: item.name,
    environment: 'Production',
    lastRotated: item.lastRefreshedAt ? new Date(item.lastRefreshedAt).toLocaleString() : 'Not reported',
    rotationIntervalDays: 90,
    sensitivity: /PRIVATE_KEY|ENCRYPTION_KEY|HSM|PIN|XPRV|JWT_SECRET|HMAC/.test(item.name) ? 'Critical' : 'High'
  }));

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Filtered secrets
  const filteredSecrets = secrets.filter(sec => {
    const matchesCategory = selectedCategory === 'All' || sec.category === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchesSearch = 
      sec.name.toLowerCase().includes(q) ||
      sec.envVariable.toLowerCase().includes(q) ||
      sec.description.toLowerCase().includes(q) ||
      sec.category.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  // Calculate health metrics
  const criticalCount = secrets.filter(s => s.sensitivity === 'Critical').length;
  const hsmCount = secrets.filter(s => s.category === 'HSM & Cryptographic Enclave').length;

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-200">
      <div role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
        <strong>Server-side Secrets Manager · metadata-only access.</strong>
        <div className="mt-1">This view reads configured/missing status and source metadata. Secret values, key material, and masked prefixes are never returned to the browser.</div>
        {inventoryState === 'loading' && <div className="mt-2 text-xs text-slate-600">Loading protected inventory…</div>}
        {inventoryState === 'error' && <div className="mt-2 text-xs text-amber-800">Inventory unavailable. Sign in with an authorized administrator account and retry.</div>}
      </div>

      {/* Top Banner Ribbon */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-violet-100 text-violet-800 border border-violet-200">
              Module 10 / Security Infrastructure
            </span>
            <span className="text-xs text-slate-500">Zero-Trust Hardware &amp; API Enclave</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Secrets &amp; Key Enclave Manager
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Protected configuration inventory and source status for {config.projectName}
          </p>
        </div>

        <div className="text-xs font-semibold text-slate-600 rounded-lg border border-slate-200 px-3 py-2">
          Read-only · {inventory.filter(item => item.isConfigured).length} configured / {inventory.length} known
        </div>
      </div>

      {/* Security Health & Enclave Status Card */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Known Secret Entries</span>
            <KeyRound className="w-4 h-4 text-violet-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{secrets.length}</div>
          <div className="text-[11px] text-slate-500 font-semibold mt-0.5">Server-side metadata only</div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Cryptographic Entries</span>
            <Lock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700 mt-1">{hsmCount} Keys</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Configuration status only</div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Critical Sensitivity</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-700 mt-1">{criticalCount} Keys</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Automated Drift Protection</div>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Rotation Telemetry</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-700 mt-1">Not reported</div>
          <div className="text-[11px] text-slate-500 font-semibold mt-0.5">No rotation claim made</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, env variable, or category..."
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-violet-500 focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">
              Showing <strong>{filteredSecrets.length}</strong> of {secrets.length} secrets
            </span>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-white font-semibold shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Secrets List Container */}
      <div className="space-y-3">
        {filteredSecrets.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <KeyRound className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-900">No Secrets Match Filter</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              No secrets found matching query &ldquo;{searchQuery}&rdquo; in category &ldquo;{selectedCategory}&rdquo;.
            </p>
            <button
              onClick={() => { setSelectedCategory('All'); setSearchQuery(''); }}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          filteredSecrets.map((secret) => {
            return (
              <div
                key={secret.id}
                className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 shadow-sm transition-all space-y-3"
              >
                {/* Header row: Name, Category, Sensitivity */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-bold text-slate-900 text-sm sm:text-base">
                      {secret.name}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {secret.envVariable}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      secret.sensitivity === 'Critical' 
                        ? 'bg-rose-100 text-rose-800 border border-rose-200' 
                        : secret.sensitivity === 'High'
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : 'bg-blue-100 text-blue-800 border border-blue-200'
                    }`}>
                      {secret.sensitivity}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-violet-50 text-violet-700 border border-violet-200">
                      {secret.environment}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>Observed {secret.lastRotated}</span>
                    </span>
                    <span className="text-slate-300">&bull;</span>
                    <span>Rotation schedule not reported</span>
                  </div>
                </div>

                {/* Description */}
                <p className="text-xs text-slate-600 leading-relaxed">
                  {secret.description}
                </p>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`px-2.5 py-1 rounded-lg font-bold border ${secret.value === 'CONFIGURED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                      {secret.value}
                    </span>
                    <span className="text-slate-500">Source: {inventory.find(item => item.name === secret.envVariable)?.source || 'unknown'}</span>
                  </div>
                  <span className="text-[11px] text-slate-500">Value access disabled in this inventory view</span>
                </div>
              </div>
            );
          })
        )}
      </div>

    </div>
  );
};
