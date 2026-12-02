import React from 'react';
import { ArrowLeftRight, KeyRound, ShieldCheck, Network, Coins, LockKeyhole } from 'lucide-react';
import { Coin, Holding } from '../types';
import TradeWidget from '../components/TradeWidget';
import { VaultSecurityPanel } from '../components/VaultSecurityPanel';
import TokenDiscoveryDirectory from '../components/TokenDiscoveryDirectory';

type WalletCreationHubProps = {
  coins: Coin[];
  holdings: Holding[];
  usdBalance: number;
  selectedAssetSymbol: string;
  citizenship: string;
  unifiedAssetSnapshot?: any;
  onExecuteTrade: (
    type: 'BUY' | 'SELL' | 'CONVERT',
    params: { symbol: string; amount: number; fiatAmount: number; targetSymbol?: string }
  ) => Promise<void> | void;
  onExecuteOtcTrade?: (side: 'BUY' | 'SELL', asset: string, amount: number) => Promise<any>;
};

/**
 * Dedicated wallet, token-discovery and in-app exchange workspace.
 * Uses the app's existing authenticated trade execution path; this page does not
 * introduce a client-side balance mutation or pretend a quote is a settlement.
 */
export default function WalletCreationHub(props: WalletCreationHubProps) {
  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-6 text-white shadow-xl">
        <div className="flex items-start gap-4">
          <div className="rounded-xl border border-indigo-400/30 bg-indigo-400/10 p-3">
            <KeyRound className="h-7 w-7 text-indigo-300" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">Dedicated wallet workspace</p>
            <h1 className="mt-1 text-2xl font-black">Wallet Creation, Exchange & Recovery</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">
              Create and recover wallets, discover assets across connected networks, and buy, sell or convert crypto
              inside UNIFIED7 without leaving the application.
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <ShieldCheck className="h-5 w-5 text-emerald-300" />
            <p className="mt-2 text-sm font-bold">Encrypted vault</p>
            <p className="mt-1 text-xs text-slate-400">Recovery material is protected in the existing local vault.</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <Network className="h-5 w-5 text-sky-300" />
            <p className="mt-2 text-sm font-bold">Network accounts</p>
            <p className="mt-1 text-xs text-slate-400">Network-specific derivation and account support.</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <Coins className="h-5 w-5 text-amber-300" />
            <p className="mt-2 text-sm font-bold">Token discovery</p>
            <p className="mt-1 text-xs text-slate-400">Connected-wallet assets sorted alphabetically.</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <LockKeyhole className="h-5 w-5 text-violet-300" />
            <p className="mt-2 text-sm font-bold">Recovery safety</p>
            <p className="mt-1 text-xs text-slate-400">Never share seed phrases or private keys with anyone.</p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <strong>Wallet safety:</strong> Write recovery phrases offline and never send them to support, chat, email,
        or a website. Verify recovery before funding a newly created wallet. Creating a wallet does not move funds.
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="h-5 w-5 text-indigo-600" />
          <div>
            <h2 className="text-xl font-bold text-slate-900">In-app Exchange & Trading Desk</h2>
            <p className="text-sm text-slate-600">Buy, sell to cash, and convert between supported crypto assets inside UNIFIED7.</p>
          </div>
        </div>
        <TradeWidget
          coins={props.coins}
          holdings={props.holdings}
          usdBalance={props.usdBalance}
          onExecuteTrade={props.onExecuteTrade}
          selectedAssetSymbol={props.selectedAssetSymbol}
          citizenship={props.citizenship}
          onExecuteOtcTrade={props.onExecuteOtcTrade}
          unifiedAssetSnapshot={props.unifiedAssetSnapshot}
        />
        <p className="text-xs leading-5 text-slate-500">
          Orders are sent through the existing authenticated exchange execution integration. Availability depends on
          connected provider liquidity, account permissions, supported pairs and configured settlement rails. A sale
          is not a CAD/USD cash-account credit until the provider and ledger confirm the corresponding settlement.
        </p>
      </section>

      <TokenDiscoveryDirectory />
      <VaultSecurityPanel />
    </main>
  );
}
