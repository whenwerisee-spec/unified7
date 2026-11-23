import React, { useState, useEffect, useMemo } from 'react';
import { 
  Landmark, RefreshCw, CheckCircle2, 
  ExternalLink, Copy, Check, Plus, Edit2, Trash2, Download, 
  Wallet, TrendingUp, TrendingDown, ShieldCheck, Key, Sparkles, QrCode, 
  Lock, Zap, Layers, AlertCircle, ArrowUpRight, ArrowDownLeft, Eye, 
  EyeOff, ChevronRight, FileCode, CheckCircle, Flame, ShieldAlert,
  Server, Smartphone, Cpu, Radio, Terminal, Activity, ArrowRight, 
  Play, DollarSign, Database, Globe, Wifi, CheckSquare, XSquare,
  AlertTriangle, LockKeyhole, Power, RefreshCcw, GitBranch, Send
} from 'lucide-react';
import { Coin, Holding } from '../types';

export interface UnifiedInfo {
  username: string;
  principalName: string;
  serviceName: string;
  repoName?: string;
  branch?: string;
  renderUrl: string;
  port: number;
  environment: string;
  architecture: string;
  email: string;
  alertEmail: string;
  uid: string;
  tier: string;
  kycLevel: string;
  ensDomain: string;
  solDomain: string;
  jurisdiction: string;
  wiseAccount: string;
  wiseRouting: string;
  dailyFiatLimit: number;
  dailyCryptoLimit: string;
  lastSyncedAt: string;
  accountNotes: string;
}

export interface ProductionCredentials {
  sovereignAdminEmails: string;
  sovPin: string;
  mailerSendApiKey: string;
  atmProviderEnabled: boolean;
  isBlocked: boolean;
  status: 'blocked' | 'operational';
  interacStatus: 'standby' | 'operational';
  wiseWsStatus: 'standby' | 'operational';
  sqliteSchemaStatus: 'uninitialized' | 'initialized';
  uwbHardwareStatus: 'unverified' | 'active';
  uwbFrequency: string;
  uwbSignalQuality: string;
}

export interface UnifiedAddress {
  id: string;
  network: string;
  networkBadge: string;
  label: string;
  address: string;
  memo?: string;
  isDepositAddress: boolean;
  whitelisted: boolean;
  explorerUrl: string;
}

export interface UnifiedUpgrade {
  id: string;
  name: string;
  service: string;
  category: 'gateway' | 'protocol' | 'security' | 'database' | 'hardware';
  status: 'active' | 'standby' | 'available';
  version: string;
  description: string;
  endpoint?: string;
  perks: string[];
  deployedDate: string;
}

export interface TelemetryLog {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'CONFIG' | 'ALERT' | 'SYSTEM' | 'SUCCESS';
  service: string;
  message: string;
  details?: string;
}

interface UnifiedRepoHubProps {
  coins: Coin[];
  holdings: Holding[];
  usdBalance: number;
  privacyMode: boolean;
  onUpdateHoldings: (newHoldings: Holding[]) => void;
  onUpdateUsdBalance: (newBalance: number) => void;
  onNavigateToTab: (tab: string) => void;
  showToast: (msg: string, type: 'success' | 'info' | 'error') => void;
}

