import React, { useState } from 'react';
import { Copy, ExternalLink, ShieldCheck, X } from 'lucide-react';

export interface SettlementConfirmationData {
  requestedAmountCad: number;
  requestedAmountUsd: number;
  exchangeRate: number;
  bankName: string;
  accountMask: string;
  accountHolder: string;
  clearingMethod: string;
  stripePrimaryAvailableUsd?: number;
  stripeConnectedAvailableUsd?: number;
  treasuryReserveUsd?: number;
  payoutId?: string;
  auditHash?: string;
  timestamp?: string;
  status?: 'preview' | 'processing' | 'confirmed';
}

interface SettlementConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm?: () => void;
  isProcessing?: boolean;
  data: SettlementConfirmationData;
}

export const SettlementConfirmationDialog: React.FC<SettlementConfirmationDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  isProcessing = false,
  data
}) => {
  const [copied, setCopied] = useState(false);
  if (!isOpen) return null;

  const requestedCad = Number.isFinite(Number(data.requestedAmountCad)) ? Number(data.requestedAmountCad) : 0;
  const requestedUsd = Number.isFinite(Number(data.requestedAmountUsd)) ? Number(data.requestedAmountUsd) : 0;
  const rate = Number.isFinite(Number(data.exchangeRate)) && Number(data.exchangeRate) > 0
    ? Number(data.exchangeRate)
    : 0;
  const bankName = String(data.bankName || '').trim() || 'Stripe account default destination (not verified)';
  const timestamp = String(data.timestamp || new Date().toISOString());

  const handleCopySummary = async () => {
    const summary = [
      'UNIFIED7 PAYOUT REQUEST PREVIEW',
      `Reference: ${String(data.payoutId || 'Not assigned')}`,
      `Timestamp: ${timestamp}`,
      `Requested amount: CA$${requestedCad.toFixed(2)} CAD`,
      `Estimated USD amount: US$${requestedUsd.toFixed(2)} USD`,
      `Indicative FX rate: ${rate > 0 ? `1 USD = ${rate.toFixed(4)} CAD` : 'Unavailable'}`,
      `Selected institution: ${bankName}`,
      'Status: PREVIEW ONLY — external provider and bank settlement are not confirmed.',
      'No funds have been moved or settled by this preview.'
    ].join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      id="settlement-summary-dialog-backdrop"
      className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-[110] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div
        id="settlement-summary-dialog-card"
        className="bg-white rounded-3xl max-w-xl w-full p-5 sm:p-7 shadow-2xl border border-slate-200 space-y-5 relative max-h-[92dvh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settlement-preview-title"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-2 rounded-full hover:bg-slate-100"
          aria-label="Close payout preview"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="pr-8">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 id="settlement-preview-title" className="text-lg font-black text-slate-900">
              Payout Request Preview
            </h3>
            <span className="text-[10px] font-bold px-2 py-1 rounded-full border border-slate-300 text-slate-700 uppercase tracking-wider">
              Preview only
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            This preview is not proof of available funds, bank authorization, or completed settlement.
          </p>
        </div>

        <div className="bg-slate-950 text-white rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-400">
            <span>Requested payout</span>
            <span className="flex items-center gap-1 text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Not settled
            </span>
          </div>
          <div className="text-3xl font-black font-mono">CA${requestedCad.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-xs">
            <span className="text-slate-400">Estimated USD amount</span>
            <span className="font-bold font-mono">US${requestedUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Indicative FX rate</span>
            <span className="font-semibold">{rate > 0 ? `1 USD = ${rate.toFixed(4)} CAD` : 'Unavailable'}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 p-4 space-y-2">
          <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">Provider destination</div>
          <div className="text-sm font-semibold text-slate-900">{bankName}</div>
          <p className="text-xs text-slate-600">
            Account details are withheld from this preview. This payout uses the external destination configured in the Stripe account. The app has not independently verified the bank account or its ownership.
          </p>
        </div>

        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
          No funds have been moved by this screen. The app must receive a verified provider confirmation before recording a completed payout or changing the available cash balance.
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleCopySummary}
            className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs flex items-center justify-center gap-2"
          >
            <Copy className="h-4 w-4" /> {copied ? 'Copied' : 'Copy preview'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isProcessing || !onConfirm}
            className="flex-1 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isProcessing ? 'Submitting request…' : 'Continue to provider'}
            {!isProcessing && <ExternalLink className="h-4 w-4" />}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={isProcessing}
          className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};

export default SettlementConfirmationDialog;
