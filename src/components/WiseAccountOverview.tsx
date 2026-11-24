import React, { useState, useEffect, useCallback } from 'react';
import {
  Globe,
  RefreshCw,
  Plus,
  Check,
  ShieldCheck,
  Zap,
  Building2,
  DollarSign,
  Info,
  CreditCard,
  ArrowUpRight,
  Layers,
  ChevronRight,
  Clock,
  ExternalLink,
  Sliders,
  ArrowRight,
  Repeat,
  TrendingUp,
  Calculator
} from 'lucide-react';

export interface WiseBalanceAccount {
  balanceId?: number;
  currency: string;
  amount: number;
  type?: 'personal' | 'business' | string;
  profileId?: number;
  name?: string;
  account?: string;
  routing?: string;
  iban?: string;
  sortCode?: string;
  transit?: string;
  isPrimary?: boolean;
}

export interface WiseAccountOverviewProps {
  userName?: string;
  userEmail?: string;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onBalanceRefresh?: () => void;
  onAddTransaction?: (tx: any) => void;
}

const CURRENCY_FLAGS: Record<string, { flag: string; countryName: string }> = {
  USD: { flag: '🇺🇸', countryName: 'United States Dollar' },
  CAD: { flag: '🇨🇦', countryName: 'Canadian Dollar' },
  EUR: { flag: '🇪🇺', countryName: 'Euro Currency Zone' },
  GBP: { flag: '🇬🇧', countryName: 'British Pound Sterling' },
  AUD: { flag: '🇦🇺', countryName: 'Australian Dollar' },
  JPY: { flag: '🇯🇵', countryName: 'Japanese Yen' },
  CHF: { flag: '🇨🇭', countryName: 'Swiss Franc' },
  SGD: { flag: '🇸🇬', countryName: 'Singapore Dollar' },
  NZD: { flag: '🇳🇿', countryName: 'New Zealand Dollar' },
  HKD: { flag: '🇭🇰', countryName: 'Hong Kong Dollar' },
  MXN: { flag: '🇲🇽', countryName: 'Mexican Peso' },
  BRL: { flag: '🇧🇷', countryName: 'Brazilian Real' }
};

