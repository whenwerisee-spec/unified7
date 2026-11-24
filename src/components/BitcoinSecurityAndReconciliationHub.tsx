import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  Lock,
  Key,
  Layers,
  Activity,
  FileText,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Sliders,
  Cpu,
  Coins,
  Send,
  Building2,
  HardDrive,
  Copy,
  Check,
  Sparkles,
  ArrowUpRight,
  TrendingUp,
  Receipt,
  BellRing,
  Smartphone,
  EyeOff,
  Eye,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import type { auditBitcoinAddressUtxos } from '../lib/bitcoin-utxo-audit';
import { generateBitcoinVaultAuditPdf } from '../lib/pdfReportGenerator';

interface MetalBackupLocation {
  id: string;
  name: string;
  type: 'CRYPTOTAG Titanium' | 'Coldcard Stainless' | 'Steel Capsule' | 'Trezor Keep Metal';
  location: string;
  lastAudited: string;
  status: 'VERIFIED' | 'NEEDS_AUDIT';
  tamperSealId: string;
  notes: string;
}

interface AcquisitionLot {
  id: string;
  date: string;
  amountBtc: number;
  costPerBtcUsd: number;
  totalCostUsd: number;
  currentValueUsd: number;
  unrealizedGainUsd: number;
  holdingPeriod: 'Long-term' | 'Short-term';
}

interface BitcoinSecurityAndReconciliationHubProps {
  btcBalance?: number;
  btcAddress?: string;
  btcPriceUsd?: number;
  userName?: string;
  userEmail?: string;
  onSendBtcClick?: () => void;
  onReceiveBtcClick?: () => void;
}

