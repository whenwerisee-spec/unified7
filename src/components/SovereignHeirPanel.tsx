import React from 'react';
import { ShieldAlert } from 'lucide-react';

export const SovereignHeirPanel: React.FC = () => (
  <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-amber-100 space-y-3">
    <div className="flex items-center gap-2 font-bold"><ShieldAlert className="h-5 w-5" /> Legacy and heir policy — NOT DEPLOYED</div>
    <p className="text-sm leading-6">This application has not verified a deployed smart-account inheritance contract, heir address, inactivity trigger, or on-chain authority transfer. No policy is represented as active.</p>
    <p className="text-xs text-amber-200/80">The former browser-only controls could not update a smart contract. They have been removed to prevent a local button from implying an irreversible policy change.</p>
  </div>
);
