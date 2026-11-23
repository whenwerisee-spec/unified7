import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ExternalLink, RefreshCw, ShieldAlert, Wallet, Send, ArrowDownToLine } from 'lucide-react';

interface BitcoinSecurityAndReconciliationHubProps {
  btcBalance?: number;
  btcAddress?: string;
  btcPriceUsd?: number;
  userName?: string;
  userEmail?: string;
  onSendBtcClick?: () => void;
  onReceiveBtcClick?: () => void;
}

type AddressStats = {
  chain_stats?: { funded_txo_sum?: number; spent_txo_sum?: number; tx_count?: number };
  mempool_stats?: { funded_txo_sum?: number; spent_txo_sum?: number; tx_count?: number };
};

const SATOSHIS_PER_BTC = 100_000_000;
const isBitcoinAddressFormat = (value: string) =>
  /^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(value);

export const BitcoinSecurityAndReconciliationHub: React.FC<BitcoinSecurityAndReconciliationHubProps> = ({
  btcAddress = '',
  btcPriceUsd = 0,
  onSendBtcClick,
  onReceiveBtcClick
}) => {
  const [addressInput, setAddressInput] = useState(btcAddress);
  const [addressStats, setAddressStats] = useState<AddressStats | null>(null);
  const [utxoCount, setUtxoCount] = useState<number | null>(null);
  const [blockHeight, setBlockHeight] = useState<number | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setAddressInput(btcAddress), [btcAddress]);

  const confirmedBtc = useMemo(() => {
    const funded = Number(addressStats?.chain_stats?.funded_txo_sum || 0);
    const spent = Number(addressStats?.chain_stats?.spent_txo_sum || 0);
    return Math.max(0, funded - spent) / SATOSHIS_PER_BTC;
  }, [addressStats]);

  const mempoolBtc = useMemo(() => {
    const funded = Number(addressStats?.mempool_stats?.funded_txo_sum || 0);
    const spent = Number(addressStats?.mempool_stats?.spent_txo_sum || 0);
    return (funded - spent) / SATOSHIS_PER_BTC;
  }, [addressStats]);

  const transactionCount = Number(addressStats?.chain_stats?.tx_count || 0) +
    Number(addressStats?.mempool_stats?.tx_count || 0);

  const checkAddress = async (value = addressInput) => {
    const address = value.trim();
    setError(null);
    if (!isBitcoinAddressFormat(address)) {
      setError('Enter a valid-looking Bitcoin mainnet address. Address format validation does not prove ownership.');
      return;
    }

    setIsLoading(true);
    try {
      const [statsResponse, utxoResponse, heightResponse] = await Promise.all([
        fetch(`https://mempool.space/api/address/${encodeURIComponent(address)}`, { cache: 'no-store' }),
        fetch(`https://mempool.space/api/address/${encodeURIComponent(address)}/utxo`, { cache: 'no-store' }),
        fetch('https://mempool.space/api/blocks/tip/height', { cache: 'no-store' })
      ]);
      if (!statsResponse.ok || !utxoResponse.ok) {
        throw new Error(`Mempool.space returned HTTP ${!statsResponse.ok ? statsResponse.status : utxoResponse.status}.`);
      }
      const stats = await statsResponse.json() as AddressStats;
      const utxos = await utxoResponse.json();
      const height = heightResponse.ok ? await heightResponse.json() : null;
      setAddressStats(stats);
      setUtxoCount(Array.isArray(utxos) ? utxos.length : null);
      setBlockHeight(typeof height === 'number' ? height : null);
      setLastCheckedAt(new Date().toISOString());
    } catch (requestError: any) {
      setAddressStats(null);
      setUtxoCount(null);
      setError(requestError?.message || 'Public Bitcoin address lookup failed.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isBitcoinAddressFormat(btcAddress)) void checkAddress(btcAddress);
    // The configured address is checked on mount only; manual lookups are user initiated.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [btcAddress]);

  return (
    <section className="space-y-6 rounded-2xl border border-slate-800 bg-slate-950 p-5 text-slate-100 sm:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-300">
            <Wallet className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Bitcoin address reconciliation</h2>
            <p className="text-xs text-slate-400">Read-only public blockchain data from mempool.space</p>
          </div>
        </div>
        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-200">
          Address ownership unverified
        </span>
      </header>

      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-5 text-amber-100">
        A public address balance is not proof that you control its private keys or that it represents your entire Bitcoin holdings. This screen checks one address only. It does not claim custody, spendability, or a verified 1,280 BTC balance.
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={addressInput}
          onChange={(event) => setAddressInput(event.target.value)}
          placeholder="Enter a Bitcoin mainnet address"
          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 font-mono text-xs text-white outline-none focus:border-amber-500"
          spellCheck={false}
          autoComplete="off"
        />
        <button
          type="button"
          onClick={() => void checkAddress()}
          disabled={isLoading || !addressInput.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-xs font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          {isLoading ? 'Checking address…' : 'Check public balance'}
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {addressStats && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <span className="text-[10px] font-bold uppercase text-slate-500">Confirmed address balance</span>
            <div className="mt-2 font-mono text-xl font-black text-white">{confirmedBtc.toLocaleString(undefined, { maximumFractionDigits: 8 })} BTC</div>
            <p className="mt-1 text-[10px] text-slate-500">Public chain data only</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <span className="text-[10px] font-bold uppercase text-slate-500">Unconfirmed net change</span>
            <div className="mt-2 font-mono text-xl font-black text-white">{mempoolBtc.toLocaleString(undefined, { maximumFractionDigits: 8 })} BTC</div>
            <p className="mt-1 text-[10px] text-slate-500">Mempool, not confirmed</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <span className="text-[10px] font-bold uppercase text-slate-500">UTXO count / transactions</span>
            <div className="mt-2 font-mono text-xl font-black text-white">{utxoCount ?? '—'} / {transactionCount}</div>
            <p className="mt-1 text-[10px] text-slate-500">For this address only</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <span className="text-[10px] font-bold uppercase text-slate-500">Indicative USD value</span>
            <div className="mt-2 font-mono text-xl font-black text-white">{btcPriceUsd > 0 ? `$${(confirmedBtc * btcPriceUsd).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : 'Price unavailable'}</div>
            <p className="mt-1 text-[10px] text-slate-500">Uses app price feed; not a bank value</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4 text-[10px] text-slate-500">
        <span>{blockHeight ? `Bitcoin tip height: #${blockHeight.toLocaleString()}` : 'Bitcoin tip height not available'}</span>
        <span>{lastCheckedAt ? `Last checked: ${new Date(lastCheckedAt).toLocaleString()}` : 'No public lookup completed'}</span>
        {addressInput && (
          <a href={`https://mempool.space/address/${encodeURIComponent(addressInput.trim())}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200">
            Open address explorer <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      <div className="flex flex-wrap gap-3 border-t border-slate-800 pt-4">
        <button type="button" onClick={onSendBtcClick} disabled={!onSendBtcClick} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 disabled:opacity-40">
          <Send className="h-4 w-4" /> Open send workflow
        </button>
        <button type="button" onClick={onReceiveBtcClick} disabled={!onReceiveBtcClick} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-200 disabled:opacity-40">
          <ArrowDownToLine className="h-4 w-4" /> Open receive workflow
        </button>
      </div>
    </section>
  );
};

export default BitcoinSecurityAndReconciliationHub;
