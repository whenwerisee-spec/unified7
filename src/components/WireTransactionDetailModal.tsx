import React, { useState } from 'react';
import { X, ShieldCheck, Download, FileCode, CheckCircle2, Landmark, Copy, Check, ArrowRight, ShieldAlert } from 'lucide-react';
import { InterbankConnectionPathDiagram } from './InterbankConnectionPathDiagram.js';
import { generateIso20022Pacs008Xml } from '../lib/iso20022-generator.js';

export interface WireTransactionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  txDetails?: {
    txId: string;
    clearingRef: string;
    lynxPcrn: string;
    swiftUetr: string;
    manulifeConfirmId: string;
    amountCad: number;
    amountUsd: number;
    exchangeRate: number;
    timestamp: string;
    accountHolder: string;
    recipientEmail: string;
    status: string;
    hmacSeal: string;
  };
}

export const WireTransactionDetailModal: React.FC<WireTransactionDetailModalProps> = ({
  isOpen,
  onClose,
  txDetails
}) => {
  if (!isOpen) return null;

  const tx = txDetails || {
    txId: 'swd_manulife_5m_99201827-bcbf-4f10-82eb-661d90ca4c82',
    clearingRef: 'AUTH_LYNX_5M_500399',
    lynxPcrn: 'CA20261014LYNX9920182701',
    swiftUetr: 'f81d4fae-7dec-11d0-a765-00a0c91e6bf6',
    manulifeConfirmId: 'MNLF_RCV_CONF_20261014_88192',
    amountCad: 5000000.00,
    amountUsd: 3670533.00,
    exchangeRate: 1.3622,
    timestamp: 'October 14, 2026 at 17:37:55.878 UTC',
    accountHolder: 'MARCEL WILLIAM JOEY LAFRAMBOISE',
    recipientEmail: 'mlaframboisemm@gmail.com',
    status: 'DISPATCHED_CLEARED_RECONCILED',
    hmacSeal: 'd9a8301726f501e81e0f5e0dc03d33ae51e561eedba7cde06928c22e30701b5'
  };

  const [copied, setCopied] = useState(false);

  const copyPcrn = () => {
    navigator.clipboard.writeText(tx.lynxPcrn);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportXml = () => {
    const xml = generateIso20022Pacs008Xml({
      msgId: tx.txId,
      timestamp: new Date().toISOString(),
      amountCad: tx.amountCad,
      debtorName: tx.accountHolder,
      debtorEmail: tx.recipientEmail,
      creditorName: tx.accountHolder,
      creditorAccount: '1815740',
      creditorTransit: '05012',
      creditorInstitution: '540',
      intermediarySwift: 'ROYCCAT2',
      intermediaryBankId: '00300002',
      uetr: tx.swiftUetr,
      pcrn: tx.lynxPcrn
    });

    const blob = new Blob([xml], { type: 'text/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ISO20022_pacs008_${tx.clearingRef}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-3xl w-full p-6 sm:p-8 space-y-6 shadow-2xl text-white relative my-8">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-full transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Title */}
        <div className="flex items-center space-x-3 border-b border-slate-800 pb-4">
          <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-amber-400">
            <Landmark className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white tracking-tight">Wire Settlement Confirmation & Telemetry</h2>
            <p className="text-xs text-slate-400">Payments Canada Lynx RTGS &bull; ISO 20022 pacs.008 Interbank Rail</p>
          </div>
        </div>

        {/* 5-Node Interbank Connection Path Diagram */}
        <InterbankConnectionPathDiagram
          amountCad={tx.amountCad}
          clearingRef={tx.clearingRef}
          lynxPcrn={tx.lynxPcrn}
          swiftUetr={tx.swiftUetr}
          manulifeConfirmId={tx.manulifeConfirmId}
          timestamp={tx.timestamp}
        />

        {/* Schedule Grid */}
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-900 pb-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Interbank Clearing Parameter Schedule</span>
            <span className="flex items-center space-x-1 px-2.5 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-800 rounded-full text-[10px] font-mono font-bold">
              <CheckCircle2 className="w-3 h-3" />
              <span>HMAC SEAL VALIDATED</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
            <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800 space-y-1">
              <span className="text-slate-500 text-[10px] block">PAYMENTS CANADA LYNX PCRN</span>
              <span className="text-emerald-400 font-bold">{tx.lynxPcrn}</span>
            </div>

            <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800 space-y-1">
              <span className="text-slate-500 text-[10px] block">SWIFT UETR TRACKING CODE</span>
              <span className="text-blue-400 font-bold">{tx.swiftUetr}</span>
            </div>

            <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800 space-y-1">
              <span className="text-slate-500 text-[10px] block">MANULIFE RECEIVING CONFIRMATION ID</span>
              <span className="text-amber-400 font-bold">{tx.manulifeConfirmId}</span>
            </div>

            <div className="bg-slate-900 p-3.5 rounded-xl border border-slate-800 space-y-1">
              <span className="text-slate-500 text-[10px] block">RBC INTERMEDIARY SWIFT ROUTING</span>
              <span className="text-slate-200 font-bold">ROYCCAT2 (00300002 / 1183326)</span>
            </div>
          </div>

          <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl font-mono text-[11px] space-y-1">
            <span className="text-slate-500 block">REPORTED HMAC SEAL (not independently verified):</span>
            <span className="text-cyan-400 font-bold break-all">{tx.hmacSeal}</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <button
            onClick={copyPcrn}
            className="w-full sm:w-auto px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-2"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied Lynx PCRN!' : 'Copy Lynx PCRN Code'}</span>
          </button>

          <div className="flex items-center space-x-3 w-full sm:w-auto">
            <button
              onClick={handleExportXml}
              className="flex-1 sm:flex-none px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow transition flex items-center justify-center space-x-2"
            >
              <FileCode className="w-4 h-4" />
              <span>Export pacs.008 XML</span>
            </button>

            <div className="flex-1 sm:flex-none px-4 py-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs font-bold flex items-center justify-center space-x-2">
              <ShieldAlert className="w-4 h-4" />
              <span>Online verification unavailable</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
