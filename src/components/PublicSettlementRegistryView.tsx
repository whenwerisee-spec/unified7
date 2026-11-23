import React from 'react';
import { ArrowLeft, ExternalLink, ShieldAlert } from 'lucide-react';

interface PublicSettlementRegistryViewProps {
  marshallConfig: any;
  balances: Record<string, string>;
  usdRates: Record<string, number>;
  usdToCadRate: number;
  onBack: () => void;
  settlementAnchor: any;
}

export const PublicSettlementRegistryView: React.FC<PublicSettlementRegistryViewProps> = ({
  marshallConfig,
  onBack,
  settlementAnchor
}) => {
  const address = typeof marshallConfig?.address === 'string' ? marshallConfig.address : '';
  const stateHash = typeof settlementAnchor?.stateHash === 'string' ? settlementAnchor.stateHash : '';

  return (
    <div className="min-h-full bg-slate-950 p-4 text-slate-100 sm:p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300 hover:bg-slate-900">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        <header className="space-y-2">
          <h1 className="text-2xl font-black text-white">Settlement evidence registry</h1>
          <p className="text-sm text-slate-400">App records and externally verifiable evidence are kept separate.</p>
        </header>

        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-amber-100 space-y-3">
          <div className="flex items-center gap-2 font-bold"><ShieldAlert className="h-5 w-5" /> No independently verified bank settlement is attached</div>
          <p className="text-sm leading-6">This view does not issue proof of Wise account ownership, bank transfer clearance, Lynx settlement, or custody. Previous app-generated receipts and status hashes are not bank confirmations.</p>
          <p className="text-xs text-amber-200/80">Use the originating bank or payment provider's authenticated records to confirm submission, clearance, and beneficiary credit.</p>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-bold text-white">Configured Ethereum address</h2>
          <p className="break-all font-mono text-xs text-slate-300">{address || 'No address configured'}</p>
          <p className="text-xs text-amber-300">Address ownership and private-key control are unverified. A public explorer balance does not prove that this address belongs to the authenticated user.</p>
          {address && /^0x[a-fA-F0-9]{40}$/.test(address) && (
            <a href={`https://etherscan.io/address/${address}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-xs font-bold text-blue-300 hover:text-blue-200">
              View public address on Etherscan <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-2">
          <h2 className="text-sm font-bold text-white">Application state digest</h2>
          <p className="break-all font-mono text-xs text-slate-400">{stateHash || 'No digest supplied'}</p>
          <p className="text-xs text-slate-500">An app digest is not a blockchain transaction receipt, bank confirmation, audit seal, or proof of reserves.</p>
        </section>
      </div>
    </div>
  );
};