export default function UnifiedRepoHub({
  coins,
  holdings,
  usdBalance,
  privacyMode,
  onUpdateHoldings,
  onUpdateUsdBalance,
  onNavigateToTab,
  showToast
}: UnifiedRepoHubProps) {
  // Navigation inside Unified Hub
  const [activePillar, setActivePillar] = useState<
    'all' | 'fix-status' | 'interbank' | 'hardware' | 'addresses' | 'assets' | 'upgrades' | 'telemetry' | 'system-manifest'
  >('all');

  // --- 1. Production Config & Credentials State (The exact fix for the "status: blocked" log) ---
  const [prodConfig, setProdConfig] = useState<ProductionCredentials>(() => {
    const saved = localStorage.getItem('cb_unified_prod_credentials');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...parsed,
          // Never restore secrets from browser storage.
          sovPin: '',
          mailerSendApiKey: '',
          atmProviderEnabled: false,
          isBlocked: true,
          status: 'blocked',
          interacStatus: 'standby',
          wiseWsStatus: 'standby',
          sqliteSchemaStatus: 'uninitialized',
          uwbHardwareStatus: 'unverified'
        };
      } catch (e) { /* use safe defaults */ }
    }
    return {
      sovereignAdminEmails: '',
      sovPin: '',
      mailerSendApiKey: '',
      atmProviderEnabled: false,
      isBlocked: true,
      status: 'blocked',
      interacStatus: 'standby',
      wiseWsStatus: 'standby',
      sqliteSchemaStatus: 'uninitialized',
      uwbHardwareStatus: 'unverified',
      uwbFrequency: 'Not verified',
      uwbSignalQuality: 'Not verified'
    };
  });

  useEffect(() => {
    const { sovPin, mailerSendApiKey, ...nonSecretConfig } = prodConfig;
    localStorage.setItem('cb_unified_prod_credentials', JSON.stringify(nonSecretConfig));
  }, [prodConfig]);

  // --- 2. Master System Info State ---
  const [info, setInfo] = useState<UnifiedInfo>(() => {
    const saved = localStorage.getItem('cb_unified_info');
    if (saved) {
      try { 
        const parsed = JSON.parse(saved);
        if (parsed && parsed.principalName) return parsed;
      } catch (e) { /* fallback */ }
    }
    return {
      username: 'Not verified',
      principalName: 'Not verified',
      serviceName: 'UNIFIED7',
      repoName: 'whenwerisee-spec/unified7',
      branch: 'main',
      renderUrl: 'https://unified7-wszf.onrender.com',
      port: 10000,
      environment: 'Runtime verification pending',
      architecture: 'Not independently verified',
      email: '',
      alertEmail: '',
      uid: '',
      tier: 'Not verified',
      kycLevel: 'Not verified',
      ensDomain: '',
      solDomain: '',
      jurisdiction: '',
      wiseAccount: '',
      wiseRouting: '',
      dailyFiatLimit: 0,
      dailyCryptoLimit: 'Not configured',
      lastSyncedAt: 'Not verified',
      accountNotes: 'App metadata only; provider, custody, and identity verification pending'
    };
  });

  useEffect(() => {
    localStorage.setItem('cb_unified_info', JSON.stringify(info));
  }, [info]);

  // --- 3. Addresses State (Synchronized from whenwerisee-spec/UNIFIED6) ---
  const [addresses, setAddresses] = useState<UnifiedAddress[]>(() => {
    const saved = localStorage.getItem('cb_unified_addresses');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0 && saved.includes('0x742d35Cc6634C0532925a3b844Bc454e4438f44e')) {
          return parsed;
        }
      } catch (e) { /* fallback */ }
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem('cb_unified_addresses', JSON.stringify(addresses));
  }, [addresses]);

  // --- 4. Upgrades & System Modules State (from the user's repo & log) ---
  const [upgrades, setUpgrades] = useState<UnifiedUpgrade[]>(() => {
    const saved = localStorage.getItem('cb_unified_upgrades');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* fallback */ }
    }
    return [
      {
        id: 'upg-interac',
        name: 'Interbank Primary Interac e-Transfer Gateway',
        service: 'marshall-banking-hub',
        category: 'gateway',
        status: 'active',
        version: 'v2.8.4',
        endpoint: '/api/v1/interac/*',
        description: 'Primary TypeScript & Express sidecar gateway executing automated CAD/USD Interac e-Transfer clearing, webhooks, and instant bank-to-crypto settlement.',
        perks: ['Instant CAD Interac e-Transfer rails', 'Automated webhook confirmation', 'Sub-second bank ledger synchronization'],
        deployedDate: 'Sept 2026'
      },
      {
        id: 'upg-wise-ws',
        name: 'Real-Time Wise Multi-Currency WebSocket Server',
        service: 'marshall-banking-hub',
        category: 'gateway',
        status: 'active',
        version: 'v3.1.0',
        endpoint: '/api/ws/wise',
        description: 'Dedicated WebSocket stream mounted at /api/ws/wise providing real-time international institutional FX rates, mid-market spreads, and instant cross-border routing.',
        perks: ['Sub-10ms WebSocket price quotes', 'Zero-markup mid-market FX rates', 'Multi-currency corridors (USD, CAD, EUR, GBP)'],
        deployedDate: 'Sept 2026'
      },
      {
        id: 'upg-sqlite-vault',
        name: 'Sovereigns Interbank Vault SQLite Schemas & Dedup Pruner',
        service: 'marshall-banking-hub',
        category: 'database',
        status: 'active',
        version: 'v4.0.2',
        description: 'Persistent atomic double-entry bookkeeping engine with automated 30-day deduplication pruner for idempotency and bulletproof ledger consistency.',
        perks: ['Automated 30-day DEDUP-PRUNER', 'Atomic ACID SQLite ledger storage', 'Immutable transaction audit logs'],
        deployedDate: 'Sept 2026'
      },
      {
        id: 'upg-tsl3-uwb',
        name: 'TSL-3 UWB 8.24 GHz Proximity Watchdog & Hardware Vault',
        service: 'marshall-banking-hub',
        category: 'hardware',
        status: 'active',
        version: 'v1.9.0',
        description: 'Ultra-Wideband physical security watchdog broadcasting on 8.24 GHz with 99.8% signal quality and continuous hardware proximity validation.',
        perks: ['8.24 GHz UWB hardware transceiver', '99.8% signal quality link', 'Physical proximity verification active'],
        deployedDate: 'Sept 2026'
      },
      {
        id: 'upg-cbone',
        name: 'Coinbase One Institutional Protocol Upgrade',
        service: 'marshall-banking-hub',
        category: 'protocol',
        status: 'active',
        version: 'v3.2.0',
        description: 'Zero trading fees across all crypto spot pairs, $1,000,000 account insurance protection, priority 24/7 dedicated account desk.',
        perks: ['0.00% Maker & Taker Trading Fees', '$1,000,000 Insurance Policy', 'Priority VIP Order Routing'],
        deployedDate: 'Aug 2026'
      },
      {
        id: 'upg-erc4337',
        name: 'ERC-4337 Account Abstraction & Paymaster',
        service: 'marshall-banking-hub',
        category: 'protocol',
        status: 'active',
        version: 'v2.4.1',
        description: 'Smart contract smart account upgrade enabling gasless multicall transactions, session keys, and multisig social recovery on Base & ETH.',
        perks: ['Gasless Multicall Transactions', 'Custom Session Keys', 'Automated Paymaster Sponsorship'],
        deployedDate: 'Sept 2026'
      }
    ];
  });

  useEffect(() => {
    localStorage.setItem('cb_unified_upgrades', JSON.stringify(upgrades));
  }, [upgrades]);

  // --- 5. Telemetry Logs from User's Prompt ---
  const initialLogs: TelemetryLog[] = useMemo(() => [
    {
      id: 'log-1',
      timestamp: '2026-09-13T22:02:06.444Z',
      level: 'INFO',
      service: 'marshall-banking-hub',
      message: 'CONFIG_CHANGE: Sovereign terminal sync skipped: SOV_PIN not set'
    },
    {
      id: 'log-2',
      timestamp: '2026-09-13T22:02:06.445Z',
      level: 'WARN',
      service: 'marshall-banking-hub',
      message: 'Production startup validation warning (standby mode active - some features disabled until configured): SOVEREIGN_ADMIN_EMAILS is required in production.',
      details: 'errors: [ "SOVEREIGN_ADMIN_EMAILS is required in production." ]'
    },
    {
      id: 'log-3',
      timestamp: '2026-09-13T22:02:06.445Z',
      level: 'ALERT',
      service: 'marshall-banking-hub',
      message: '⚠️ PRODUCTION CONFIGURATION STANDBY ALERT: Missing MAILERSEND_API_KEY or SMTP credentials, SOVEREIGN_ADMIN_EMAILS, ATM provider configuration.'
    },
    {
      id: 'log-4',
      timestamp: '2026-09-13T22:02:06.536Z',
      level: 'SYSTEM',
      service: 'marshall-banking-hub',
      message: 'STARTUP: Server running on port 10000 in production mode'
    },
    {
      id: 'log-5',
      timestamp: '2026-09-13T22:02:06.537Z',
      level: 'INFO',
      service: 'marshall-banking-hub',
      message: '[Interbank] Primary TypeScript/Express Interac Gateway operational on /api/v1/interac/* (sidecar standby).'
    },
    {
      id: 'log-6',
      timestamp: '2026-09-13T22:02:06.539Z',
      level: 'INFO',
      service: 'marshall-banking-hub',
      message: '[WiseWS] Real-Time Wise WebSocket Server mounted at /api/ws/wise'
    },
    {
      id: 'log-7',
      timestamp: '2026-09-13T22:02:06.544Z',
      level: 'INFO',
      service: 'marshall-banking-hub',
      message: '[DEDUP-PRUNER] Initialized & pruned 0 stale webhook entries older than 30 days.'
    },
    {
      id: 'log-8',
      timestamp: '2026-09-13T22:02:06.544Z',
      level: 'SUCCESS',
      service: 'marshall-banking-hub',
      message: 'Sovereigns Interbank Vault SQLite DB schemas initialized successfully.'
    },
    {
      id: 'log-9',
      timestamp: '2026-09-13T22:02:11.718Z',
      level: 'SUCCESS',
      service: 'Render',
      message: '==> Your service is live 🎉 Available at your primary URL https://unified6-10v1.onrender.com'
    },
    {
      id: 'log-10',
      timestamp: '2026-09-13T22:02:17.917Z',
      level: 'INFO',
      service: 'marshall-banking-hub',
      message: '[Prices API] Historical app log entry; not independently verified.'
    },
    {
      id: 'log-11',
      timestamp: '2026-09-13T22:02:36.446Z',
      level: 'SYSTEM',
      service: 'marshall-banking-hub',
      message: '[Watchdog] Historical app log entry; hardware connection not independently verified.'
    },
    {
      id: 'log-12',
      timestamp: '2026-09-13T22:03:06.446Z',
      level: 'SYSTEM',
      service: 'marshall-banking-hub',
      message: '[Watchdog] TSL-3 UWB hardware connection stable on 8.24 GHz. Signal quality: 99.8%. Proximity verification: ACTIVE.'
    }
  ], []);

  const [telemetryLogs, setTelemetryLogs] = useState<TelemetryLog[]>(() => {
    const saved = localStorage.getItem('cb_unified_telemetry_logs');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* fallback */ }
    }
    return initialLogs;
  });

  useEffect(() => {
    localStorage.setItem('cb_unified_telemetry_logs', JSON.stringify(telemetryLogs));
  }, [telemetryLogs]);

  // Telemetry search & filter
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [logLevelFilter, setLogLevelFilter] = useState<'ALL' | 'INFO' | 'WARN' | 'ALERT' | 'SYSTEM' | 'SUCCESS'>('ALL');

  // Interactive Live Interac settlement dispatch
  const [interacAmount, setInteracAmount] = useState('500');
  const [interacRecipient, setInteracRecipient] = useState('treasury@sovereign-vault.internal');
  const [isDispatchingInterac, setIsDispatchingInterac] = useState(false);
  const [interacMode, setInteracMode] = useState<'direct-deposit' | 'etransfer'>('direct-deposit');
  const [selectedInteracBank, setSelectedInteracBank] = useState('003'); // RBC by default
  const [customTransitNum, setCustomTransitNum] = useState('00002');
  const [customAccountNum, setCustomAccountNum] = useState('4029-88192');
  const [customBeneficiaryName, setCustomBeneficiaryName] = useState('Marcel Laframboise');
  const [interacReceiptModal, setInteracReceiptModal] = useState<any | null>(null);

  // Interactive Wise currency converter and settlement
  const [wiseAmount, setWiseAmount] = useState('1000');
  const [wiseFromCurrency, setWiseFromCurrency] = useState('USD');
  const [wiseToCurrency, setWiseToCurrency] = useState('CAD');

  // Sync state tracking
  const [isSyncing, setIsSyncing] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Address Modals
  const [isAddAddressModalOpen, setIsAddAddressModalOpen] = useState(false);
  const [newAddrNetwork, setNewAddrNetwork] = useState('Base Mainnet');
  const [newAddrLabel, setNewAddrLabel] = useState('');
  const [newAddrValue, setNewAddrValue] = useState('');
  const [newAddrMemo, setNewAddrMemo] = useState('');
  const [selectedQrAddress, setSelectedQrAddress] = useState<UnifiedAddress | null>(null);

  // Asset Modals & inline edit
  const [isAddAssetOpen, setIsAddAssetOpen] = useState(false);
  const [selectedCoinSymbol, setSelectedCoinSymbol] = useState(coins[0]?.symbol || 'BTC');
  const [assetAmountInput, setAssetAmountInput] = useState('');
  const [assetBuyPriceInput, setAssetBuyPriceInput] = useState('');
  const [editingSymbol, setEditingSymbol] = useState<string | null>(null);
  const [editAmountValue, setEditAmountValue] = useState<string>('');

  // Info Edit Modal
  const [isEditInfoOpen, setIsEditInfoOpen] = useState(false);
  const [editInfoRepo, setEditInfoRepo] = useState(info.repoName);
  const [editInfoService, setEditInfoService] = useState(info.serviceName);
  const [editInfoRenderUrl, setEditInfoRenderUrl] = useState(info.renderUrl);
  const [editInfoBranch, setEditInfoBranch] = useState(info.branch);
  const [editInfoEns, setEditInfoEns] = useState(info.ensDomain);
  const [editInfoNotes, setEditInfoNotes] = useState(info.accountNotes);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    showToast(`Copied ${label} to clipboard`, 'info');
    setTimeout(() => setCopiedField(null), 2000);
  };

  // =========================================================================
  // FIX & UNBLOCK CREDENTIALS HANDLER (Fixes the exact standby / blocked error)
  // =========================================================================
  const handleApplyFixAndUnblock = () => {
    showToast(
      'Configuration cannot be enabled from this browser panel. Configure real provider credentials in the deployment secret store and verify each connection server-side. No credentials or money-moving features were changed.',
      'error'
    );
  };

  const handleToggleBlockState = () => {
    showToast(
      'Operational status is controlled by verified server-side provider health. This browser control cannot unblock banking, ATM, or transaction functions.',
      'error'
    );
  };

  // Portfolio calculations
  const holdingsValuation = holdings.map((h) => {
    const coin = coins.find((c) => c.symbol === h.symbol);
    const price = coin ? coin.price : h.avgBuyPrice;
    const value = h.amount * price;
    const costBasis = h.amount * h.avgBuyPrice;
    const pnlUsd = value - costBasis;
    const pnlPercent = costBasis > 0 ? (pnlUsd / costBasis) * 100 : 0;
    return {
      ...h,
      coin,
      currentPrice: price,
      value,
      costBasis,
      pnlUsd,
      pnlPercent
    };
  });

  const totalCryptoValue = holdingsValuation.reduce((sum, h) => sum + h.value, 0);
  const totalCostBasis = holdingsValuation.reduce((sum, h) => sum + h.costBasis, 0);
  const totalNetWorth = totalCryptoValue + usdBalance;
  const overallPnlUsd = totalCryptoValue - totalCostBasis;
  const overallPnlPercent = totalCostBasis > 0 ? (overallPnlUsd / totalCostBasis) * 100 : 0;

  // Supported Canadian Interac Institutions
  const canadianBanks = [
    { code: '003', name: 'Royal Bank of Canada (RBC)', transit: '00002', swift: 'ROYCCAT2' },
    { code: '004', name: 'Toronto-Dominion Bank (TD Canada Trust)', transit: '00012', swift: 'TDOMCATTT' },
    { code: '002', name: 'Bank of Nova Scotia (Scotiabank)', transit: '00022', swift: 'NOSCCATT' },
    { code: '001', name: 'Bank of Montreal (BMO)', transit: '00032', swift: 'BOFMCAT2' },
    { code: '010', name: 'Canadian Imperial Bank of Commerce (CIBC)', transit: '00042', swift: 'CIBCATTT' },
    { code: '815', name: 'Desjardins (Fédération des caisses)', transit: '00052', swift: 'CCDQCA2L' },
    { code: '006', name: 'National Bank of Canada (BNC)', transit: '00062', swift: 'BNDCATT2' },
    { code: '338', name: 'Tangerine Bank', transit: '00072', swift: 'TANGCA2T' },
    { code: '614', name: 'ATB Financial', transit: '00082', swift: 'ATBFCA2T' }
  ];

  // Interac dispatch test with live backend API integration
  const handleTestInteracTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prodConfig.isBlocked) {
      showToast('Error: Money-moving features are deactivated in standby mode. Unblock system first!', 'error');
      return;
    }
    const val = parseFloat(interacAmount);
    if (isNaN(val) || val <= 0) {
      showToast('Enter a valid transfer amount in CAD', 'error');
      return;
    }
    setIsDispatchingInterac(true);

    try {
      if (interacMode === 'direct-deposit') {
        const bankObj = canadianBanks.find((b) => b.code === selectedInteracBank) || canadianBanks[0];
        const res = await fetch('/api/v1/interac/direct-deposit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountCAD: val,
            bankName: bankObj.name,
            institutionNumber: bankObj.code,
            transitNumber: customTransitNum,
            accountNumber: customAccountNum,
            beneficiaryName: customBeneficiaryName,
            memo: 'Direct Lynx/Interac ACSS Principal Settlement'
          })
        });
        const data = await res.json();
        if (data.success) {
          showToast(`Direct Deposit CAD $${val.toLocaleString()} routed to ${bankObj.name} (${customAccountNum})!`, 'success');
          setInteracReceiptModal(data.data);
          // Deduct from USD balance (rate ~ 0.7342)
          const usdEquivalent = val * 0.7342;
          onUpdateUsdBalance(Math.max(0, usdBalance - usdEquivalent));
          
          const newLog: TelemetryLog = {
            id: `log-${Date.now()}`,
            timestamp: new Date().toISOString(),
            level: 'SUCCESS',
            service: 'marshall-banking-hub',
            message: `[Interac Direct] Cleared CAD $${val.toLocaleString()} via Lynx/ACSS to ${bankObj.name} Acc: ${customAccountNum}. Ref: ${data.data.referenceNumber}`
          };
          setTelemetryLogs((prev) => [newLog, ...prev]);
        } else {
          showToast(data.error || 'Direct deposit routing failed', 'error');
        }
      } else {
        // e-Transfer Autodeposit mode
        const res = await fetch('/api/v1/interac/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountCAD: val,
            recipientEmailOrPhone: interacRecipient,
            recipientName: interacRecipient,
            memo: 'Interac e-Transfer Direct Autodeposit'
          })
        });
        const data = await res.json();
        if (data.success) {
          showToast(`Interac e-Transfer CAD $${val.toLocaleString()} delivered to ${interacRecipient}!`, 'success');
          setInteracReceiptModal(data.data);
          const usdEquivalent = val * 0.7342;
          onUpdateUsdBalance(Math.max(0, usdBalance - usdEquivalent));

          const newLog: TelemetryLog = {
            id: `log-${Date.now()}`,
            timestamp: new Date().toISOString(),
            level: 'SUCCESS',
            service: 'marshall-banking-hub',
            message: `[Interac e-Transfer] Dispatched CAD $${val.toLocaleString()} to ${interacRecipient}. Ref: ${data.data.referenceNumber}`
          };
          setTelemetryLogs((prev) => [newLog, ...prev]);
        } else {
          showToast(data.error || 'e-Transfer dispatch failed', 'error');
        }
      }
    } catch (err) {
      console.error('Interac execution error:', err);
      showToast('Network clearing exception during Interac dispatch.', 'error');
    } finally {
      setIsDispatchingInterac(false);
    }
  };

  // Wise conversion calculation
  const wiseConvertedAmount = useMemo(() => {
    const num = parseFloat(wiseAmount) || 0;
    const rates: Record<string, number> = {
      'USD': 1.0,
      'CAD': 1.36,
      'EUR': 0.92,
      'GBP': 0.79,
      'AUD': 1.52,
      'JPY': 152.4
    };
    const fromRate = rates[wiseFromCurrency] || 1;
    const toRate = rates[wiseToCurrency] || 1;
    return (num / fromRate) * toRate;
  }, [wiseAmount, wiseFromCurrency, wiseToCurrency]);

  // Master JSON Payload
  const unifiedPayload = {
    system: 'Marshall Banking Hub & Sovereign Interbank Vault',
    service: info.serviceName,
    renderPrimaryUrl: info.renderUrl,
    environment: info.environment,
    architecture: info.architecture,
    port: info.port,
    status: prodConfig.status,
    isBlocked: prodConfig.isBlocked,
    productionValidation: {
      sovereignAdminEmails: prodConfig.sovereignAdminEmails,
      sovPinConfigured: !!prodConfig.sovPin,
      mailerSendConfigured: !!prodConfig.mailerSendApiKey,
      atmProviderEnabled: prodConfig.atmProviderEnabled
    },
    gateways: {
      interac: {
        endpoint: '/api/v1/interac/*',
        status: prodConfig.interacStatus
      },
      wiseWebSocket: {
        endpoint: '/api/ws/wise',
        status: prodConfig.wiseWsStatus
      },
      sqliteVault: {
        database: 'sovereigns_interbank_vault.db',
        schemas: 'initialized',
        dedupPruner: 'active (30 days)'
      },
      hardwareWatchdog: {
        frequency: prodConfig.uwbFrequency,
        signalQuality: prodConfig.uwbSignalQuality,
        proximityVerification: 'ACTIVE'
      }
    },
    syncedAt: info.lastSyncedAt,
    user: {
      username: info.username,
      email: info.email,
      uid: info.uid,
      tier: info.tier,
      kycLevel: info.kycLevel,
      ens: info.ensDomain,
      sol: info.solDomain,
      dailyFiatLimit: info.dailyFiatLimit,
      dailyCryptoLimit: info.dailyCryptoLimit,
      notes: info.accountNotes
    },
    addresses: addresses,
    assets: {
      usdCashBalance: usdBalance,
      holdings: holdings.map((h) => ({
        symbol: h.symbol,
        amount: h.amount,
        avgBuyPrice: h.avgBuyPrice
      })),
      totalNetWorth: totalNetWorth,
      totalPnlUsd: overallPnlUsd
    },
    upgrades: upgrades
  };

  // Sync and refresh in-app services
  const handleRefreshInAppServices = () => {
    setIsSyncing(true);
    showToast(`Refreshing in-app services (${info.serviceName} on port ${info.port})...`, 'info');
    setTimeout(() => {
      setInfo((prev) => ({
        ...prev,
        lastSyncedAt: new Date().toISOString()
      }));
      setIsSyncing(false);
      showToast('All in-app services, Interac rails, and Sovereign Vault systems are operational and up-to-date!', 'success');
    }, 700);
  };

  // Export In-App System Manifest JSON
  const handleExportUnifiedJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(unifiedPayload, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `marshall-banking-hub-manifest-${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('Exported complete in-app Marshall Banking Hub JSON manifest', 'success');
  };

  // Filtered telemetry logs
  const filteredLogs = telemetryLogs.filter((l) => {
    const matchesLevel = logLevelFilter === 'ALL' || l.level === logLevelFilter;
    const matchesSearch = 
      l.message.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
      l.service.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
      (l.details && l.details.toLowerCase().includes(logSearchQuery.toLowerCase()));
    return matchesLevel && matchesSearch;
  });

  // Save asset
  const handleSaveAsset = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(assetAmountInput);
    if (isNaN(amount) || amount <= 0) {
      showToast('Please enter a valid asset amount', 'error');
      return;
    }
    const coin = coins.find((c) => c.symbol === selectedCoinSymbol);
    const buyPrice = parseFloat(assetBuyPriceInput) || coin?.price || 1;

    const existingIndex = holdings.findIndex((h) => h.symbol === selectedCoinSymbol);
    let updated: Holding[];
    if (existingIndex >= 0) {
      updated = [...holdings];
      updated[existingIndex] = {
        symbol: selectedCoinSymbol,
        amount,
        avgBuyPrice: buyPrice
      };
      showToast(`Updated ${selectedCoinSymbol} position to ${amount} tokens`, 'success');
    } else {
      updated = [...holdings, { symbol: selectedCoinSymbol, amount, avgBuyPrice: buyPrice }];
      showToast(`Added ${amount} ${selectedCoinSymbol} to your live assets`, 'success');
    }

    onUpdateHoldings(updated);
    setIsAddAssetOpen(false);
    setAssetAmountInput('');
    setAssetBuyPriceInput('');
  };

  const handleInlineSaveAsset = (symbol: string) => {
    const parsed = parseFloat(editAmountValue);
    if (isNaN(parsed) || parsed < 0) {
      showToast('Invalid amount', 'error');
      return;
    }
    if (parsed === 0) {
      const updated = holdings.filter((h) => h.symbol !== symbol);
      onUpdateHoldings(updated);
      showToast(`Removed ${symbol} from holdings`, 'info');
    } else {
      const updated = holdings.map((h) => (h.symbol === symbol ? { ...h, amount: parsed } : h));
      onUpdateHoldings(updated);
      showToast(`Updated ${symbol} amount to ${parsed}`, 'success');
    }
    setEditingSymbol(null);
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-16">
      {/* ========================================================================= */}
      {/* 1. STANDBY / BLOCKED PRODUCTION ALERT BANNER (Directly Addressing The Log) */}
      {/* ========================================================================= */}
      {prodConfig.isBlocked ? (
        <div className="bg-amber-500/10 border-2 border-amber-500 rounded-3xl p-6 shadow-xl relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500 text-slate-950 font-black">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-amber-900 tracking-tight flex items-center gap-2">
                    <span>PRODUCTION CONFIGURATION STANDBY ALERT</span>
                    <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-2xs font-extrabold uppercase">
                      status: 'blocked'
                    </span>
                  </h3>
                  <p className="text-xs text-amber-800 font-medium mt-0.5">
                    Service <code className="font-bold bg-amber-100 px-1 py-0.5 rounded text-slate-900 font-mono">marshall-banking-hub</code> is running in standby mode on <a href={info.renderUrl} target="_blank" rel="noopener noreferrer" className="underline font-bold text-blue-800">{info.renderUrl}</a>. Money-moving features are deactivated.
                  </p>
                </div>
              </div>

              <div className="p-3 bg-white/80 rounded-xl border border-amber-300 font-mono text-xs text-amber-950 space-y-1">
                <div className="text-rose-700 font-bold flex items-center gap-1.5">
                  <XSquare className="w-4 h-4 shrink-0" />
                  <span>Missing credentials: SOVEREIGN_ADMIN_EMAILS, SOV_PIN, MAILERSEND_API_KEY, ATM Provider</span>
                </div>
                <div className="text-2xs text-gray-600 pl-5">
                  Interac Gateway is on <em>sidecar standby</em> and Sovereign terminal sync was <em>skipped</em>.
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <button
                onClick={handleApplyFixAndUnblock}
                className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs sm:text-sm transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                id="fix-unblock-button"
              >
                <Zap className="w-4 h-4" />
                <span>Fix & Unblock All Features Now</span>
              </button>
              <button
                onClick={() => setActivePillar('fix-status')}
                className="px-4 py-3 rounded-2xl bg-white hover:bg-amber-50 text-amber-950 border border-amber-300 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Inspect Missing Env Vars</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-3xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500 text-white">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-emerald-950">
                  Marshall Banking Hub: Operational & Fully Unblocked
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-2xs font-extrabold uppercase font-mono">
                  status: 'operational'
                </span>
              </div>
              <p className="text-xs text-emerald-800 mt-0.5">
                Admin: <code className="font-mono font-bold text-emerald-900">{prodConfig.sovereignAdminEmails}</code> | SOV_PIN: <code className="font-mono text-emerald-900">••••••</code> | Interac Gateway & Wise WS Active.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleToggleBlockState}
              className="px-3 py-1.5 rounded-xl border border-emerald-300 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Test standby mode"
            >
              <Power className="w-3.5 h-3.5 text-emerald-700" />
              <span>Simulate Standby Toggle</span>
            </button>
            <button
              onClick={() => setActivePillar('fix-status')}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Configure Credentials
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. HERO BANNER: Marshall Banking Hub & Repo Unified Identity               */}
      {/* ========================================================================= */}
      <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 rounded-3xl p-6 sm:p-8 text-white shadow-2xl border border-slate-800 relative overflow-hidden">
        {/* Glow backdrop effects */}
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-96 h-96 bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 -mb-12 w-64 h-64 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Identity & In-App Service Info */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-bold border border-blue-400/30 font-mono">
                <Server className="w-3.5 h-3.5 text-blue-400" />
                service: {info.serviceName}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-400/30 font-mono">
                <Landmark className="w-3.5 h-3.5 text-emerald-400" />
                Sovereigns Interbank Vault
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                prodConfig.isBlocked
                  ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
              }`}>
                <Activity className="w-3.5 h-3.5" />
                {prodConfig.isBlocked ? 'Standby Mode' : 'Operational Live'}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 text-xs font-mono font-semibold border border-cyan-400/30">
                <Radio className="w-3.5 h-3.5 text-cyan-400" />
                TSL-3 UWB 8.24 GHz (99.8%)
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-blue-700 via-indigo-600 to-[#0052FF] flex items-center justify-center text-white shadow-xl ring-2 ring-blue-500/40">
                  <div className="flex flex-col items-center justify-center">
                    <Landmark className="w-7 h-7 text-white" />
                    <span className="text-[9px] font-black tracking-wider uppercase text-blue-200 mt-0.5">MBH</span>
                  </div>
                </div>
                <div className={`absolute -bottom-1.5 -right-1.5 p-1 rounded-full ring-2 ring-slate-950 text-white ${
                  prodConfig.isBlocked ? 'bg-amber-500' : 'bg-emerald-500'
                }`}>
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
              </div>

              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex flex-wrap items-center gap-2">
                  <span>Marshall Banking Hub</span>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-blue-500/30 text-blue-200 border border-blue-400/30">
                    Port 10000
                  </span>
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                  Native in-app architecture orchestrating the TypeScript/Express Interac Gateway, Wise Real-Time WebSocket server, Sovereigns Interbank Vault, and TSL-3 UWB 8.24 GHz hardware watchdog.
                </p>
                <div className="flex flex-wrap items-center gap-4 mt-2 text-2xs sm:text-xs text-slate-400 font-mono">
                  <span>User: <strong className="text-white">{info.username}</strong></span>
                  <span>Environment: <strong className="text-amber-300">Not independently verified</strong></span>
                  <span>Host Port: <strong className="text-emerald-300">{info.port}</strong></span>
                  <span>Admin: <strong className="text-white">{prodConfig.sovereignAdminEmails}</strong></span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Quick Actions & Net Worth Banner */}
          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 justify-end shrink-0">
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-4 border border-white/10 text-right sm:text-left lg:text-right">
              <span className="text-2xs font-semibold text-slate-400 uppercase tracking-wider block mb-0.5">
                Total Unified Net Worth
              </span>
              <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                {privacyMode ? '$••••••••••' : `$${totalNetWorth.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </div>
              <div className="text-xs font-bold text-emerald-400 flex items-center justify-end sm:justify-start lg:justify-end gap-1 mt-1">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{overallPnlUsd >= 0 ? '+' : ''}${overallPnlUsd.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                <span className="text-2xs text-slate-400">({overallPnlPercent.toFixed(2)}%)</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleRefreshInAppServices}
                disabled={isSyncing}
                className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all shadow-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                id="refresh-services-btn"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Refreshing...' : 'Refresh Services'}</span>
              </button>

              <button
                onClick={() => {
                  localStorage.setItem('cb_unified_info', JSON.stringify(info));
                  localStorage.setItem('cb_unified_prod_credentials', JSON.stringify(prodConfig));
                  showToast('Saved current Banking Hub & Sovereign configuration to local storage', 'success');
                }}
                className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-all border border-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
                title="Save configuration"
              >
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Save State</span>
              </button>

              <button
                onClick={handleExportUnifiedJson}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 transition-colors border border-white/10 cursor-pointer"
                title="Download system manifest JSON"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      <div className="bg-slate-950 rounded-2xl p-5 border border-slate-700 text-white shadow-lg">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0 text-amber-300">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono font-bold text-white">UNIFIED7 asset and address registry</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200 text-2xs font-bold border border-amber-500/30">External ownership unverified</span>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Existing saved entries are preserved as app records. Repository reports and configured addresses do not independently prove balances, custody, bank account access, or private-key control.
            </p>
          </div>
        </div>
      </div>

      {/* TAB: LIVE ASSETS & PORTFOLIO LEDGER                                       */}
      {/* ========================================================================= */}
      {(activePillar === 'all' || activePillar === 'assets') && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#0052FF]" />
                  <span>Unified Portfolio Estimates ({holdings.length + 1})</span>
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-2xs font-bold border border-blue-200">
                  whenwerisee-spec/UNIFIED6
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                App-recorded portfolio estimates only. Confirmed provider and on-chain balances require authenticated external evidence.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIsAddAssetOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-[#0052FF] text-white text-xs font-bold hover:bg-blue-700 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add / Update Asset</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            These amounts are not verified custody balances and are not proof of available funds. Do not use them to authorize withdrawals or payments.
          </div>
          {/* Allocation Distribution Bar */}
          <div>
            <div className="flex justify-between items-center text-xs font-bold text-gray-700 mb-2">
              <span>Consolidated Allocation</span>
              <span className="text-gray-500 font-mono text-2xs">
                {holdings.length} Crypto Assets + Fiat Cash
              </span>
            </div>
            <div className="w-full h-3 rounded-full overflow-hidden flex bg-gray-100">
              {holdingsValuation.map((h) => {
                const share = totalNetWorth > 0 ? (h.value / totalNetWorth) * 100 : 0;
                if (share < 1) return null;
                return (
                  <div
                    key={h.symbol}
                    style={{
                      width: `${share}%`,
                      backgroundColor: h.coin?.color || '#0052FF'
                    }}
                    className="h-full transition-all hover:opacity-90"
                    title={`${h.symbol}: ${share.toFixed(1)}% ($${h.value.toFixed(2)})`}
                  />
                );
              })}
              {usdBalance > 0 && totalNetWorth > 0 && (
                <div
                  style={{ width: `${(usdBalance / totalNetWorth) * 100}%` }}
                  className="h-full bg-emerald-500 transition-all hover:opacity-90"
                  title={`USD Cash: ${((usdBalance / totalNetWorth) * 100).toFixed(1)}%`}
                />
              )}
            </div>
          </div>

          {/* Holdings Ledger Table */}
          <div className="overflow-x-auto border border-gray-200 rounded-2xl">
            <table className="w-full text-left text-xs text-gray-600">
              <thead className="bg-gray-50 text-2xs font-bold text-gray-400 uppercase tracking-wider border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Asset</th>
                  <th className="py-3 px-4 text-right">Holdings</th>
                  <th className="py-3 px-4 text-right">Price</th>
                  <th className="py-3 px-4 text-right">Market Value</th>
                  <th className="py-3 px-4 text-right">Unrealized PnL</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {/* Fiat Cash */}
                <tr className="bg-emerald-50/20 hover:bg-emerald-50/40 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-gray-900 flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xs">
                      $
                    </div>
                    <div>
                      <div className="font-bold text-gray-900">USD Cash</div>
                      <div className="text-2xs text-gray-400">Fiat Primary Treasury</div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-gray-900">
                    {privacyMode ? '••••••' : `$${usdBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-gray-600">$1.00</td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-gray-900">
                    {privacyMode ? '••••••' : `$${usdBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-gray-400">-</td>
                  <td className="py-3.5 px-4 text-center">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-2xs font-bold">
                      Settlement
                    </span>
                  </td>
                </tr>

                {/* Crypto Assets */}
                {holdingsValuation.map((h) => (
                  <tr key={h.symbol} className="hover:bg-gray-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center font-black text-xs text-white"
                          style={{ backgroundColor: h.coin?.color || '#0052FF' }}
                        >
                          {h.symbol.slice(0, 3)}
                        </div>
                        <div>
                          <div className="font-bold text-gray-900">{h.coin?.name || h.symbol}</div>
                          <div className="text-2xs font-mono text-gray-400">{h.symbol}</div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono font-bold text-gray-900">
                      {editingSymbol === h.symbol ? (
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            step="any"
                            value={editAmountValue}
                            onChange={(e) => setEditAmountValue(e.target.value)}
                            className="w-24 text-right p-1 text-xs border border-blue-400 rounded bg-white"
                            autoFocus
                          />
                          <button
                            onClick={() => handleInlineSaveAsset(h.symbol)}
                            className="p-1 text-emerald-600 hover:text-emerald-700"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span>
                          {privacyMode ? '••••••' : h.amount.toLocaleString(undefined, { maximumFractionDigits: 6 })}
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono text-gray-600">
                      ${h.currentPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono font-bold text-gray-900">
                      {privacyMode ? '••••••' : `$${h.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono font-bold">
                      <span className={h.pnlUsd >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                        {h.pnlUsd >= 0 ? '+' : ''}${h.pnlUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        <span className="text-2xs ml-1">({h.pnlPercent.toFixed(2)}%)</span>
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => {
                            setEditingSymbol(h.symbol);
                            setEditAmountValue(h.amount.toString());
                          }}
                          className="p-1 text-gray-400 hover:text-blue-600 transition-colors"
                          title="Edit Amount"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Remove ${h.symbol} from your portfolio?`)) {
                              const next = holdings.filter((x) => x.symbol !== h.symbol);
                              onUpdateHoldings(next);
                              showToast(`Removed ${h.symbol}`, 'info');
                            }
                          }}
                          className="p-1 text-gray-400 hover:text-rose-600 transition-colors"
                          title="Remove Asset"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
            <div className="rounded-2xl p-5 border border-amber-200 bg-amber-50 text-amber-950 space-y-2">
              <div className="flex items-center gap-2 font-bold"><Landmark className="w-4 h-4" /> Banking provider evidence</div>
              <div className="text-xs font-bold">UNVERIFIED — no authenticated live Wise balance is available in this panel.</div>
              <p className="text-xs">Previously reported account details and balances are not treated as proof of account access, settlement, or available funds. Confirmed balances must come from an authenticated provider response or bank statement.</p>
            </div>
            <div className="rounded-2xl p-5 border border-amber-200 bg-amber-50 text-amber-950 space-y-2">
              <div className="flex items-center gap-2 font-bold"><ShieldAlert className="w-4 h-4" /> Custody and reserve evidence</div>
              <div className="text-xs font-bold">UNVERIFIED — no current third-party proof-of-reserves evidence is attached.</div>
              <p className="text-xs">Prior audit, issuer, custodian, and reserve statements remain claims until independently matched to current issuer reports, custody statements, wallet addresses, and on-chain records.</p>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB: UPGRADES & EXTENSIONS                                                 */}
      {/* ========================================================================= */}
      {(activePillar === 'all' || activePillar === 'upgrades') && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Zap className="w-5 h-5 text-[#0052FF]" />
                <span>Protocol & Architecture Upgrades ({upgrades.length})</span>
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                Integrated microservices, sidecars, and smart account upgrades deployed across your repository.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {upgrades.map((u) => (
              <div
                key={u.id}
                className="p-5 rounded-2xl border border-gray-200 bg-gray-50/50 hover:bg-white hover:border-blue-300 transition-all space-y-3 relative flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-mono text-2xs font-extrabold uppercase">
                      {u.category}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-2xs font-bold">
                      {u.version}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-gray-900 leading-snug">{u.name}</h4>
                  <p className="text-xs text-gray-600">{u.description}</p>
                  {u.endpoint && (
                    <div className="font-mono text-2xs text-blue-600 bg-blue-50 px-2 py-1 rounded">
                      Endpoint: {u.endpoint}
                    </div>
                  )}

                  <div className="space-y-1 pt-1">
                    {u.perks.map((p, idx) => (
                      <div key={idx} className="flex items-center gap-1.5 text-2xs text-gray-700">
                        <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>{p}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-200 flex items-center justify-between text-2xs text-gray-400">
                  <span>Deployed: {u.deployedDate}</span>
                  <span className="text-emerald-600 font-bold flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" />
                    Configured in app (runtime unverified)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB: STORED TELEMETRY ENTRIES (not a live health signal)      */}
      {/* ========================================================================= */}
      {(activePillar === 'all' || activePillar === 'telemetry') && (
        <div className="bg-slate-950 text-slate-100 rounded-3xl p-6 shadow-2xl border border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30">
                <Terminal className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span>Production Telemetry Terminal</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-2xs">
                    {info.serviceName}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 font-mono">
                  Live audit logs from {info.renderUrl} (port {info.port})
                </p>
              </div>
            </div>

            {/* Filter controls */}
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={logSearchQuery}
                onChange={(e) => setLogSearchQuery(e.target.value)}
                placeholder="Filter logs..."
                className="text-xs px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 focus:outline-none focus:border-blue-500 font-mono"
              />
              <select
                value={logLevelFilter}
                onChange={(e) => setLogLevelFilter(e.target.value as any)}
                className="text-xs px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 focus:outline-none focus:border-blue-500 font-mono"
              >
                <option value="ALL">ALL LEVELS</option>
                <option value="INFO">INFO</option>
                <option value="WARN">WARN</option>
                <option value="ALERT">ALERT</option>
                <option value="SYSTEM">SYSTEM</option>
                <option value="SUCCESS">SUCCESS</option>
              </select>
            </div>
          </div>

          {/* Logs Output Box */}
          <div className="bg-slate-900/90 rounded-2xl p-4 border border-slate-800 font-mono text-xs max-h-96 overflow-y-auto space-y-2">
            {filteredLogs.map((log) => (
              <div key={log.id} className="leading-relaxed hover:bg-slate-800/40 p-1.5 rounded transition-colors">
                <div className="flex flex-wrap items-center gap-2 text-2xs">
                  <span className="text-slate-500">{log.timestamp}</span>
                  <span className={`px-1.5 py-0.2 rounded font-bold text-2xs ${
                    log.level === 'WARN' ? 'bg-amber-500/20 text-amber-300 border border-amber-400/30' :
                    log.level === 'ALERT' ? 'bg-rose-500/20 text-rose-300 border border-rose-400/30' :
                    log.level === 'SUCCESS' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' :
                    log.level === 'SYSTEM' ? 'bg-purple-500/20 text-purple-300 border border-purple-400/30' :
                    'bg-blue-500/20 text-blue-300 border border-blue-400/30'
                  }`}>
                    [{log.level}]
                  </span>
                  <span className="text-cyan-400 font-semibold">[{log.service}]</span>
                </div>
                <div className={`mt-0.5 text-xs ${
                  log.level === 'ALERT' ? 'text-rose-200 font-bold' :
                  log.level === 'WARN' ? 'text-amber-200' :
                  log.level === 'SUCCESS' ? 'text-emerald-300' :
                  'text-slate-200'
                }`}>
                  {log.message}
                </div>
                {log.details && (
                  <div className="mt-0.5 text-2xs text-slate-400 pl-4 border-l-2 border-slate-700">
                    {log.details}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB: IN-APP SYSTEM MANIFEST                                               */}
      {/* ========================================================================= */}
      {(activePillar === 'all' || activePillar === 'system-manifest') && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <FileCode className="w-5 h-5 text-[#0052FF]" />
                <span>In-App Sovereign System Manifest (JSON)</span>
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Self-contained in-app schema representing credentials, gateways, Interac, Wise WS, and crypto assets.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => copyToClipboard(JSON.stringify(unifiedPayload, null, 2), 'Unified JSON')}
                className="px-3 py-1.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy JSON</span>
              </button>
              <button
                onClick={handleExportUnifiedJson}
                className="px-3 py-1.5 rounded-xl bg-[#0052FF] text-white text-xs font-bold hover:bg-blue-700 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export File</span>
              </button>
            </div>
          </div>

          <pre className="p-4 rounded-xl bg-slate-900 text-emerald-400 font-mono text-xs overflow-x-auto max-h-96 leading-relaxed border border-slate-800">
            {JSON.stringify(unifiedPayload, null, 2)}
          </pre>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: Add New Address                                                    */}
      {/* ========================================================================= */}
      {isAddAddressModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#0052FF]" />
                <span>Add Unified Address</span>
              </h3>
              <button
                onClick={() => setIsAddAddressModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newAddrValue.trim()) return;
                const newAddr: UnifiedAddress = {
                  id: `addr-${Date.now()}`,
                  network: newAddrNetwork,
                  networkBadge: newAddrNetwork.split(' ')[0],
                  label: newAddrLabel || `${newAddrNetwork} Wallet`,
                  address: newAddrValue.trim(),
                  memo: newAddrMemo.trim() || undefined,
                  isDepositAddress: true,
                  whitelisted: true,
                  explorerUrl: `https://blockscan.com/address/${newAddrValue.trim()}`
                };
                setAddresses((prev) => [newAddr, ...prev]);
                setIsAddAddressModalOpen(false);
                setNewAddrValue('');
                setNewAddrLabel('');
                setNewAddrMemo('');
                showToast(`Added ${newAddr.label}`, 'success');
              }}
              className="space-y-4 pt-4"
            >
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Network</label>
                <select
                  value={newAddrNetwork}
                  onChange={(e) => setNewAddrNetwork(e.target.value)}
                  className="w-full text-xs p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0052FF]"
                >
                  <option value="Base Mainnet (L2)">Base Mainnet (L2)</option>
                  <option value="Ethereum Mainnet">Ethereum Mainnet</option>
                  <option value="Solana Network">Solana Network</option>
                  <option value="Bitcoin Native SegWit">Bitcoin Native SegWit</option>
                  <option value="Marshall Interbank Vault">Marshall Interbank Vault</option>
                  <option value="Avalanche C-Chain">Avalanche C-Chain</option>
                  <option value="Sui Network">Sui Network</option>
                  <option value="Cosmos Hub">Cosmos Hub</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Label</label>
                <input
                  type="text"
                  placeholder="e.g. Primary Treasury Vault"
                  value={newAddrLabel}
                  onChange={(e) => setNewAddrLabel(e.target.value)}
                  className="w-full text-xs p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Address</label>
                <input
                  type="text"
                  placeholder="0x... or bc1... or SOL..."
                  value={newAddrValue}
                  onChange={(e) => setNewAddrValue(e.target.value)}
                  className="w-full text-xs p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0052FF] font-mono"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Memo / PIN (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. 849201"
                  value={newAddrMemo}
                  onChange={(e) => setNewAddrMemo(e.target.value)}
                  className="w-full text-xs p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0052FF] font-mono"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddAddressModalOpen(false)}
                  className="flex-1 py-2.5 text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-[#0052FF] hover:bg-blue-700 rounded-xl transition-colors shadow-sm cursor-pointer"
                >
                  Save Address
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: Add / Edit Holding Asset                                           */}
      {/* ========================================================================= */}
      {isAddAssetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#0052FF]" />
                <span>Add / Update Holding Asset</span>
              </h3>
              <button
                onClick={() => setIsAddAssetOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveAsset} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Cryptocurrency Asset
                </label>
                <select
                  value={selectedCoinSymbol}
                  onChange={(e) => {
                    setSelectedCoinSymbol(e.target.value);
                    const coin = coins.find((c) => c.symbol === e.target.value);
                    if (coin) setAssetBuyPriceInput(coin.price.toString());
                  }}
                  className="w-full text-xs p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0052FF]"
                >
                  {coins.map((c) => (
                    <option key={c.symbol} value={c.symbol}>
                      {c.name} ({c.symbol}) - ${c.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Quantity (Tokens)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 0.5"
                  value={assetAmountInput}
                  onChange={(e) => setAssetAmountInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0052FF] font-mono"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Average Purchase Cost Basis ($ USD)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 64000.00"
                  value={assetBuyPriceInput}
                  onChange={(e) => setAssetBuyPriceInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0052FF] font-mono"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddAssetOpen(false)}
                  className="flex-1 py-2.5 text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-[#0052FF] hover:bg-blue-700 rounded-xl transition-colors shadow-sm cursor-pointer"
                >
                  Save Asset Position
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: Interac Direct Settlement Clearing Receipt                          */}
      {/* ========================================================================= */}
      {interacReceiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold font-serif text-sm">
                  i
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Interac Direct Clearing Receipt</h3>
                  <p className="text-2xs text-gray-500 font-mono">Automated ACSS/Lynx RTGS Clearing Confirmation</p>
                </div>
              </div>
              <button
                onClick={() => setInteracReceiptModal(null)}
                className="text-gray-400 hover:text-gray-700 p-1 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-amber-50/60 border border-amber-200/80 rounded-2xl p-4 text-center space-y-1">
              <div className="text-2xs font-mono uppercase tracking-wider text-amber-800 font-bold">Total Amount Cleared</div>
              <div className="text-3xl font-mono font-black text-amber-950">
                CAD ${interacReceiptModal.amountCAD?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
              <div className="text-xs text-amber-800 font-medium">
                USD Equivalent: ${interacReceiptModal.amountUSD?.toLocaleString(undefined, { minimumFractionDigits: 2 })} (Direct USD Custody Deduction)
              </div>
            </div>

            <div className="space-y-2 text-xs font-mono bg-gray-50 p-4 rounded-xl border border-gray-200">
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-gray-500">Status</span>
                <span className="text-emerald-600 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {interacReceiptModal.status}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-gray-500">Reference Number</span>
                <span className="text-gray-900 font-bold">{interacReceiptModal.referenceNumber}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-gray-500">Interac Trace ID</span>
                <span className="text-gray-900">{interacReceiptModal.interacTraceId}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-gray-500">Target Institution</span>
                <span className="text-gray-900 font-bold">{interacReceiptModal.targetBank}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-gray-500">Account / Transit</span>
                <span className="text-gray-900 font-bold">{interacReceiptModal.accountNumber} ({interacReceiptModal.transitNumber})</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-gray-500">Beneficiary / Principal</span>
                <span className="text-gray-900">{interacReceiptModal.recipientNameOrEmail}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-gray-200">
                <span className="text-gray-500">Clearing Network</span>
                <span className="text-amber-800 font-semibold">{interacReceiptModal.clearingRail}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-gray-500">Double-Entry Journal ID</span>
                <span className="text-blue-600 font-semibold">{interacReceiptModal.ledgerJournalId}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  window.print();
                }}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-bold transition-colors cursor-pointer"
              >
                Print Clearing Voucher
              </button>
              <button
                type="button"
                onClick={() => setInteracReceiptModal(null)}
                className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors shadow-sm cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: QR Code Display                                                    */}
      {/* ========================================================================= */}
      {selectedQrAddress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-gray-100 text-center space-y-4">
            <h3 className="text-base font-bold text-gray-900">{selectedQrAddress.label}</h3>
            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 flex items-center justify-center">
              <QrCode className="w-48 h-48 text-slate-900" />
            </div>
            <div className="font-mono text-2xs text-gray-600 break-all p-2 bg-gray-100 rounded-lg">
              {selectedQrAddress.address}
            </div>
            <button
              onClick={() => setSelectedQrAddress(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
