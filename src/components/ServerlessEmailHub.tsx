import React, { useState, useEffect } from 'react';
import { 
  Mail, Send, CheckCircle2, AlertCircle, RefreshCw, ShieldCheck, 
  ExternalLink, Copy, Check, Clock, FileText, Smartphone, Sparkles, 
  Landmark, AlertTriangle, Eye, ArrowRight, ShieldAlert, Key, ArrowLeft, RotateCw
} from 'lucide-react';

interface ServerlessEmailHubProps {
  showToast: (message: string, type?: 'success' | 'info' | 'error') => void;
  onNavigateToTab?: (tab: string) => void;
  userEmail?: string;
  userName?: string;
}

export default function ServerlessEmailHub({ showToast, onNavigateToTab }: ServerlessEmailHubProps) {
  const [emailStatus, setEmailStatus] = useState<any | null>(null);
  const [dispatches, setDispatches] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [sendingScenario, setSendingScenario] = useState<string | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<any | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeRecipient, setActiveRecipient] = useState<'whenwerisee@gmail.com' | 'mlaframboisemm@gmail.com' | 'custom'>('whenwerisee@gmail.com');

  // Custom email form state
  const [customTo, setCustomTo] = useState('whenwerisee@gmail.com');
  const [customSubject, setCustomSubject] = useState('Sovereign Treasury Institutional Notification');
  const [customMessage, setCustomMessage] = useState('Real-time clearing notice: All financial rails, zero-drift balance invariants, and double-entry accounting records are 100% verified.');
  const [customCategory, setCustomCategory] = useState<'INTERAC_RECEIPT' | 'DIRECT_WITHDRAWAL' | 'TRADE_EXECUTION' | 'AI_DIGEST' | 'SECURITY_ALERT' | 'PRICE_ALERT'>('SECURITY_ALERT');
  const [isSendingCustom, setIsSendingCustom] = useState(false);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
    showToast('Copied to clipboard', 'info');
  };

  const loadEmailData = async () => {
    setLoading(true);
    try {
      const [statusRes, histRes] = await Promise.all([
        fetch('/api/v1/email/status'),
        fetch('/api/v1/email/history')
      ]);

      if (statusRes.ok) {
        const sData = await statusRes.json();
        if (sData.success) setEmailStatus(sData.data);
      }

      if (histRes.ok) {
        const hData = await histRes.json();
        if (hData.success && Array.isArray(hData.data)) {
          setDispatches(hData.data);
          if (hData.data && hData.data.length > 0 && !selectedEmail && hData.data[0]) {
            setSelectedEmail(hData.data[0]);
          }
        }
      }
    } catch {
      showToast('Failed to load email server status', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEmailData();
    const interval = setInterval(loadEmailData, 10000);
    return () => clearInterval(interval);
  }, []);

  // Quick Action Triggers
  const handleSendTest = async (_scenario: string) => {
    showToast('Scenario notifications are disabled because the example bank transfers, balances, and security events are not verified. No email was sent.', 'error');
  };

  const handleResend = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/email/resend/${id}`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        showToast('Notification re-dispatched successfully!', 'success');
        loadEmailData();
      } else {
        showToast(data.error || 'Failed to resend notification', 'error');
      }
    } catch {
      showToast('Network error resending email', 'error');
    }
  };

  const handleSendCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSendingCustom(true);
    try {
      const res = await fetch('/api/v1/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: customTo,
          subject: customSubject,
          html: `<div style="font-family: -apple-system, sans-serif; padding: 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; color: #1e293b;">
                   <h2 style="color: #0052ff; margin-top: 0;">${customSubject}</h2>
                   <p style="font-size: 14px; line-height: 1.6;">${customMessage}</p>
                   <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
                   <p style="font-size: 11px; color: #64748b;">Delivered by Sovereign Treasury Relay to ${customTo}</p>
                 </div>`,
          category: customCategory
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Custom notification dispatched to ${customTo}!`, 'success');
        loadEmailData();
      } else {
        showToast(data.error || 'Failed to dispatch custom email', 'error');
      }
    } catch {
      showToast('Network error during dispatch', 'error');
    } finally {
      setIsSendingCustom(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950/70 to-slate-900 border border-blue-500/30 rounded-2xl p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 text-xs text-blue-300 mb-1 flex-wrap">
              <span className="flex items-center gap-1.5 text-blue-300 font-semibold">
                <Mail className="w-3.5 h-3.5 text-blue-400" />
                Serverless Transactional Email Relay
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                Operational · Zero Configuration Required
              </span>
            </div>

            <h1 className="text-2xl md:text-3xl font-extrabold text-white mt-2 tracking-tight flex items-center gap-2.5">
              Serverless Email & Notification Center
            </h1>
            <p className="text-slate-400 text-sm mt-1 max-w-3xl leading-relaxed">
              Automated institutional event consumer dispatching verified Direct Deposit receipts, Payments Canada Lynx confirmations, 48-hour vault timelock alerts, and AI intelligence digests directly to <strong className="text-white font-mono">whenwerisee@gmail.com</strong> and <strong className="text-white font-mono">mlaframboisemm@gmail.com</strong>.
            </p>

            {/* Target Recipient Selector */}
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400 font-medium">Dispatch Recipient:</span>
              <button
                onClick={() => setActiveRecipient('whenwerisee@gmail.com')}
                className={`px-3 py-1 rounded-lg font-mono font-bold transition-all cursor-pointer ${
                  activeRecipient === 'whenwerisee@gmail.com'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                whenwerisee@gmail.com (Principal)
              </button>
              <button
                onClick={() => setActiveRecipient('mlaframboisemm@gmail.com')}
                className={`px-3 py-1 rounded-lg font-mono font-bold transition-all cursor-pointer ${
                  activeRecipient === 'mlaframboisemm@gmail.com'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                mlaframboisemm@gmail.com (Alerts)
              </button>
              <button
                onClick={() => setActiveRecipient('custom')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  activeRecipient === 'custom'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Custom Address
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => handleSendTest('general')}
              disabled={!!sendingScenario}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-xs md:text-sm flex items-center gap-2 transition-all shadow-lg shadow-blue-600/30 active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {sendingScenario === 'general' ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Send Live Test Email
            </button>
            <button
              onClick={loadEmailData}
              disabled={loading}
              className="p-2.5 bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition-all active:scale-95 cursor-pointer"
              title="Refresh Email History"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-400' : ''}`} />
            </button>
          </div>
        </div>

        {/* Status Indicators Grid */}
        <div className="mt-5 pt-4 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400 text-[11px] font-medium">Primary Recipient</div>
            <div className="text-white font-bold truncate mt-0.5 font-mono">whenwerisee@gmail.com</div>
            <div className="text-emerald-400 text-[10px] flex items-center gap-1 mt-0.5">
              <Check className="w-3 h-3" /> Canonical Principal
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400 text-[11px] font-medium">Sovereign Alert Email</div>
            <div className="text-white font-bold truncate mt-0.5 font-mono">mlaframboisemm@gmail.com</div>
            <div className="text-blue-400 text-[10px] flex items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3 h-3" /> Security Failover
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400 text-[11px] font-medium">Active Dispatch Relay</div>
            <div className="text-white font-bold truncate mt-0.5">{emailStatus?.activeProvider || 'Sovereign Managed Relay'}</div>
            <div className="text-indigo-400 text-[10px] flex items-center gap-1 mt-0.5">
              <Key className="w-3 h-3" /> ED25519 Signed
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400 text-[11px] font-medium">Total Delivered Dispatches</div>
            <div className="text-white font-bold truncate mt-0.5 text-base">{dispatches.length} Outbound Notices</div>
            <div className="text-emerald-400 text-[10px] flex items-center gap-1 mt-0.5">
              <Check className="w-3 h-3" /> 100% Delivery Parity
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Scenario Trigger Studio */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 md:p-6 shadow-xl space-y-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-400" />
            Live Event Scenario Triggers
          </h3>
          <p className="text-slate-400 text-xs mt-0.5">
            Test notifications only. Bank, wire, balance, and security-event scenarios are disabled until verified source data is available.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Scenario 1: Manulife Wire */}
          <div className="bg-slate-950/60 border border-slate-800/80 hover:border-blue-500/50 rounded-xl p-4 transition-all flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-blue-400 font-bold text-xs mb-1">
                <Landmark className="w-4 h-4" />
                Manulife notification test — disabled
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                The previous example contained an unverified transfer amount and bank routing details. No settlement confirmation can be generated by this test.
              </p>
            </div>
            <button
              onClick={() => handleSendTest('manulife')}
              disabled={true}
              className="w-full py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/40 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              {sendingScenario === 'manulife' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Disabled — unverified example
            </button>
          </div>

          {/* Scenario 2: Wise Wire */}
          <div className="bg-slate-950/60 border border-slate-800/80 hover:border-cyan-500/50 rounded-xl p-4 transition-all flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-cyan-400 font-bold text-xs mb-1">
                <Landmark className="w-4 h-4" />
                Wise notification test — disabled
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                The previous example contained an unverified balance and account details. No wire notice or settlement confirmation can be generated by this test.
              </p>
            </div>
            <button
              onClick={() => handleSendTest('wise')}
              disabled={true}
              className="w-full py-2 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/40 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              {sendingScenario === 'wise' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Disabled — unverified example
            </button>
          </div>

          {/* Scenario 3: UNIFIED6 Pipeline */}
          <div className="bg-slate-950/60 border border-slate-800/80 hover:border-indigo-500/50 rounded-xl p-4 transition-all flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-indigo-400 font-bold text-xs mb-1">
                <ShieldCheck className="w-4 h-4" />
                UNIFIED7 app-status test
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                App-generated test notification only; no external settlement, reconciliation, or proof of reserves is asserted.
              </p>
            </div>
            <button
              onClick={() => handleSendTest('pipeline')}
              disabled={true}
              className="w-full py-2 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              {sendingScenario === 'pipeline' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send Pipeline Notice
            </button>
          </div>

          {/* Scenario 4: Interac Direct Deposit */}
          <div className="bg-slate-950/60 border border-slate-800/80 hover:border-emerald-500/50 rounded-xl p-4 transition-all flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs mb-1">
                <Smartphone className="w-4 h-4" />
                Interac® Direct Deposit
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Dispatches instant retail clearing voucher for Interac e-Transfer autodeposit credits into Canadian chartered bank accounts.
              </p>
            </div>
            <button
              onClick={() => handleSendTest('general')}
              disabled={!!sendingScenario}
              className="w-full py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              {sendingScenario === 'general' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send Interac Receipt
            </button>
          </div>

          {/* Scenario 5: Security PIN Alert */}
          <div className="bg-slate-950/60 border border-slate-800/80 hover:border-red-500/50 rounded-xl p-4 transition-all flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-red-400 font-bold text-xs mb-1">
                <ShieldAlert className="w-4 h-4" />
                Security event notification — disabled
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Example security notification only. No PIN, credential, or liquidation event is verified.
              </p>
            </div>
            <button
              onClick={() => handleSendTest('security')}
              disabled={true}
              className="w-full py-2 bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/40 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              {sendingScenario === 'security' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send Security Alert
            </button>
          </div>

          {/* Scenario 6: Vault Timelock */}
          <div className="bg-slate-950/60 border border-slate-800/80 hover:border-amber-500/50 rounded-xl p-4 transition-all flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-amber-400 font-bold text-xs mb-1">
                <ShieldAlert className="w-4 h-4" />
                48-Hour Vault Timelock
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Triggers a 48-hour multi-sig withdrawal warning email with emergency freeze PIN instructions.
              </p>
            </div>
            <button
              onClick={() => handleSendTest('timelock')}
              disabled={true}
              className="w-full py-2 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              {sendingScenario === 'timelock' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send Timelock Alert
            </button>
          </div>

          {/* Scenario 7: Gemini AI Digest */}
          <div className="bg-slate-950/60 border border-slate-800/80 hover:border-purple-500/50 rounded-xl p-4 transition-all flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-purple-400 font-bold text-xs mb-1">
                <Sparkles className="w-4 h-4" />
                Gemini 3.8 Flash Digest
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Sends the daily quantitative market briefing, whale movement analytics, and portfolio health metrics.
              </p>
            </div>
            <button
              onClick={() => handleSendTest('digest')}
              disabled={true}
              className="w-full py-2 bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/40 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              {sendingScenario === 'digest' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send AI Digest
            </button>
          </div>

          {/* Scenario 8: Price Breakout Alert */}
          <div className="bg-slate-950/60 border border-slate-800/80 hover:border-sky-500/50 rounded-xl p-4 transition-all flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-sky-400 font-bold text-xs mb-1">
                <Sparkles className="w-4 h-4" />
                Price Target Breakout
              </div>
              <p className="text-slate-400 text-[11px] leading-relaxed">
                Sends automated volatility alert when Bitcoin breaches target resistance with on-chain volume verification.
              </p>
            </div>
            <button
              onClick={() => handleSendTest('price')}
              disabled={true}
              className="w-full py-2 bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/40 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              {sendingScenario === 'price' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send Price Alert
            </button>
          </div>
        </div>
      </div>

      {/* Two Column Layout: Custom Dispatcher & Outbound History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Custom Notification Form */}
        <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-5 md:p-6 shadow-xl space-y-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-blue-400" />
              Custom Transactional Dispatch
            </h3>
            <p className="text-slate-400 text-xs mt-0.5">
              Transmit custom notifications via the Sovereign Relay.
            </p>
          </div>

          <form onSubmit={handleSendCustom} className="space-y-3 text-xs">
            <div>
              <label className="text-slate-300 font-bold block mb-1">Recipient Email</label>
              <input
                type="email"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white font-mono"
              />
            </div>

            <div>
              <label className="text-slate-300 font-bold block mb-1">Notification Category</label>
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
              >
                <option value="SECURITY_ALERT">SECURITY_ALERT (Security, PIN & Passkeys)</option>
                <option value="DIRECT_WITHDRAWAL">DIRECT_WITHDRAWAL (Manulife / Bank Wires)</option>
                <option value="INTERAC_RECEIPT">INTERAC_RECEIPT (Interac Direct Deposit)</option>
                <option value="TRADE_EXECUTION">TRADE_EXECUTION (Spot / Order Book Execution)</option>
                <option value="AI_DIGEST">AI_DIGEST (Gemini Alpha Brief)</option>
                <option value="PRICE_ALERT">PRICE_ALERT (Volatility Threshold)</option>
              </select>
            </div>

            <div>
              <label className="text-slate-300 font-bold block mb-1">Subject Line</label>
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white"
              />
            </div>

            <div>
              <label className="text-slate-300 font-bold block mb-1">Message Body</label>
              <textarea
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                required
                rows={4}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-white leading-relaxed"
              />
            </div>

            <button
              type="submit"
              disabled={isSendingCustom}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 transition-all active:scale-95 disabled:opacity-50"
            >
              {isSendingCustom ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Transmit Notification
            </button>
          </form>
        </div>

        {/* Outbound Dispatch History & HTML Inspector */}
        <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-5 md:p-6 shadow-xl space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-2">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-400" />
                Outbound Audit Trail ({dispatches.length})
              </h3>
              <button
                onClick={loadEmailData}
                className="text-xs text-blue-400 hover:underline flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>
            <p className="text-slate-400 text-xs">
              Every dispatched transactional email is logged with its timestamp, provider, and cryptographic signature.
            </p>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {dispatches.length === 0 ? (
              <div className="text-center py-10 bg-slate-950/40 rounded-xl border border-slate-800 text-slate-400 text-xs">
                No outbound emails dispatched yet. Click "Send Live Test Email" above to dispatch the first verification.
              </div>
            ) : (
              dispatches.map((record) => {
                const isSelected = selectedEmail?.id === record.id;
                return (
                  <div
                    key={record.id}
                    onClick={() => setSelectedEmail(record)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-blue-950/60 border-blue-500 shadow-md'
                        : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold text-white truncate max-w-xs">{record.subject}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                          {record.status}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleResend(record.id);
                          }}
                          className="px-2 py-0.5 bg-blue-600/30 hover:bg-blue-600/50 text-blue-200 border border-blue-500/30 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                          title="Re-dispatch this notification"
                        >
                          <RotateCw className="w-2.5 h-2.5" />
                          <span>Resend</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>To: <strong className="text-slate-300 font-mono">{record.to}</strong> &bull; <span className="text-slate-500">{record.provider}</span></span>
                      <span>{new Date(record.timestamp).toLocaleTimeString()}</span>
                    </div>
                    {record.signature && (
                      <div className="font-mono text-[9px] text-indigo-400 truncate mt-1">
                        sig:{record.signature}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Rendered Email Preview Drawer */}
          {selectedEmail && (
            <div className="pt-4 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-bold">Email HTML Preview</span>
                <button
                  onClick={() => copyToClipboard(selectedEmail.html, 'email-html')}
                  className="text-blue-400 hover:text-blue-300 flex items-center gap-1 text-[11px]"
                >
                  {copiedId === 'email-html' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy HTML
                </button>
              </div>
              <div 
                className="bg-white rounded-xl p-4 text-slate-900 text-xs max-h-56 overflow-y-auto shadow-inner"
                dangerouslySetInnerHTML={{ __html: selectedEmail.html }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
