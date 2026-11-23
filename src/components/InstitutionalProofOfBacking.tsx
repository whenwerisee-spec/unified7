import React from 'react';
import { ShieldAlert } from 'lucide-react';

export const InstitutionalProofOfBacking: React.FC = () => (
  <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-amber-100 space-y-3">
    <div className="flex items-center gap-2 font-bold"><ShieldAlert className="h-5 w-5" /> Institutional reserve evidence — UNVERIFIED</div>
    <p className="text-sm leading-6">No current third-party reserve attestation, custodian statement, issuer confirmation, bullion serial schedule, or independently matched proof-of-reserves report is attached to this application.</p>
    <p className="text-xs text-amber-200/80">Previously reported USDF, XAUT, treasury-bill, and gold quantities are not treated as owned assets or verified collateral. No reserve backing percentage is asserted.</p>
  </div>
);
