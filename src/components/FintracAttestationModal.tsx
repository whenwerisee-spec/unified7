import React, { useState } from 'react';
import { X, Printer, FileCode, FileSpreadsheet, ShieldAlert, Copy, Check } from 'lucide-react';

interface FintracAttestationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadCsv: () => void;
  merkleRoot: string;
  signingAuthority: string;
  lastDigest: string | null;
  usdCadRate: number;
}

export default function FintracAttestationModal({
  isOpen,
  onClose,
  onDownloadCsv,
  merkleRoot,
  signingAuthority,
  lastDigest,
  usdCadRate
}: FintracAttestationModalProps) {
  const [copiedKey, setCopiedKey] = useState(false);
  const [isExportingJson, setIsExportingJson] = useState(false);

  if (!isOpen) return null;

  const nowIso = new Date().toISOString();
  const safeRate = Number.isFinite(usdCadRate) && usdCadRate > 0 ? usdCadRate : null;

  const handleCopyAuthority = async () => {
    if (!signingAuthority) return;
    await navigator.clipboard.writeText(signingAuthority);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 1500);
  };

  const handleDownloadBatchJson = () => {
    setIsExportingJson(true);
    try {
      const payload = {
        exportType: 'LOCAL_LEDGER_AUDIT_DRAFT',
        generatedAt: nowIso,
        submissionStatus: 'NOT_SUBMITTED',
        fintracFilingStatus: 'NOT_FILED',
        externalBankSettlementStatus: 'NOT_VERIFIED',
        paymentsCanadaLynxStatus: 'NOT_SUBMITTED',
        custodyVerificationStatus: 'NOT_VERIFIED',
        independentAuditStatus: 'NOT_PERFORMED',
        metadata: {
          merkleRoot: merkleRoot || null,
          documentDigestSha256: lastDigest || null,
          signingAuthorityPublicIdentifier: signingAuthority || null,
          usdCadRate: safeRate,
          usdCadRateSource: 'NOT_INDEPENDENTLY_VERIFIED'
        },
        transactions: [],
        warning: 'This is an application-local metadata export only. It is not a FINTRAC filing, statutory attestation, independent audit, bank confirmation, Payments Canada Lynx submission, proof of custody, or proof of solvency.'
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `UNIFIED7-LOCAL-AUDIT-DRAFT-${nowIso.slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setIsExportingJson(false);
    }
  };

  const handlePrint = () => window.print();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden my-8">
        <div className="print:hidden bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-amber-500/15 text-amber-300 rounded-xl border border-amber-500/30">
              <ShieldAlert className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-bold text-sm text-white">Compliance & Audit Export</h3>
              <p className="text-[11px] text-slate-400">Local application data only — not a regulatory filing</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handlePrint} className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700">
              <Printer className="w-3.5 h-3.5 inline mr-1" /> Print draft
            </button>
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-7 sm:p-10 space-y-7 bg-white text-gray-900">
          <div className="border-b border-gray-300 pb-5 flex flex-col sm:flex-row justify-between gap-4">
            <div>
              <h1 className="text-xl font-black uppercase tracking-tight">UNIFIED7 — Local Audit Export</h1>
              <p className="text-xs text-gray-500 mt-1">Generated {nowIso}</p>
            </div>
            <div className="text-left sm:text-right font-mono text-xs">
              <div className="inline-block bg-amber-50 border border-amber-300 px-3 py-1 rounded-lg text-amber-800 font-bold mb-1">
                NOT FILED / NOT VERIFIED
              </div>
              <p>FINTRAC submission: NOT SUBMITTED</p>
              <p>Bank/Lynx settlement: NOT VERIFIED</p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 space-y-2">
            <p className="font-bold">Important limitation</p>
            <p>This export is not a FINTRAC/CANAFE filing, statutory compliance certificate, independent audit opinion, bank receipt, Payments Canada Lynx submission, SWIFT confirmation, custody statement, or proof of solvency. UNIFIED7 has not submitted or verified those external records through this export.</p>
          </div>

          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 border-b border-gray-200 pb-2">Application-local integrity metadata</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-4">
                <p className="font-bold text-gray-500 mb-1">Merkle root</p>
                <p className="font-mono break-all">{merkleRoot || 'NOT PROVIDED'}</p>
                <p className="text-gray-500 mt-2">A local integrity value; not proof of external assets or solvency.</p>
              </div>
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-4">
                <p className="font-bold text-gray-500 mb-1">Document digest (SHA-256)</p>
                <p className="font-mono break-all">{lastDigest || 'NOT PROVIDED'}</p>
                <p className="text-gray-500 mt-2">No fallback digest is fabricated when one is unavailable.</p>
              </div>
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-4 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-gray-500">Signing authority public identifier</p>
                  <button onClick={handleCopyAuthority} disabled={!signingAuthority} className="text-blue-700 disabled:opacity-40 font-bold flex items-center gap-1">
                    {copiedKey ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedKey ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="font-mono break-all mt-1">{signingAuthority || 'NOT PROVIDED'}</p>
                <p className="text-gray-500 mt-2">A public identifier only; it does not establish an external signature or regulatory approval.</p>
              </div>
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-4">
                <p className="font-bold text-gray-500 mb-1">USD/CAD rate</p>
                <p className="font-mono">{safeRate === null ? 'NOT PROVIDED' : safeRate.toFixed(6)}</p>
                <p className="text-gray-500 mt-2">Source not independently verified by this export.</p>
              </div>
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-4">
                <p className="font-bold text-gray-500 mb-1">External records</p>
                <p className="font-mono">0 attached</p>
                <p className="text-gray-500 mt-2">No bank confirmations or provider statements are embedded.</p>
              </div>
            </div>
          </section>

          <div className="border-t border-gray-300 pt-5 text-xs text-gray-600">
            <p className="font-bold text-gray-800">No officer, auditor, custodian, bank, or regulator has attested to this export.</p>
            <p className="mt-1">Use official provider-issued documents and direct confirmation channels for any regulatory filing or settlement verification.</p>
          </div>
        </div>

        <div className="print:hidden bg-gray-50 px-6 py-4 border-t border-gray-200 flex flex-col sm:flex-row justify-between items-center gap-3">
          <span className="text-xs text-gray-600">Local draft only • Not filed with FINTRAC • No external settlement confirmed</span>
          <div className="flex items-center gap-2">
            <button onClick={handleDownloadBatchJson} disabled={isExportingJson} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-bold text-xs">
              <FileCode className="w-3.5 h-3.5 inline mr-1" /> {isExportingJson ? 'Exporting…' : 'Download JSON draft'}
            </button>
            <button onClick={onDownloadCsv} className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs">
              <FileSpreadsheet className="w-3.5 h-3.5 inline mr-1" /> Export local CSV
            </button>
            <button onClick={onClose} className="px-3.5 py-2 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold text-xs">Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}
