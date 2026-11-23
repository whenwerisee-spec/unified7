import React from 'react';
import { ExternalLink, Landmark, ShieldCheck, Activity, FileText, Code } from 'lucide-react';

export const InterbankApiNavBar: React.FC = () => {
  const apiLinks = [
    { label: 'Bank account status', icon: Landmark },
    { label: 'Wire ticket status', icon: Activity },
    { label: 'Lynx reference lookup', icon: Code },
    { label: 'Vault address registry', icon: FileText },
    { label: 'Wire receipt verification', icon: ShieldCheck }
  ];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl text-white">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-400">
            <ExternalLink className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">Interbank integration status</h3>
            <p className="text-[11px] text-slate-400">Bank, Lynx, and wire verification routes are disabled pending authenticated external integrations.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {apiLinks.map((link, idx) => {
          const Icon = link.icon;
          return (
            <div
              key={idx}
              className="bg-slate-950 border border-slate-800 p-3.5 rounded-xl flex items-center justify-between opacity-80"
            >
              <div className="flex items-center space-x-3">
                <Icon className="w-4 h-4 text-blue-400 group-hover:text-blue-300 transition" />
                <div>
                  <span className="text-xs font-bold text-slate-200 block group-hover:text-white">{link.label}</span>
                  <span className="text-[10px] text-amber-300 font-mono">UNVERIFIED / DISABLED</span>
                </div>
              </div>
              <span className="text-[10px] text-amber-300 font-bold">STANDBY</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
