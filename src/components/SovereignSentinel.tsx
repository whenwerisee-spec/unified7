import React from 'react';
import { ShieldAlert } from 'lucide-react';

export const SovereignSentinel: React.FC = () => (
  <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-amber-100 space-y-3">
    <div className="flex items-center gap-2 font-bold"><ShieldAlert className="h-5 w-5" /> Security monitoring — NOT CONNECTED</div>
    <p className="text-sm leading-6">No Swiss, Singapore, OTC, hardware, mempool, or regulatory monitoring nodes are independently connected through this panel. Automated scans and threat scores are not running.</p>
    <p className="text-xs text-amber-200/80">A real monitoring status requires measured health checks from configured endpoints and timestamped evidence, not animated local scan messages.</p>
  </div>
);
