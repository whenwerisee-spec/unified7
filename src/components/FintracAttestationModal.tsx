import React from 'react';
import { ShieldAlert } from 'lucide-react';

interface FintracAttestationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadCsv: () => void;
  merkleRoot: string;
  signingAuthority: string;
  lastDigest: string | null;
  usdCadRate: number;
}

export default function FintracAttestationModal({ isOpen, onClose }: FintracAttestationModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="fintrac-status-title" className="w-full max-w-xl rounded-2xl border border-amber-500/30 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-300" />
          <div className="space-y-2">
            <h2 id="fintrac-status-title" className="text-lg font-bold text-white">Regulatory attestation unavailable</h2>
            <p className="text-sm leading-6 text-slate-300">This application cannot issue a FINTRAC certificate, regulatory approval, or proof of funds. No regulator has verified the balances, transactions, or ownership shown in app records.</p>
            <p className="text-xs leading-5 text-amber-200">A valid compliance record must come from the regulated reporting entity and the appropriate official process. An app-generated hash or PDF is not a FINTRAC attestation.</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <button type="button" onClick={onClose} className="rounded-xl bg-slate-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-600">Close</button>
        </div>
      </section>
    </div>
  );
}
