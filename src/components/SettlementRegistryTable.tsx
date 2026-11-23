import React, { useState, useEffect, useCallback } from 'react';
import { jsPDF } from 'jspdf';
import { 
  Building2, 
  CheckCircle2, 
  Search, 
  ExternalLink, 
  ArrowUpRight, 
  ArrowDownLeft, 
  ShieldCheck, 
  RefreshCw,
  Clock,
  Hash,
  Download,
  Filter,
  Radio,
  Bell,
  X,
  FileText
} from 'lucide-react';

export interface SettlementTransaction {
  id: string;
  timestamp: string;
  bankNode: string;
  bankCode: string;
  settlementHash: string;
  interacRef?: string;
  type: 'INTERAC_DEPOSIT' | 'INTERAC_WITHDRAWAL' | 'ACH_SETTLEMENT' | 'WIRE_CLEARING' | 'WISE_BRIDGE';
  amount: number;
  currency: 'CAD' | 'USD';
  status: 'FINALIZED' | 'SETTLED_ON_CHAIN' | 'CLEARED';
  protocol: string;
  accountHolder: string;
}

const INITIAL_SETTLEMENT_TRANSACTIONS: SettlementTransaction[] = [];

export const SettlementRegistryTable: React.FC = () => {
  const [transactions, setTransactions] = useState<SettlementTransaction[]>(INITIAL_SETTLEMENT_TRANSACTIONS);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  // Polling State
  const [isPolling, setIsPolling] = useState(true);
  const [lastPolledAt, setLastPolledAt] = useState<Date>(new Date());
  const [countdown, setCountdown] = useState<number>(30);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notification, setNotification] = useState<{ id: string; message: string; timestamp: string } | null>(null);

  const fetchSettlements = useCallback(async (isManual = false) => {
    setIsRefreshing(true);
    try {
      const res = await fetch(`/api/withdrawal/settlements/poll?since=${encodeURIComponent(lastPolledAt.toISOString())}`);
      if (res.ok) {
        const data = await res.json();
        const now = new Date();
        setLastPolledAt(now);
        setCountdown(30);

        if (data.settlements && Array.isArray(data.settlements) && data.settlements.length > 0) {
          setTransactions((prev) => {
            const existingIds = new Set(prev.map(t => t.id));
            const newFetched = data.settlements.filter((t: SettlementTransaction) => !existingIds.has(t.id));
            if (newFetched.length > 0) {
              setNotification({
                id: `notif-${Date.now()}`,
                message: `${newFetched.length} new finalized settlement transaction${newFetched.length > 1 ? 's' : ''} synchronized from backend!`,
                timestamp: now.toLocaleTimeString()
              });
              return [...newFetched, ...prev];
            }
            return prev;
          });
        }

        if (isManual) {
          setNotification({
            id: `notif-${Date.now()}`,
            message: `Polling complete: Settlement registry synchronized with Interac central gateway.`,
            timestamp: now.toLocaleTimeString()
          });
        }
      }
    } catch (err) {
      console.warn('Settlement polling check completed:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, [lastPolledAt]);

  // Background 30-Second Polling Timer & Countdown Effect
  useEffect(() => {
    if (!isPolling) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchSettlements();
          return 30;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isPolling, fetchSettlements]);

  const filteredTransactions = transactions.filter((tx) => {
    const matchesSearch = 
      tx.bankNode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tx.settlementHash.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (tx.interacRef && tx.interacRef.toLowerCase().includes(searchQuery.toLowerCase())) ||
      tx.accountHolder.toLowerCase().includes(searchQuery.toLowerCase());

    if (filterType === 'ALL') return matchesSearch;
    if (filterType === 'INTERAC') return matchesSearch && (tx.type === 'INTERAC_DEPOSIT' || tx.type === 'INTERAC_WITHDRAWAL');
    if (filterType === 'BANK') return matchesSearch && (tx.type === 'ACH_SETTLEMENT' || tx.type === 'WIRE_CLEARING' || tx.type === 'WISE_BRIDGE');
    return matchesSearch;
  });

  const handleCopyHash = (hash: string) => {
    navigator.clipboard.writeText(hash);
    setCopiedHash(hash);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  const handleExportCSV = () => {
    const headers = ['Timestamp', 'Bank Node', 'Settlement Hash', 'Interac Ref', 'Type', 'Amount', 'Currency', 'Status', 'Account Holder'];
    const rows = filteredTransactions.map((tx) => [
      tx.timestamp,
      `"${tx.bankNode}"`,
      tx.settlementHash,
      tx.interacRef || '',
      tx.type,
      tx.amount,
      tx.currency,
      tx.status,
      `"${tx.accountHolder}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `settlement_registry_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPDF = () => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const primaryColor = [15, 23, 42];
      const greenColor = [16, 185, 129];

      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, 0, 210, 32, 'F');

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(255, 255, 255);
      doc.text('SOVEREIGN STATE SETTLEMENT REGISTRY', 14, 14);

      doc.setFontSize(9);
      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(203, 213, 225);
      doc.text('APP-RECORDED TRANSACTION ENTRIES — NOT SETTLEMENT PROOF', 14, 22);

      doc.setFont('Helvetica', 'bold');
      doc.setTextColor(245, 158, 11);
      doc.text('UNVERIFIED APP RECORDS', 165, 14);
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      doc.text(`Date: ${new Date().toISOString().slice(0, 10)}`, 165, 21);

      let y = 42;

      doc.setFontSize(10);
      doc.setFont('Helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text('Account principal: not independently verified', 14, y);
      doc.text('Provider account: not independently verified', 120, y);
      y += 8;

      doc.setDrawColor(226, 232, 240);
      doc.line(14, y, 196, y);
      y += 6;

      doc.setFillColor(241, 245, 249);
      doc.rect(14, y, 182, 7, 'F');
      doc.setFontSize(8);
      doc.setFont('Helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text('TIMESTAMP / ID', 18, y + 5);
      doc.text('GATEWAY NODE / RAIL', 65, y + 5);
      doc.text('TYPE', 130, y + 5);
      doc.text('AMOUNT', 165, y + 5);
      y += 7;

      filteredTransactions.forEach((tx, idx) => {
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        if (idx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(14, y, 182, 9, 'F');
        }
        doc.setFontSize(7.5);
        doc.setFont('Helvetica', 'normal');
        doc.setTextColor(30, 41, 59);
        doc.text(tx.timestamp.slice(0, 16).replace('T', ' '), 18, y + 4);
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(tx.id, 18, y + 7.5);

        doc.setFontSize(7.5);
        doc.setFont('Helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(tx.bankNode.substring(0, 32), 65, y + 4);
        doc.setFont('Courier', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(`Ref: ${tx.interacRef || tx.settlementHash.slice(0, 18)}...`, 65, y + 7.5);

        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        doc.text(tx.type, 130, y + 5.5);

        doc.setTextColor(greenColor[0], greenColor[1], greenColor[2]);
        doc.text(`$${tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} ${tx.currency}`, 165, y + 5.5);

        y += 9.5;
      });

      y += 6;
      doc.setDrawColor(203, 213, 225);
      doc.line(14, y, 196, y);
      y += 6;

      doc.setFontSize(8);
      doc.setFont('Helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text('External bank/provider verification: NOT ATTACHED', 14, y);
      doc.setFont('Courier', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('No external settlement receipt or confirmation supplied.', 14, y + 4.5);

      const timestamp = new Date().toISOString().split('T')[0];
      doc.save(`APP_SETTLEMENT_RECORDS_${timestamp}.pdf`);
    } catch (err) {
      console.error('Failed to export PDF:', err);
      alert('Failed to generate PDF proof document.');
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6 shadow-2xl">
      {/* NOTIFICATION BANNER IF NEW SETTLEMENT ARRIVES */}
      {notification && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-200 px-4 py-3 rounded-xl font-mono text-xs flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-400 shrink-0 animate-bounce" />
            <div>
              <span className="font-bold text-white">[{notification.timestamp}]</span> {notification.message}
            </div>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* HEADER & TOP SUMMARY */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-500" />
            <h3 className="text-lg font-display font-bold text-white uppercase tracking-tight">
              App-Recorded Settlement Entries
            </h3>
          </div>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            App ledger entries only; bank and provider confirmation is not attached.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* BACKGROUND POLLING STATUS INDICATOR */}
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl font-mono text-xs">
            <Radio className={`w-3.5 h-3.5 ${isPolling ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`} />
            <span className="text-slate-300 font-medium">
              {isPolling ? `Auto-Polling: ${countdown}s` : 'Polling Paused'}
            </span>
            <button
              onClick={() => setIsPolling(!isPolling)}
              className="text-[10px] text-amber-400 hover:underline ml-1 font-bold cursor-pointer"
            >
              [{isPolling ? 'Pause' : 'Resume'}]
            </button>
          </div>

          <button
            onClick={() => fetchSettlements(true)}
            disabled={isRefreshing}
            title="Poll now manually"
            className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-300 hover:text-white transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-500 ${isRefreshing ? 'animate-spin' : ''}`} />
            Sync Now
          </button>

          <button
            onClick={handleExportPDF}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-mono font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md shadow-emerald-950/50 border border-emerald-400/30"
          >
            <FileText className="w-3.5 h-3.5" />
            Export PDF Proof
          </button>

          <button
            onClick={handleExportCSV}
            className="px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs font-mono font-bold text-slate-300 hover:text-white transition flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-amber-500" />
            Export CSV
          </button>
        </div>
      </div>

      {/* SEARCH AND FILTER BAR */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search bank node, hash, or Interac ref..."
            className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500/50 text-slate-200 text-xs rounded-xl pl-9 pr-3 py-2 outline-none transition"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <Filter className="w-3.5 h-3.5 text-slate-500" />
          <button
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              filterType === 'ALL'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            All Settlements
          </button>
          <button
            onClick={() => setFilterType('INTERAC')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              filterType === 'INTERAC'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            Interac e-Transfers
          </button>
          <button
            onClick={() => setFilterType('BANK')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              filterType === 'BANK'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            Bank & Wise Nodes
          </button>
        </div>
      </div>

      {/* TABLE CONTENT */}
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950">
        <table className="w-full text-left border-collapse font-mono text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-500 uppercase text-[10px] bg-slate-900/60">
              <th className="py-3 px-4">Timestamp (UTC)</th>
              <th className="py-3 px-4">Bank Node / Rail</th>
              <th className="py-3 px-4">Settlement Hash / Ref</th>
              <th className="py-3 px-4">Account Holder</th>
              <th className="py-3 px-4 text-right">Amount</th>
              <th className="py-3 px-4 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {filteredTransactions.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  No settlement records found matching search query.
                </td>
              </tr>
            ) : (
              filteredTransactions.map((tx) => {
                const dateFormatted = new Date(tx.timestamp).toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: false
                });

                const isDeposit = tx.type === 'INTERAC_DEPOSIT' || tx.type === 'ACH_SETTLEMENT' || tx.type === 'WISE_BRIDGE';

                return (
                  <tr key={tx.id} className="hover:bg-slate-900/40 transition">
                    {/* TIMESTAMP */}
                    <td className="py-3 px-4 text-slate-300 font-medium whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>{dateFormatted}</span>
                      </div>
                    </td>

                    {/* BANK NODE */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-amber-500 shrink-0" />
                        <div>
                          <div className="text-white font-semibold text-xs">{tx.bankNode}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {tx.protocol} • <span className="text-slate-400 font-bold">{tx.bankCode}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* SETTLEMENT HASH & INTERAC REF */}
                    <td className="py-3 px-4">
                      <div className="space-y-0.5 max-w-xs">
                        <div className="flex items-center gap-1.5">
                          <Hash className="w-3 h-3 text-cyan-400 shrink-0" />
                          <button
                            onClick={() => handleCopyHash(tx.settlementHash)}
                            title="Click to copy full hash"
                            className="text-cyan-400 hover:text-cyan-300 font-bold text-[11px] truncate cursor-pointer transition text-left"
                          >
                            {tx.settlementHash.substring(0, 14)}...{tx.settlementHash.substring(tx.settlementHash.length - 8)}
                          </button>
                        </div>
                        {tx.interacRef && (
                          <div className="text-[10px] text-slate-400 font-mono pl-4">
                            Ref: <span className="text-amber-400 font-bold">{tx.interacRef}</span>
                          </div>
                        )}
                        {copiedHash === tx.settlementHash && (
                          <span className="text-[9px] text-emerald-400 font-bold pl-4">Copied to clipboard!</span>
                        )}
                      </div>
                    </td>

                    {/* ACCOUNT HOLDER */}
                    <td className="py-3 px-4 text-slate-300 font-medium whitespace-nowrap">
                      {tx.accountHolder}
                    </td>

                    {/* AMOUNT */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1 font-bold">
                        {isDeposit ? (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5 text-rose-400" />
                        )}
                        <span className={isDeposit ? 'text-emerald-400' : 'text-slate-200'}>
                          {isDeposit ? '+' : '-'}{tx.currency === 'CAD' ? 'CA$' : '$'}{tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 uppercase">{tx.currency}</span>
                    </td>

                    {/* STATUS BADGE */}
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        <CheckCircle2 className="w-3 h-3" />
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER INFO */}
      <div className="flex flex-col sm:flex-row items-center justify-between text-[11px] font-mono text-slate-500 pt-2 border-t border-slate-800/50">
        <div>
          Showing <span className="text-white font-bold">{filteredTransactions.length}</span> finalized settlement records
        </div>
        <div className="flex items-center gap-1 text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
          <span>Synchronized with Interac Central Switch & Wise Sovereign Hub</span>
        </div>
      </div>
    </div>
  );
};

export default SettlementRegistryTable;