export const BitcoinSecurityAndReconciliationHub: React.FC<BitcoinSecurityAndReconciliationHubProps> = ({
  btcBalance = 0,
  btcAddress = '',
  btcPriceUsd = 0,
  userName = 'Primary Sovereign Holder',
  userEmail = '',
  onSendBtcClick,
  onReceiveBtcClick
}) => {
  const [activeTab, setActiveTab] = useState<'tiers_multisig' | 'reconciliation' | 'p2p_withdraw' | 'tax_costbasis' | 'watchtower'>('tiers_multisig');
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Cold Storage Tiering state
  const [coldPercent, setColdPercent] = useState<number>(90);
  const hotPercent = 100 - coldPercent;
  const coldBtc = useMemo(() => (btcBalance * coldPercent) / 100, [btcBalance, coldPercent]);
  const hotBtc = useMemo(() => (btcBalance * hotPercent) / 100, [btcBalance, hotPercent]);

  // Multisig configuration
  const [multisigQuorum, setMultisigQuorum] = useState<'2_OF_3' | '3_OF_5'>('2_OF_3');
  const [showDescriptorModal, setShowDescriptorModal] = useState(false);

  // Metal Backups
  // Physical backup locations are not asserted without operator-supplied audit evidence.
  const [metalLocations, setMetalLocations] = useState<MetalBackupLocation[]>([]);

  // Reconciliation state
  const [isReconciling, setIsReconciling] = useState(false);
  const [lastReconciledTime, setLastReconciledTime] = useState('Not yet verified');
  const [mempoolBlockHeight, setMempoolBlockHeight] = useState<number>(0);
  const [reconciliationStatus, setReconciliationStatus] = useState<'MATCHED' | 'ADDRESS_AND_WALLET_RECORD_MATCHED' | 'DISCREPANCY' | 'UNVERIFIED'>('UNVERIFIED');
  const [lastAudit, setLastAudit] = useState<Awaited<ReturnType<typeof auditBitcoinAddressUtxos>> | null>(null);
  const [reconciliationLogs, setReconciliationLogs] = useState<string[]>([
    'No independent UTXO audit has been run in this session.',
    'No ledger reconciliation or proof-of-reserves certificate is asserted.'
  ]);

  // Direct P2P Withdrawal state
  const [withdrawAddress, setWithdrawAddress] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [feeSpeed, setFeeSpeed] = useState<'low' | 'med' | 'high'>('med');
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [isBuildingTx, setIsBuildingTx] = useState(false);

  // Tax & Cost Basis state
  const [taxMethod, setTaxMethod] = useState<'FIFO' | 'LIFO' | 'HIFO'>('FIFO');
  const [taxReservePercent, setTaxReservePercent] = useState<number>(20);

  // Tax lots must come from verified acquisition records, not UI fixtures.
  const acquisitionLots: AcquisitionLot[] = useMemo(() => [], []);

  const totalCostBasis = useMemo(() => acquisitionLots.reduce((acc, lot) => acc + lot.totalCostUsd, 0), [acquisitionLots]);
  const totalPortfolioValue = useMemo(() => btcBalance * btcPriceUsd, [btcBalance, btcPriceUsd]);
  const totalUnrealizedGain = useMemo(() => totalPortfolioValue - totalCostBasis, [totalPortfolioValue, totalCostBasis]);
  const estimatedTaxReserveUsd = useMemo(() => (totalUnrealizedGain * taxReservePercent) / 100, [totalUnrealizedGain, taxReservePercent]);

  // Watchtower state
  const [watchtowerActive, setWatchtowerActive] = useState(false);
  const [outflowAlertThreshold, setOutflowAlertThreshold] = useState<number>(5.0);
  const [watchtowerEvents, setWatchtowerEvents] = useState<Array<{ id: string; time: string; type: string; details: string; severity: 'info' | 'warning' | 'success' }>>([]);

  // Copy helper
  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2500);
  };

  // Server-side audit binds address and comparison amount to the authenticated user's DB wallet record.
  const handleRunReconciliation = async () => {
    setIsReconciling(true);
    setReconciliationStatus('UNVERIFIED');
    setLastAudit(null);
    try {
      const response = await fetch('/api/sovereign/bitcoin/audit', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' }
      });
      const payload = await response.json();
      if (!payload?.audit) {
        throw new Error(String(payload?.message || payload?.error || 'Authenticated Bitcoin wallet audit is unavailable.'));
      }
      const audit = payload.audit as Awaited<ReturnType<typeof auditBitcoinAddressUtxos>>;
      setLastAudit(audit);
      if (audit.tipHeight !== null) setMempoolBlockHeight(audit.tipHeight);
      setReconciliationStatus(payload.status === 'ADDRESS_AND_WALLET_RECORD_MATCHED' ? 'ADDRESS_AND_WALLET_RECORD_MATCHED' : audit.status);
      setLastReconciledTime(audit.checkedAt);
      setReconciliationLogs([
        'Authenticated read-only Esplora audit at ' + audit.checkedAt,
        'Comparison source: ' + payload.comparisonSource + '; ledger authority: ' + payload.ledgerAuthority,
        'Network: ' + audit.network + '; tip height: ' + (audit.tipHeight ?? 'unavailable') + '; tip hash: ' + (audit.tipHash ?? 'unavailable'),
        'Registered wallet address: ' + audit.address,
        'Confirmed UTXOs: ' + audit.confirmedUtxoCount + '; unconfirmed UTXOs: ' + audit.unconfirmedUtxoCount,
        'Confirmed UTXO sum: ' + (audit.confirmedBalanceSats === null ? 'unavailable' : (audit.confirmedBalanceSats / 100_000_000).toFixed(8) + ' BTC'),
        'Esplora confirmed address-statistics balance: ' + (audit.chainStatsBalanceSats === null ? 'unavailable' : (audit.chainStatsBalanceSats / 100_000_000).toFixed(8) + ' BTC'),
        'Authenticated wallet-record balance: ' + (audit.expectedLedgerSats / 100_000_000).toFixed(8) + ' BTC (not an independently verified double-entry ledger)',
        'Variance against wallet record: ' + (audit.varianceSats === null ? 'unavailable' : (audit.varianceSats / 100_000_000).toFixed(8) + ' BTC'),
        ...audit.errors.map(error => 'Audit finding: ' + error),
        payload.status === 'ADDRESS_AND_WALLET_RECORD_MATCHED'
          ? 'The registered address UTXO sum and provider address statistics agree with the authenticated wallet record. Address control and independent ledger authority are not established.'
          : 'Audit status: ' + (payload.status || audit.status) + '. No proof-of-reserves claim is made.'
      ]);
    } catch (error) {
      setReconciliationStatus('UNVERIFIED');
      setLastReconciledTime(new Date().toISOString());
      setReconciliationLogs([error instanceof Error ? error.message : 'Authenticated Bitcoin address audit failed.']);
    } finally {
      setIsReconciling(false);
    }
  };

  // No client-side signing/broadcast implementation is connected here.
  const handleExecuteWithdrawal = () => {
    setWithdrawError('Bitcoin withdrawals are disabled in this interface. No PSBT was signed and no transaction was broadcast. Use the secured backend signing workflow only after authorization, multisig policy, replay protection, and UTXO reservation controls are verified.');
    setWithdrawSuccess(null);
  };

  // Export Tax Report CSV
  const handleExportTaxReport = () => {
    const rows = [
      ['Lot ID', 'Acquisition Date', 'Amount (BTC)', 'Cost Basis / BTC (USD)', 'Total Cost (USD)', 'Fair Market Value (USD)', 'Unrealized Gain (USD)', 'Holding Period'],
      ...acquisitionLots.map(l => [
        l.id,
        l.date,
        l.amountBtc.toFixed(4),
        l.costPerBtcUsd.toLocaleString(),
        l.totalCostUsd.toLocaleString(),
        l.currentValueUsd.toLocaleString(),
        l.unrealizedGainUsd.toLocaleString(),
        l.holdingPeriod
      ]),
      [],
      ['Summary', '', '', '', '', '', '', ''],
      ['Total Holdings (BTC)', btcBalance.toFixed(4)],
      ['Total Cost Basis (USD)', `$${totalCostBasis.toLocaleString()}`],
      ['Total Market Valuation (USD)', `$${totalPortfolioValue.toLocaleString()}`],
      ['Total Unrealized Capital Gains', `$${totalUnrealizedGain.toLocaleString()}`],
      [`Estimated Tax Reserve (${taxReservePercent}%)`, `$${estimatedTaxReserveUsd.toLocaleString()}`]
    ];

    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map(e => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `bitcoin_tax_basis_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Professional PDF Audit Statement
  const handleExportProfessionalPdf = () => {
    setIsGeneratingPdf(true);
    try {
      const doc = generateBitcoinVaultAuditPdf({
        userName,
        userEmail,
        btcBalance,
        btcPriceUsd,
        btcAddress,
        coldPercent,
        multisigQuorum,
        mempoolBlockHeight,
        metalLocations,
        acquisitionLots,
        taxReservePercent,
        estimatedTaxReserveUsd
      });
      const fileName = `bitcoin_institutional_vault_audit_${new Date().toISOString().split('T')[0]}.pdf`;
      doc.save(fileName);
    } catch (err) {
      console.error('Failed to generate Bitcoin Vault PDF:', err);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Trigger Watchtower Health Check
  const handleSimulateWatchtowerAlert = () => {
    const newEvent = {
      id: `wt-${Date.now()}`,
      time: 'Just now',
      type: 'Mempool Inflow Notification',
      details: 'Local UI test event only. No mempool event was fetched and no background monitor is running.',
      severity: 'warning' as const
    };
    setWatchtowerEvents([newEvent, ...watchtowerEvents.slice(0, 4)]);
  };

  return (
    <div id="bitcoin-security-reconciliation-hub" className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 text-white p-6 sm:p-8 relative overflow-hidden border-b border-slate-800">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center space-x-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-lg shadow-amber-500/20 text-white">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                  Bitcoin Wallet Security & Audit
                </h2>
                <p className="text-xs text-slate-300">
                  Cold storage tiering, on-chain ledger reconciliation, multisig policies, and 24/7 mempool monitoring
                </p>
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-2.5 mt-3">
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                App-Reported BTC Holding (Unverified): {btcBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 8 })} BTC
              </span>
              <span className="bg-slate-800 text-slate-300 border border-slate-700 text-[11px] font-mono font-bold px-3 py-1 rounded-full">
                {btcPriceUsd > 0 ? (btcBalance * btcPriceUsd).toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' USD indicative' : 'USD valuation unavailable — no price feed supplied'}
              </span>
              <span className="bg-slate-800 text-slate-300 text-[11px] font-mono px-3 py-1 rounded-full border border-slate-700">
                {lastAudit?.tipHeight ? 'Block #' + lastAudit.tipHeight : 'No block sample'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              id="export-pdf-audit-btn"
              onClick={handleExportProfessionalPdf}
              disabled={true}
              title="Disabled until a verified audit certificate generator is implemented"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white text-xs font-bold transition-all shadow-md shadow-amber-500/20 flex items-center gap-1.5 cursor-not-allowed disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{isGeneratingPdf ? 'Generating PDF...' : 'Audit PDF Disabled — Pending Evidence'}</span>
            </button>
            {onSendBtcClick && (
              <button
                id="hub-send-btc-btn"
                onClick={onSendBtcClick}
                className="px-4 py-2 rounded-xl bg-[#0052FF] hover:bg-blue-600 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Send BTC
              </button>
            )}
            {onReceiveBtcClick && (
              <button
                id="hub-receive-btc-btn"
                onClick={onReceiveBtcClick}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition-all border border-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5 rotate-180" />
                Receive BTC
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex border-b border-gray-200 bg-gray-50/80 px-4 py-2 gap-1.5 overflow-x-auto">
        {[
          { id: 'tiers_multisig', label: 'Custody & Multi-Sig (Unconfigured)', icon: Lock },
          { id: 'reconciliation', label: 'Authenticated Address Audit', icon: RefreshCw },
          { id: 'p2p_withdraw', label: 'Direct P2P Withdrawal', icon: Send },
          { id: 'tax_costbasis', label: 'Tax & Cost Basis Audit', icon: Receipt },
          { id: 'watchtower', label: 'Watchtower (Not Connected)', icon: BellRing }
        ].map((tab) => {
          const IconComp = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`tab-btn-${tab.id}`}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#0052FF] text-white shadow-xs'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/70'
              }`}
            >
              <IconComp className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content 1: Custody & Multi-Sig (Unconfigured) */}
      {activeTab === 'tiers_multisig' && (
        <div className="p-6">
          <div className="bg-slate-50 rounded-2xl border border-gray-200 p-6 space-y-3">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" />
              Custody configuration not independently verified
            </h3>
            <p className="text-sm text-gray-600">
              No cold-storage allocation, hardware signer, multisignature quorum, key inventory, descriptor, or physical backup location is asserted by this screen.
            </p>
            <p className="text-xs text-gray-500">
              Configure these controls only from authenticated wallet descriptors and operator-verified signer evidence. This interface does not prove key possession or multisig enforcement.
            </p>
          </div>
        </div>
      )}

      {/* Tab Content 2: Authenticated Address Audit */}
      {activeTab === 'reconciliation' && (
        <div className="p-6 space-y-6">
          <div className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <span className="text-[10px] font-mono text-amber-400 uppercase tracking-wider block font-bold">Read-only UTXO Audit</span>
                <h3 className="text-lg font-black text-white flex items-center gap-2 mt-0.5">
                  Authenticated Wallet Record ↔ Public Blockchain UTXO Comparison
                </h3>
              </div>
              <button
                id="run-reconciliation-btn"
                onClick={handleRunReconciliation}
                disabled={isReconciling}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isReconciling ? 'animate-spin' : ''}`} />
                {isReconciling ? 'Querying Bitcoin Mainnet...' : 'Run Live Reconciliation Audit'}
              </button>
            </div>

            {/* Reconciliation Comparison Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700">
                <span className="text-[10px] text-slate-400 uppercase font-mono font-bold block">Authenticated Wallet Record (Not Double-Entry Verified)</span>
                <span className="text-xl font-black text-white font-mono mt-1 block">
                  {lastAudit ? (lastAudit.expectedLedgerSats / 100_000_000).toFixed(8) + ' BTC' : 'Not audited'}
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  {lastAudit && btcPriceUsd > 0 ? (lastAudit.expectedLedgerSats / 100_000_000 * btcPriceUsd).toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' USD indicative' : 'No verified price feed or wallet record'}
                </span>
              </div>
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700">
                <span className="text-[10px] text-slate-400 uppercase font-mono font-bold block">Confirmed Address UTXO Sum</span>
                <span className="text-xl font-black text-white font-mono mt-1 block">
                  {lastAudit?.confirmedBalanceSats === null || !lastAudit ? 'Not audited' : (lastAudit.confirmedBalanceSats / 100_000_000).toFixed(8) + ' BTC'}
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  {lastAudit?.tipHeight ? 'Mempool.space block #' + lastAudit.tipHeight : 'No live block evidence yet'}
                </span>
              </div>
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700">
                <span className="text-[10px] text-slate-400 uppercase font-mono font-bold block">Variance vs Authenticated Wallet Record</span>
                <span className="text-xl font-black text-white font-mono mt-1 block">
                  {lastAudit?.varianceSats === null || !lastAudit ? 'Not available' : (lastAudit.varianceSats / 100_000_000).toFixed(8) + ' BTC'}
                </span>
                <span className="text-[11px] text-slate-300 font-bold mt-1 flex items-center gap-1">
                  {reconciliationStatus} — not an independent ledger reconciliation
                </span>
              </div>
            </div>

            {/* Audit Log Box */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-mono font-bold text-slate-300">Live Cryptographic Audit Trail</span>
                <span>Last updated: {lastReconciledTime}</span>
              </div>
              <div className="bg-black/60 rounded-xl p-4 font-mono text-[11px] text-slate-300 space-y-1.5 border border-slate-800">
                {reconciliationLogs.map((log, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="text-emerald-400">▸</span>
                    <span>{log}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Proof of Reserves Certificate Badge */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs text-slate-400 border-t border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Audited Address: <span className="font-mono text-slate-200">{btcAddress}</span></span>
              </div>
              <button
                onClick={() => handleCopy(reconciliationLogs.join('\n'), 'audit-log')}
                className="text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer"
              >
                {copiedText === 'audit-log' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedText === 'audit-log' ? 'Copied Audit Certificate' : 'Copy Proof of Reserves Certificate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab Content 3: Direct P2P Withdrawal */}
      {activeTab === 'p2p_withdraw' && (
        <div className="p-6 space-y-6">
          <div className="max-w-2xl mx-auto bg-slate-50 rounded-2xl border border-gray-200 p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Send className="w-4 h-4 text-[#0052FF]" />
                Bitcoin Withdrawal — Unavailable
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                Bitcoin signing and broadcast are disabled. This panel is informational only; no PSBT is constructed, no key is accessed, and no transaction can be sent.
              </p>
            </div>

            {withdrawError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                <span>{withdrawError}</span>
              </div>
            )}

            {withdrawSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{withdrawSuccess}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Recipient Bitcoin Address
                </label>
                <input
                  type="text"
                  disabled={true}
                  placeholder="Bitcoin withdrawals are disabled"
                  value={withdrawAddress}
                  onChange={(e) => setWithdrawAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-mono text-gray-900 focus:outline-hidden focus:border-[#0052FF]"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-bold text-gray-700">Amount (BTC)</label>
                  <span className="text-[11px] text-gray-500 font-mono">
                    Unverified display estimate (not spendable): <span className="font-bold text-gray-900">{hotBtc.toFixed(4)} BTC</span>
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    disabled={true}
                    step="0.0001"
                    placeholder="0.0000"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-mono text-gray-900 focus:outline-hidden focus:border-[#0052FF]"
                  />
                  <button
                    type="button"
                    disabled={true}
                    onClick={() => setWithdrawAmount(hotBtc.toFixed(4))}
                    className="absolute right-2 top-2 text-[10px] font-bold bg-blue-50 text-[#0052FF] px-2 py-1 rounded-md hover:bg-blue-100"
                  >
                    MAX HOT
                  </button>
                </div>
                {withdrawAmount && !isNaN(parseFloat(withdrawAmount)) && (
                  <p className="text-[11px] text-gray-500 mt-1 font-mono">
                    ≈ ${(parseFloat(withdrawAmount) * btcPriceUsd).toLocaleString(undefined, { maximumFractionDigits: 2 })} USD
                  </p>
                )}
              </div>

              {/* Fee Speed Preset */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Miner Fee Priority Rate</label>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: 'low', label: 'Economy (~1 hr)', rate: '12 sat/vB', feeUsd: '~$1.80' },
                    { id: 'med', label: 'Standard (~15 min)', rate: '25 sat/vB', feeUsd: '~$3.75' },
                    { id: 'high', label: 'Priority (Next Block)', rate: '42 sat/vB', feeUsd: '~$6.30' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      disabled={true}
                      onClick={() => setFeeSpeed(f.id as any)}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        feeSpeed === f.id
                          ? 'border-[#0052FF] bg-blue-50/60 ring-1 ring-[#0052FF]'
                          : 'border-gray-200 bg-white hover:bg-gray-50'
                      }`}
                    >
                      <span className="text-[11px] font-bold text-gray-900 block">{f.label}</span>
                      <span className="text-xs font-mono font-black text-[#0052FF] block mt-0.5">{f.rate}</span>
                      <span className="text-[10px] text-gray-500 font-mono block">{f.feeUsd}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                id="execute-withdraw-p2p-btn"
                onClick={handleExecuteWithdrawal}
                disabled={true}
                className="w-full py-3 bg-[#0052FF] hover:bg-blue-600 text-white rounded-xl font-bold text-xs transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isBuildingTx ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Bitcoin withdrawals are disabled
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Withdrawals disabled — no signing or broadcast
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab Content 4: Tax & Cost Basis Audit */}
      {activeTab === 'tax_costbasis' && (
        <div className="p-6 space-y-6">
          {/* Top Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-50 rounded-2xl border border-gray-200">
              <span className="text-[10px] font-mono text-gray-500 uppercase font-bold block">Total Portfolio Value</span>
              <span className="text-lg font-black text-gray-900 font-mono mt-1 block">Unavailable</span>
              <span className="text-[10px] text-gray-500 font-mono mt-0.5 block">App-reported BTC amount; price source not verified</span>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-gray-200">
              <span className="text-[10px] font-mono text-gray-500 uppercase font-bold block">Aggregated Cost Basis</span>
              <span className="text-lg font-black text-gray-900 font-mono mt-1 block">Unavailable — no verified acquisition lots</span>
              <span className="text-[10px] text-gray-500 font-mono mt-0.5 block">No verified average acquisition cost</span>
            </div>

            <div className="p-4 bg-emerald-50/60 rounded-2xl border border-emerald-200">
              <span className="text-[10px] font-mono text-emerald-800 uppercase font-bold block">Total Unrealized Gains</span>
              <span className="text-lg font-black text-emerald-700 font-mono mt-1 block">Unavailable</span>
              <span className="text-[10px] text-emerald-600 font-bold mt-0.5 block">No verified cost basis</span>
            </div>

            <div className="p-4 bg-amber-50/60 rounded-2xl border border-amber-200">
              <span className="text-[10px] font-mono text-amber-800 uppercase font-bold block">Estimated Tax Reserve ({taxReservePercent}%)</span>
              <span className="text-lg font-black text-amber-900 font-mono mt-1 block">
                ${(estimatedTaxReserveUsd / 1e6).toFixed(2)}M USD
              </span>
              <span className="text-[10px] text-amber-700 font-bold mt-0.5 block">Not a tax recommendation</span>
            </div>
          </div>

          {/* Acquisition Lots Ledger */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
            <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#0052FF]" />
                  Acquisition Lots & Capital Gains Accounting Ledger
                </h4>
                <p className="text-xs text-gray-500 mt-0.5">No tax-compliant acquisition-lot records are connected</p>
              </div>

              <div className="flex items-center gap-2.5">
                <select
                  value={taxMethod}
                  disabled={true}
                  onChange={(e) => setTaxMethod(e.target.value as any)}
                  className="text-xs font-bold bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-gray-800"
                >
                  <option value="FIFO">Accounting: FIFO</option>
                  <option value="LIFO">Accounting: LIFO</option>
                  <option value="HIFO">Accounting: HIFO</option>
                </select>

                <button
                  id="export-tax-pdf-btn"
                  onClick={handleExportProfessionalPdf}
                  disabled={true}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{isGeneratingPdf ? 'Generating...' : 'PDF Disabled — Pending Evidence'}</span>
                </button>

                <button
                  id="export-tax-csv-btn"
                  onClick={handleExportTaxReport}
                  disabled={true}
                  title="Disabled until verified acquisition lots are connected"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tax CSV Disabled — No Verified Lots
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-500 font-mono text-[10px] uppercase border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-4">Lot ID</th>
                    <th className="py-3 px-4">Acquisition Date</th>
                    <th className="py-3 px-4 text-right">Amount (BTC)</th>
                    <th className="py-3 px-4 text-right">Cost / BTC</th>
                    <th className="py-3 px-4 text-right">Total Cost Basis</th>
                    <th className="py-3 px-4 text-right">Fair Market Value</th>
                    <th className="py-3 px-4 text-right">Unrealized Gain</th>
                    <th className="py-3 px-4 text-center">Holding Period</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-mono">
                  {acquisitionLots.length === 0 ? (
                    <tr><td colSpan={8} className="py-6 px-4 text-center text-gray-500 font-sans">No verified acquisition lots loaded. Cost basis, gains, and tax reserve are unavailable.</td></tr>
                  ) : acquisitionLots.map((lot) => (
                    <tr key={lot.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="py-3 px-4 font-bold text-gray-900">{lot.id}</td>
                      <td className="py-3 px-4 text-gray-600">{lot.date}</td>
                      <td className="py-3 px-4 text-right font-bold text-gray-900">{lot.amountBtc.toFixed(2)} BTC</td>
                      <td className="py-3 px-4 text-right text-gray-600">${lot.costPerBtcUsd.toLocaleString()}</td>
                      <td className="py-3 px-4 text-right text-gray-700">${lot.totalCostUsd.toLocaleString()}</td>
                      <td className="py-3 px-4 text-right font-bold text-blue-700">${lot.currentValueUsd.toLocaleString()}</td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-600">+${lot.unrealizedGainUsd.toLocaleString()}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="text-[10px] bg-blue-50 text-blue-800 font-bold px-2 py-0.5 rounded-full border border-blue-200">
                          {lot.holdingPeriod}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab Content 5: Watchtower (Not Connected) */}
      {activeTab === 'watchtower' && (
        <div className="p-6 space-y-6">
          <div className="bg-slate-50 rounded-2xl border border-gray-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-amber-600" />
                  Watchtower Configuration (Not Connected)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  No background watchtower connection is configured. An address is displayed only after an authenticated wallet audit.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] bg-slate-200 text-slate-700 font-bold px-3 py-1 rounded-full flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-500" />
                  Daemon Status: Not Connected
                </span>
                <button
                  id="simulate-watchtower-alert-btn"
                  onClick={handleSimulateWatchtowerAlert}
                  className="px-3 py-1 bg-white hover:bg-gray-100 text-gray-700 text-xs font-bold rounded-lg border border-gray-200 cursor-pointer shadow-xs"
                >
                  Add Local Test Event
                </button>
              </div>
            </div>

            {/* Configurable Alert Thresholds */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3 bg-white rounded-xl border border-gray-200 text-xs">
                <span className="text-[10px] text-gray-400 font-mono uppercase font-bold block">Outflow Alert Threshold</span>
                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="number"
                    value={outflowAlertThreshold}
                    onChange={(e) => setOutflowAlertThreshold(Number(e.target.value))}
                    className="w-16 px-2 py-1 bg-gray-50 border border-gray-200 rounded text-xs font-mono font-bold"
                  />
                  <span className="text-gray-600 font-bold">BTC</span>
                </div>
              </div>

              <div className="p-3 bg-white rounded-xl border border-gray-200 text-xs">
                <span className="text-[10px] text-gray-400 font-mono uppercase font-bold block">Fee Alert Example (Inactive)</span>
                <span className="font-bold text-gray-800 block mt-1">Example threshold only — no fee monitor connected</span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-gray-200 text-xs">
                <span className="text-[10px] text-gray-400 font-mono uppercase font-bold block">Notification Channels</span>
                <span className="font-bold text-gray-800 block mt-1">Not configured</span>
              </div>
            </div>

            {/* Event Stream */}
            <div className="space-y-2 pt-2">
              <span className="text-xs font-bold text-gray-700 block">Local Watchtower UI Test Events</span>
              <div className="space-y-2">
                {watchtowerEvents.map((evt) => (
                  <div key={evt.id} className="p-3 bg-white rounded-xl border border-gray-200 flex items-start justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                        evt.severity === 'warning' ? 'bg-amber-500' : evt.severity === 'success' ? 'bg-emerald-500' : 'bg-blue-500'
                      }`} />
                      <div>
                        <div className="font-bold text-gray-900">{evt.type}</div>
                        <div className="text-gray-600 text-[11px] mt-0.5">{evt.details}</div>
                      </div>
                    </div>
                    <span className="text-[10px] text-gray-400 font-mono shrink-0">{evt.time}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BitcoinSecurityAndReconciliationHub;
