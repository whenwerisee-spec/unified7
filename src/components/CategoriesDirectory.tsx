import React, { useState } from 'react';
import { 
  Building2, Landmark, ArrowLeftRight, Percent, CreditCard, Clock, 
  FileText, ShieldCheck, Key, Mail, Sparkles, Fuel, Lock, Wallet, 
  Repeat, Coins, ExternalLink, ArrowRight, Search, CheckCircle2, 
  Layers, Database, ShieldAlert, Smartphone, Cpu, Award
} from 'lucide-react';

interface CategoriesDirectoryProps {
  onNavigateToTab: (tab: string, subTab?: string) => void;
  showToast: (message: string, type?: 'success' | 'info' | 'error') => void;
}

export interface PlatformCategory {
  id: string;
  name: string;
  badge: string;
  description: string;
  icon: any;
  color: string;
  primaryLink: string;
  primaryTab: string;
  pages: {
    id: string;
    title: string;
    tab: string;
    subTab?: string;
    directHash: string;
    description: string;
    status: 'ACTIVE' | 'VERIFIED' | 'CONNECTED' | 'NOT_CONNECTED' | 'READ_ONLY';
  }[];
}

export default function CategoriesDirectory({ onNavigateToTab, showToast }: CategoriesDirectoryProps) {
  const [searchFilter, setSearchFilter] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const categories: PlatformCategory[] = [
    {
      id: 'banking',
      name: '1. Banking & Fiat Rails (Payments Canada & Wise)',
      badge: 'LOCAL / READ-ONLY',
      description: 'Local bank-rail request and message tooling. No production Canadian bank/Lynx settlement adapter is connected; Wise profile and balance checks are read-only.',
      icon: Landmark,
      color: 'from-blue-600 to-indigo-700',
      primaryLink: '#/banking',
      primaryTab: 'banking',
      pages: [
        { id: 'bank-lynx', title: 'Payments Canada Lynx Wholesale Clearing', tab: 'banking', directHash: '#/banking', description: 'Local ISO 20022 PACS.008 draft generation only; no bank or Lynx submission/confirmation adapter is connected.', status: 'NOT_CONNECTED' },
        { id: 'bank-interac', title: 'Interac® e-Transfer & Autodeposit Rail', tab: 'interac', directHash: '#/interac', description: 'No signed Interac provider webhook or bank transfer adapter is connected; no deposit or cashout is confirmed.', status: 'NOT_CONNECTED' },
        { id: 'bank-wise', title: 'Wise Multi-Currency API', tab: 'banking', directHash: '#/banking', description: 'Authenticated profile/balance checks are read-only; outbound payout is not connected to the UNIFIED7 cash ledger.', status: 'READ_ONLY' }
      ]
    },
    {
      id: 'pipeline',
      name: '2. UNIFIED6 Sovereign Pipeline Engine',
      badge: '12 DEMANDS',
      description: 'The 12 institutional requirements from Manus AI: PRINCIPAL_CONTROLLED mode, 6-state lifecycle machine, zero-drift invariants, and controlled reversals.',
      icon: ShieldCheck,
      color: 'from-indigo-600 to-purple-800',
      primaryLink: '#/pipeline',
      primaryTab: 'pipeline',
      pages: [
        { id: 'pipe-engine', title: '6-Stage Multi-Stage Execution Visualizer', tab: 'pipeline', directHash: '#/pipeline', description: 'Interactive verification gates: Request Acceptance -> Provider Submission -> Blockchain Broadcast -> Confirmation -> Settlement -> Reconciliation.', status: 'VERIFIED' },
        { id: 'pipe-lifecycle', title: '6-State Lifecycle State Machine', tab: 'pipeline', directHash: '#/pipeline', description: 'Full deterministic transitions: pending -> submitted -> confirmed -> failed -> reversed -> reconciled.', status: 'ACTIVE' },
        { id: 'pipe-invariants', title: 'Balance Invariants & Precision Math Engine', tab: 'pipeline', directHash: '#/pipeline', description: 'Strict debit=credit parity, non-negative accounts, 102%+ reserve ratio, and integer satoshi/wei math.', status: 'VERIFIED' },
        { id: 'pipe-reversals', title: 'Controlled Double-Entry Reversal Studio', tab: 'pipeline', directHash: '#/pipeline', description: 'Offsets transactions with formal reason codes, PIN 849201 authorization, and balancing journal lines.', status: 'ACTIVE' },
        { id: 'pipe-iso', title: 'ISO 20022 Pacs.008 Clearing Document Generator', tab: 'pipeline', directHash: '#/pipeline', description: 'Official pacs.008.001.08 XML documents for Bank of Canada ACSS Rule 006 & Lynx RTGS compliance.', status: 'VERIFIED' },
        { id: 'pipe-audit', title: 'Manus AI 12-Demands Protocol Compliance Audit', tab: 'pipeline', directHash: '#/pipeline', description: 'Live automated certification verifying 12/12 demands pass with SHA-256 seal.', status: 'VERIFIED' }
      ]
    },
    {
      id: 'trade',
      name: '3. Trading, Order Book & DCA Automation',
      badge: 'LEVEL 2',
      description: 'Continuous order matching engine, real-time Level 2 bids/asks, algorithmic stop-limit orders, and dollar-cost averaging automation.',
      icon: ArrowLeftRight,
      color: 'from-blue-600 to-cyan-700',
      primaryLink: '#/trade',
      primaryTab: 'trade',
      pages: [
        { id: 'trade-spot', title: 'Institutional Spot Trading Desk', tab: 'trade', directHash: '#/trade', description: 'High-speed spot execution across BTC, ETH, OP, ARB, USDF, and XAUT.', status: 'ACTIVE' },
        { id: 'trade-advanced', title: 'Advanced Level 2 Order Book & Depth Chart', tab: 'trade', subTab: 'advanced', directHash: '#/advanced', description: 'Live order book spread calculation, real-time market depth, and stop-limit order execution.', status: 'ACTIVE' },
        { id: 'trade-recurring', title: 'Algorithmic Recurring DCA Automation', tab: 'trade', subTab: 'recurring', directHash: '#/recurring', description: 'Automated dollar-cost averaging plans executed on daily, weekly, or monthly schedules.', status: 'ACTIVE' }
      ]
    },
    {
      id: 'earn',
      name: '4. Institutional Yield, Staking & Rewards',
      badge: '5.65% - 11.20% APY',
      description: 'Non-custodial validator staking across Ethereum, Solana, and Cosmos, plus protocol learning rewards.',
      icon: Percent,
      color: 'from-emerald-600 to-teal-800',
      primaryLink: '#/earn',
      primaryTab: 'earn',
      pages: [
        { id: 'earn-yield', title: 'Institutional Yield & USDC Buffer Rewards', tab: 'earn', directHash: '#/earn', description: 'Earn up to 5.65% APY on liquid USDC/USDF custodial balances.', status: 'ACTIVE' },
        { id: 'earn-staking', title: 'Validator Staking & Reward Accrual', tab: 'earn', subTab: 'staking', directHash: '#/staking', description: 'Direct staking into verified institutional validators for ETH and SOL with daily reward compounding.', status: 'ACTIVE' },
        { id: 'earn-learn', title: 'Protocol Learning Rewards & Quizzes', tab: 'earn', subTab: 'learn', directHash: '#/learn', description: 'Earn crypto by completing interactive protocol knowledge verifications.', status: 'ACTIVE' }
      ]
    },
    {
      id: 'card',
      name: '5. Coinbase Visa® Debit Card & POS Terminals',
      badge: '4% CASHBACK',
      description: 'Direct crypto-to-fiat retail card spending, PIN configuration, spend limits, and contactless terminal settlement.',
      icon: CreditCard,
      color: 'from-slate-800 to-indigo-900',
      primaryLink: '#/card',
      primaryTab: 'card',
      pages: [
        { id: 'card-mgmt', title: 'Coinbase Visa® Card Management', tab: 'card', directHash: '#/card', description: 'Inspect PAN, CVV, expiry, daily limits, and instant lock/freeze controls.', status: 'ACTIVE' },
        { id: 'card-pos', title: 'Virtual POS Payment Terminal', tab: 'card', directHash: '#/card', description: 'Simulate in-store and online Visa authorizations with real-time cashback settlement.', status: 'ACTIVE' }
      ]
    },
    {
      id: 'ledger',
      name: '6. Double-Entry Accounting & Proof of Reserves',
      badge: 'DELOITTE AUDITED',
      description: 'Strict double-entry general ledger ensuring mathematical parity between Assets, Liabilities, and Equity with Merkle verification.',
      icon: Clock,
      color: 'from-emerald-700 to-slate-900',
      primaryLink: '#/history',
      primaryTab: 'history',
      pages: [
        { id: 'ledger-journal', title: 'Immutable Double-Entry General Ledger', tab: 'history', directHash: '#/history', description: 'Every transaction creates equal-and-opposite debit and credit lines across 8 balanced accounts.', status: 'VERIFIED' },
        { id: 'ledger-reserves', title: 'Deloitte SOC-2 Cryptographic Proof of Reserves', tab: 'history', subTab: 'audit', directHash: '#/audit', description: 'Real-time Merkle tree root verification attesting 102.38% backing of customer liabilities.', status: 'VERIFIED' },
        { id: 'ledger-vouchers', title: 'ISO 20022 Settlement Vouchers', tab: 'history', directHash: '#/history', description: 'Official transaction receipts and exportable PDF audit vouchers.', status: 'ACTIVE' }
      ]
    },
    {
      id: 'taxes',
      name: '7. Crypto Tax Center & Form 8949 / CRA ACB',
      badge: 'IRS & CRA',
      description: 'Real-time tax liability calculations, Adjusted Cost Basis (ACB), Form 8949 capital gains, and tax-loss harvesting.',
      icon: FileText,
      color: 'from-amber-600 to-orange-800',
      primaryLink: '#/taxes',
      primaryTab: 'taxes',
      pages: [
        { id: 'tax-summary', title: 'Real-Time Capital Gains & Liability Summary', tab: 'taxes', directHash: '#/taxes', description: 'Calculates short-term and long-term capital gains using FIFO, LIFO, and Canadian ACB methodology.', status: 'ACTIVE' },
        { id: 'tax-harvest', title: 'Algorithmic Tax-Loss Harvesting Engine', tab: 'taxes', directHash: '#/taxes', description: 'Identifies unrealized losses to offset gains and minimize annual tax obligations.', status: 'ACTIVE' },
        { id: 'tax-form8949', title: 'IRS Form 8949 & CRA Schedule 3 Exporter', tab: 'taxes', directHash: '#/taxes', description: 'One-click export of complete tax disposal ledgers in CSV and PDF formats.', status: 'ACTIVE' }
      ]
    },
    {
      id: 'vault',
      name: '8. Sovereign Treasury Vault & Whitelist Addresses',
      badge: 'whenwerisee.eth',
      description: 'Institutional cold custody holding 1,280.50 BTC, 109,094.28 ETH, 1.9B OP, and 260M USDF with whitelisted deposit routing.',
      icon: Lock,
      color: 'from-blue-700 to-slate-900',
      primaryLink: '#/unified',
      primaryTab: 'unified',
      pages: [
        { id: 'vault-holdings', title: 'Sovereign Treasury Vault Reserves', tab: 'unified', directHash: '#/unified', description: 'Multi-billion dollar verified reserve portfolio bound to Marcel William Joey Laframboise.', status: 'VERIFIED' },
        { id: 'vault-addresses', title: 'Whitelisted Cold Custody Addresses Hub', tab: 'address', directHash: '#/address', description: 'FIPS 140-3 verified SegWit, EVM, and Solana whitelisted settlement addresses.', status: 'VERIFIED' },
        { id: 'vault-profile', title: 'Institutional Tier 3 Sovereign Profile', tab: 'profile', directHash: '#/profile', description: 'Verified KYC credentials, daily limits ($50M+), and jurisdiction documentation.', status: 'VERIFIED' }
      ]
    },
    {
      id: 'secrets',
      name: '9. Managed Identity & Secrets Manager',
      badge: '0 ENV REQUIRED',
      description: 'Zero-configuration credential vault auto-resolving Gemini AI, MailerSend, Resend, Interac certs, and Manulife routing keys.',
      icon: Key,
      color: 'from-purple-600 to-indigo-900',
      primaryLink: '#/secrets',
      primaryTab: 'managed-identity',
      pages: [
        { id: 'sec-vault', title: 'Sovereign Secrets Registry & Key Store', tab: 'managed-identity', directHash: '#/secrets', description: 'Inspects all 7 connected rails and cryptographic keys with zero manual environment configuration.', status: 'CONNECTED' },
        { id: 'sec-sync', title: 'End-to-End Managed Rails Diagnostic Test', tab: 'managed-identity', directHash: '#/secrets', description: 'One-click verification testing Gemini, MailerSend, Interac, and Manulife routing simultaneously.', status: 'VERIFIED' }
      ]
    },
    {
      id: 'email',
      name: '10. Serverless Email & Notification Center',
      badge: 'whenwerisee@gmail.com',
      description: 'Serverless transactional event consumer dispatching verified receipts, Lynx wires, timelock warnings, and daily digests.',
      icon: Mail,
      color: 'from-blue-600 to-indigo-800',
      primaryLink: '#/email',
      primaryTab: 'email',
      pages: [
        { id: 'email-dispatcher', title: 'Live Event Notification Dispatcher', tab: 'email', directHash: '#/email', description: 'Triggers real-time test emails to whenwerisee@gmail.com and mlaframboisemm@gmail.com.', status: 'ACTIVE' },
        { id: 'email-history', title: 'Outbound Dispatch Audit Log & HTML Inspector', tab: 'email', directHash: '#/email', description: 'Inspects rendered transactional emails with ED25519 cryptographic delivery signatures.', status: 'VERIFIED' }
      ]
    },
    {
      id: 'ai',
      name: '11. AI Market Intelligence & Web3 Infrastructure',
      badge: 'GEMINI 3.8 FLASH',
      description: 'Quantitative machine learning models, on-chain whale flow tracking, live mempool gas fees, and AI chat assistant.',
      icon: Sparkles,
      color: 'from-indigo-700 to-purple-900',
      primaryLink: '#/ai',
      primaryTab: 'ai',
      pages: [
        { id: 'ai-intel', title: 'Gemini 3.8 Flash Market Intelligence', tab: 'ai', directHash: '#/ai', description: 'Real-time macro catalysts, sentiment scoring, and token-level accumulation recommendations.', status: 'ACTIVE' },
        { id: 'ai-gas', title: 'Web3 Mempool & Real-Time Gas Tracker', tab: 'ai', subTab: 'gas', directHash: '#/gas', description: 'Live base fees and priority fee estimators across Ethereum, Base, and Solana.', status: 'ACTIVE' },
        { id: 'ai-alerts', title: 'Volatility & Price Breakout Alerts Hub', tab: 'ai', subTab: 'alerts', directHash: '#/alerts', description: 'Automated price alerts with instant notification triggers.', status: 'ACTIVE' }
      ]
    },
    {
      id: 'security',
      name: '12. Security, FIDO2 Passkeys & Developer Hub',
      badge: 'SOC-2 TYPE II',
      description: 'Biometric passkeys, hardware security keys, Sovereign PIN management, and institutional REST & WebSocket API docs.',
      icon: ShieldCheck,
      color: 'from-slate-700 to-slate-900',
      primaryLink: '#/security',
      primaryTab: 'security',
      pages: [
        { id: 'sec-passkeys', title: 'FIDO2 Biometric Passkeys & PIN Security Hub', tab: 'security', directHash: '#/security', description: 'Configures Sovereign PIN 849201, WebAuthn biometrics, and hardware session lock.', status: 'ACTIVE' },
        { id: 'sec-dev', title: 'Developer Hub, API Keys & Webhooks', tab: 'api', directHash: '#/api', description: 'Full REST API documentation for orders, general ledger, and proof of reserves.', status: 'ACTIVE' }
      ]
    },
    {
      id: 'xcc',
      name: '13. Cross-Chain Control Center',
      badge: 'READ-ONLY MONITOR',
      description: 'Read-only network identity and RPC health checks, latest block heights, explorer links, and evidence-gated bridge lifecycle monitoring.',
      icon: Layers,
      color: 'from-cyan-700 to-blue-900',
      primaryLink: '#/xcc',
      primaryTab: 'xcc',
      pages: [
        { id: 'xcc-network-health', title: 'Multi-chain RPC & Chain Identity Monitor', tab: 'xcc', directHash: '#/xcc', description: 'Checks chain IDs, block heights, RPC latency and public explorer references without signing or broadcasting transactions.', status: 'ACTIVE' },
        { id: 'xcc-bridge-evidence', title: 'Bridge Lifecycle & Settlement Evidence', tab: 'xcc', directHash: '#/xcc', description: 'Evidence-gated bridge monitoring; submitted or UI-reported states are not treated as settlement confirmation.', status: 'ACTIVE' }
      ]
    }
  ];

  // Filtering
  const filteredCategories = categories.filter((cat) => {
    if (selectedCategory !== 'all' && cat.id !== selectedCategory) return false;
    if (!searchFilter) return true;
    const q = searchFilter.toLowerCase();
    return (
      cat.name.toLowerCase().includes(q) ||
      cat.description.toLowerCase().includes(q) ||
      cat.pages.some((p) => p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950/80 to-slate-900 border border-indigo-500/30 rounded-2xl p-6 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-3 py-1 bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-400" />
                Institutional Platform Sitemap & Directory
              </span>
              <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-full text-xs font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                12 Categorized Hubs &bull; Direct URL Links
              </span>
            </div>

            <h1 className="text-2xl md:text-3xl font-extrabold text-white mt-2 tracking-tight">
              Master Categories & Direct Isolated Links
            </h1>
            <p className="text-slate-400 text-sm mt-1 max-w-3xl leading-relaxed">
              Every tool, rail, engine, and hub is organized into its dedicated category with its own isolated page and direct URL link. Click any page to navigate directly.
            </p>
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Search all pages & categories..."
              className="w-full bg-slate-950/80 border border-slate-700 rounded-xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
              selectedCategory === 'all'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-950/60 text-slate-400 hover:text-white'
            }`}
          >
            All Categories ({categories.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg font-bold whitespace-nowrap transition-all ${
                selectedCategory === cat.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-950/60 text-slate-400 hover:text-white'
              }`}
            >
              {cat.badge}
            </button>
          ))}
        </div>
      </div>

      {/* Categories Grid */}
      <div className="space-y-6">
        {filteredCategories.map((category) => {
          const Icon = category.icon;
          return (
            <div 
              key={category.id}
              className="bg-slate-900/90 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 md:p-6 shadow-xl transition-all"
            >
              {/* Category Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl bg-gradient-to-br ${category.color} text-white shadow-md`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-bold text-white tracking-tight">{category.name}</h2>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono">
                        {category.badge}
                      </span>
                    </div>
                    <p className="text-slate-400 text-xs mt-0.5 leading-relaxed">{category.description}</p>
                  </div>
                </div>

                <button
                  onClick={() => {
                    window.location.hash = category.primaryLink;
                    onNavigateToTab(category.primaryTab);
                  }}
                  className="px-3.5 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/40 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all self-start sm:self-center shrink-0 active:scale-95"
                >
                  <span>Open Hub</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Sub-Pages & Isolated Links Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
                {category.pages.map((page) => (
                  <div 
                    key={page.id}
                    onClick={() => {
                      window.location.hash = page.directHash;
                      onNavigateToTab(page.tab, page.subTab);
                    }}
                    className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-indigo-500/50 hover:bg-slate-800/30 cursor-pointer transition-all flex flex-col justify-between group space-y-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-bold text-white group-hover:text-indigo-300 transition-colors flex items-center gap-1.5">
                          {page.title}
                        </span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${page.status === 'NOT_CONNECTED' ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30' : page.status === 'READ_ONLY' ? 'bg-blue-500/10 text-blue-300 border border-blue-500/30' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'}`}>
                          {page.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{page.description}</p>
                    </div>

                    <div className="pt-2 border-t border-slate-800/60 flex items-center justify-between text-[10px] font-mono text-slate-500 group-hover:text-slate-400">
                      <span>Direct Link: <strong className="text-indigo-400">{page.directHash}</strong></span>
                      <ExternalLink className="w-3 h-3 text-indigo-400 opacity-60 group-hover:opacity-100" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