export default function WiseAccountOverview({
  userName = 'Marcel laframboise',
  userEmail = 'mlaframboisemm@gmail.com',
  showToast,
  onBalanceRefresh
}: WiseAccountOverviewProps) {
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);


  const [overviewData, setOverviewData] = useState<{
    profileName: string;
    businessName: string;
    profileId: number;
    accountNumber: string;
    routingNumber: string;
    bankName: string;
    cadBalance: number;
    usdBalance: number;
    totalUSD: number | null;
    cadToUsdRate: number | null;
    balances: WiseBalanceAccount[];
    fetchedAt: string;
    source: string;
  }>({
    profileName: '',
    businessName: '',
    profileId: 0,
    accountNumber: '',
    routingNumber: '',
    bankName: '',
    cadBalance: 0,
    usdBalance: 0,
    totalUSD: null,
    cadToUsdRate: null,
    balances: [],
    fetchedAt: '',
    source: 'unavailable'
  });

  // Modal State for creating new currency balance node
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [newCurrency, setNewCurrency] = useState<string>('EUR');
  const [newType, setNewType] = useState<string>('STANDARD');
  const [isCreating, setIsCreating] = useState<boolean>(false);

  const fetchLiveBalances = useCallback(async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    try {
      const token = sessionStorage.getItem('cb_auth_jwt_token') || localStorage.getItem('cb_auth_jwt_token');
      const res = await fetch('/api/wise/balances', {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        signal: AbortSignal.timeout(6000)
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.success === true && data.source === 'wise_live') {
          setOverviewData({
            profileName: typeof data.profileName === 'string' ? data.profileName : '',
            businessName: typeof data.businessName === 'string' ? data.businessName : '',
            profileId: Number(data.profileIds?.[0] || data.profileId || 0),
            accountNumber: typeof data.accountNumber === 'string' ? data.accountNumber : '',
            routingNumber: typeof data.routingNumber === 'string' ? data.routingNumber : '',
            bankName: typeof data.bankName === 'string' ? data.bankName : '',
            cadBalance: Number.isFinite(Number(data.cadBalance)) ? Number(data.cadBalance) : 0,
            usdBalance: Number.isFinite(Number(data.usdBalance)) ? Number(data.usdBalance) : 0,
            totalUSD: typeof data.totalUSD === 'number' && Number.isFinite(data.totalUSD) ? data.totalUSD : null,
            cadToUsdRate: typeof data.cadToUsdRate === 'number' && Number.isFinite(data.cadToUsdRate) ? data.cadToUsdRate : null,
            balances: Array.isArray(data.balances) ? data.balances : [],
            fetchedAt: typeof data.fetchedAt === 'string' ? data.fetchedAt : new Date().toISOString(),
            source: 'wise_live'
          });

          if (isManual) {
            showToast?.('Wise provider balances synchronized.', 'success');
          }
        } else {
          setOverviewData(prev => ({ ...prev, source: 'unavailable', balances: [], totalUSD: null, fetchedAt: '' }));
          if (isManual) showToast?.('Wise did not return verified account balances.', 'error');
        }
      }
    } catch (err: any) {
      setOverviewData(prev => ({ ...prev, source: 'unavailable', balances: [], totalUSD: null, fetchedAt: '' }));
      if (isManual) {
        showToast?.('Wise live gateway currently unavailable; no balance is being displayed as live.', 'info');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
      onBalanceRefresh?.();
    }
  }, [showToast, onBalanceRefresh]);

  useEffect(() => {
    fetchLiveBalances(false);
  }, [fetchLiveBalances]);



  const handleCreateCurrencyBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const token = sessionStorage.getItem('cb_auth_jwt_token') || localStorage.getItem('cb_auth_jwt_token');
      const res = await fetch('/api/wise/balances/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          profileId: overviewData.profileId,
          currency: newCurrency,
          type: newType
        })
      });
      const data = await res.json();
      if (data.success || data.balanceId || data.id) {
        showToast?.(`Successfully created ${newCurrency} ${newType} balance account on Wise profile!`, 'success');
        setShowCreateModal(false);
        fetchLiveBalances(true);
      } else {
        showToast?.(data.error || 'Failed to create currency balance on Wise', 'error');
      }
    } catch (err: any) {
      showToast?.('Error creating currency account: ' + err.message, 'error');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-6">
      {/* Header & Connectivity Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2 flex-wrap">
                Wise Account Overview
                {overviewData.source === 'wise_live' ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    <ShieldCheck className="h-3 w-3 text-emerald-600" />
                    Provider response received
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold bg-amber-50 text-amber-700 px-2.5 py-0.5 rounded-full border border-amber-200">
                    Provider data unavailable
                  </span>
                )}

                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full border border-slate-200">
                  Authenticated API polling
                </span>
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Provider-reported multi-currency balances. Account identifiers are shown only when returned by Wise.{' '}
                <span className="font-semibold text-slate-800">{overviewData.businessName || 'Provider profile not returned'}</span> (Profile #{overviewData.profileId || 'Unavailable'})
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchLiveBalances(true)}
            disabled={isRefreshing || isLoading}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Syncing...' : 'Sync Live Balances'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl border border-indigo-200 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Currency</span>
          </button>
        </div>
      </div>

      {/* Key Metric Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-slate-900 text-white rounded-2xl shadow-md border border-slate-800 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-3 opacity-10">
            <DollarSign className="h-16 w-16" />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase font-bold text-emerald-400 tracking-wider">
              Wise USD Valuation
            </span>
            <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" title="Provider response status"></span>
          </div>
          <div className="text-2xl font-black font-mono mt-1 text-white">
            ${overviewData.totalUSD === null ? 'Unavailable' : overviewData.totalUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-300 font-medium mt-1 flex items-center gap-1">
            <span>USD Equivalent across all balances</span>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
          <span className="text-[10px] font-mono uppercase font-bold text-slate-500 tracking-wider">
            Provider-Reported Balance Accounts
          </span>
          <div className="text-2xl font-black font-mono text-slate-900 mt-1">
            {overviewData.balances.length} Currencies
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1 truncate">
            {overviewData.balances.map(b => b.currency).join(', ')}
          </div>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
          <span className="text-[10px] font-mono uppercase font-bold text-slate-500 tracking-wider">
            Wise Account Details
          </span>
          <div className="text-sm font-extrabold font-mono text-slate-900 mt-1 flex items-center gap-1">
            <span>#{overviewData.accountNumber || 'Not returned by Wise'}</span>

          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1">
            Routing: <span className="font-mono font-bold text-slate-700">{overviewData.routingNumber || 'Not returned by Wise'}</span> (Wise US Inc)
          </div>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl">
          <span className="text-[10px] font-mono uppercase font-bold text-slate-500 tracking-wider">
            Wise Authorized Profile
          </span>
          <div className="text-sm font-extrabold text-slate-900 mt-1 capitalize truncate">
            {overviewData.businessName}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-1 font-mono">
            Profile ID: <span className="font-bold text-slate-700">{overviewData.profileId || 'Not returned'}</span>
          </div>
        </div>
      </div>

      <div className="p-3 bg-slate-900 text-white rounded-2xl border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-mono text-[11px]">Wise provider API polling · WebSocket streaming is disabled until authenticated session support is available.</span>
        <span className="text-[10px] text-slate-400 font-mono">Last provider response: {overviewData.fetchedAt ? new Date(overviewData.fetchedAt).toLocaleString() : 'Not verified'}</span>
      </div>

      <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900">
        <strong>Wise currency conversion is not enabled.</strong> The authenticated live quote and execution adapter is not connected. No estimated exchange rate, fee, transfer, or converted balance is presented as executable.
      </div>

      {/* Live Balances Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-indigo-500" />
            Live Currency Balances ({overviewData.balances.length})
          </h3>
          <span className="text-[10px] text-slate-400 font-mono">
            Last Provider Response: {overviewData.fetchedAt ? new Date(overviewData.fetchedAt).toLocaleTimeString() : 'Not verified'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-3">
          {overviewData.balances.map((b, idx) => {
            const flagMeta = CURRENCY_FLAGS[b.currency] || { flag: '🌐', countryName: `${b.currency} Balance` };
            const isUsd = b.currency === 'USD';

            return (
              <div
                key={`${b.profileId || 'profile'}_${b.balanceId || b.currency}_${idx}`}
                className={`p-4 rounded-2xl border transition-all ${
                  isUsd
                    ? 'bg-slate-900 text-white border-slate-800 shadow-sm'
                    : 'bg-slate-50/80 text-slate-800 border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl" role="img" aria-label={b.currency}>
                      {flagMeta.flag}
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-extrabold font-mono ${isUsd ? 'text-white' : 'text-slate-900'}`}>
                          {b.currency}
                        </span>
                        <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-bold uppercase ${
                          isUsd ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {b.type || 'Business'}
                        </span>

                      </div>
                      <span className={`text-[10px] font-medium block truncate ${isUsd ? 'text-slate-300' : 'text-slate-500'}`}>
                        {flagMeta.countryName}
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className={`text-lg font-black font-mono ${isUsd ? 'text-emerald-400' : 'text-slate-900'}`}>
                      ${b.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <span className={`text-[9px] font-mono block ${isUsd ? 'text-slate-400' : 'text-slate-500'}`}>
                      {b.currency}
                    </span>
                  </div>
                </div>

                <div className={`mt-3 pt-2.5 border-t text-[11px] ${isUsd ? 'border-slate-800 text-slate-400' : 'border-slate-200/80 text-slate-500'}`}>
                  Wise account coordinates are not returned by the authenticated balance endpoint.
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Creation Modal for New Wise Currency Account */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <Plus className="h-4 w-4 text-indigo-600" />
                Add Wise Currency Balance Node
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateCurrencyBalance} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Select Currency
                </label>
                <select
                  value={newCurrency}
                  onChange={e => setNewCurrency(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="EUR">EUR - Euro (IBAN Clearing)</option>
                  <option value="GBP">GBP - British Pound Sterling</option>
                  <option value="AUD">AUD - Australian Dollar</option>
                  <option value="JPY">JPY - Japanese Yen</option>
                  <option value="CHF">CHF - Swiss Franc</option>
                  <option value="SGD">SGD - Singapore Dollar</option>
                  <option value="CAD">CAD - Canadian Dollar</option>
                  <option value="USD">USD - United States Dollar</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Balance Account Type
                </label>
                <select
                  value={newType}
                  onChange={e => setNewType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="STANDARD">STANDARD - Daily Liquidity & Card Source</option>
                  <option value="SAVINGS">SAVINGS - Yield & Reserve Vault Node</option>
                </select>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2">
                <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  This triggers a live POST call to Wise API (<code>/v4/profiles/{overviewData.profileId}/balances</code>) using <code>WISE_API_TOKEN</code>.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isCreating ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{isCreating ? 'Provisioning...' : 'Provision Balance Node'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
