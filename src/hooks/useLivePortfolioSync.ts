import { useEffect, useRef, useCallback } from 'react';
import { usePortfolioStore } from '../store/portfolio-store';

type ProviderHolding = {
  amount: string;
  depositAddress?: string;
  contractAddress?: string;
  ticker: string;
  name: string;
  decimals: number;
  network: string;
  priceUsd?: number;
  verifiedAt?: string;
  stale?: boolean;
};

/**
 * Synchronizes two independent authoritative sources:
 * - configured EVM treasury address via read-only RPC
 * - all authorized Wise profiles/currency balances via authenticated Wise API
 *
 * No browser wallet extension, synthetic account, cached balance or local
 * ledger fallback is used as a source of current holdings.
 */
export function useLivePortfolioSync(pollIntervalMs: number = 30000) {
  const syncChainBalances = usePortfolioStore((state) => state.syncChainBalances);
  const syncWiseBalances = usePortfolioStore((state) => state.syncWiseBalances);
  const syncCoinbaseBalances = usePortfolioStore((state) => state.syncCoinbaseBalances);
  const syncBitcoinBalances = usePortfolioStore((state) => state.syncBitcoinBalances);
  const setActiveAddresses = usePortfolioStore((state) => state.setActiveAddresses);
  const setSyncing = usePortfolioStore((state) => state.setSyncing);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchLiveBalances = useCallback(async () => {
    if (typeof window === 'undefined') return;

    const token = sessionStorage.getItem('cb_auth_jwt_token') || localStorage.getItem('cb_auth_jwt_token');
    const authHeaders = {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };

    setSyncing(true);
    try {
      const pricesPromise = fetch('/api/prices', {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000)
      }).then(async response => response.ok ? response.json() : {}).catch(() => ({}));

      const chainPromise = (async () => {
        try {
          const response = await fetch('/api/sovereign/blockchain/vault-summary', {
            method: 'GET',
            credentials: 'same-origin',
            headers: authHeaders,
            signal: AbortSignal.timeout(25000)
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || data?.success !== true || !Array.isArray(data.assets)) {
            syncChainBalances({}, [], 'unavailable', String(data?.message || data?.error || `Vault RPC read failed (${response.status})`));
            return;
          }

          const pricesData = await pricesPromise;
          const completeChainIds = Array.isArray(data.successfulChainIds)
            ? data.successfulChainIds.map(Number).filter((id: number) => Number.isInteger(id) && id > 0)
            : [];
          const partialChainIds = Array.isArray(data.networkStatus)
            ? data.networkStatus.filter((item: any) => item?.status !== 'LIVE')
                .map((item: any) => Number(item.chainId))
                .filter((id: number) => Number.isInteger(id) && id > 0)
            : [];
          const holdings: Record<string, ProviderHolding> = {};

          for (const asset of data.assets) {
            const chainId = Number(asset?.chainId);
            const symbol = String(asset?.symbol || '').toUpperCase();
            const amount = String(asset?.amount ?? '');
            const decimals = Number(asset?.decimals);
            if (!Number.isInteger(chainId) || !symbol || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount) ||
                !Number.isInteger(decimals) || decimals < 0 || decimals > 36 ||
                typeof asset?.walletAddress !== 'string') continue;

            const key = typeof asset.id === 'string' && asset.id.startsWith(`CHAIN:${chainId}:`)
              ? asset.id
              : `CHAIN:${chainId}:${symbol}`;
            const price = Number(pricesData?.[symbol]?.USD);
            holdings[key] = {
              amount,
              depositAddress: asset.walletAddress,
              ...(typeof asset.contractAddress === 'string' ? { contractAddress: asset.contractAddress } : {}),
              ticker: symbol,
              name: String(asset.name || symbol),
              decimals,
              network: String(asset.network || `EVM ${chainId}`),
              verifiedAt: typeof asset.verifiedAt === 'string' ? asset.verifiedAt : new Date().toISOString(),
              stale: false,
              ...(Number.isFinite(price) && price > 0 ? { priceUsd: price } : {})
            };
          }

          setActiveAddresses({ selectedVault: String(data.walletAddress || '') || null });
          syncChainBalances(
            holdings,
            completeChainIds,
            data.status === 'LIVE' ? 'live' : 'partial',
            data.status === 'LIVE' ? null : 'Some configured EVM networks or token reads are unavailable; retained balances are marked last-known.',
            partialChainIds
          );
        } catch (error: any) {
          syncChainBalances({}, [], 'unavailable', error?.message || 'Blockchain portfolio sync failed.');
        }
      })();

      const bitcoinPromise = (async () => {
        try {
          const response = await fetch('/api/sovereign/blockchain/bitcoin-summary', {
            method: 'GET',
            credentials: 'same-origin',
            headers: authHeaders,
            signal: AbortSignal.timeout(18000)
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || data?.success !== true || data?.status !== 'LIVE') {
            syncBitcoinBalances({}, 'unavailable', null, String(data?.message || data?.error || `Bitcoin address read failed (${response.status})`));
            return;
          }

          const pricesData = await pricesPromise;
          const price = Number(pricesData?.BTC?.USD);
          const holding: ProviderHolding = {
            amount: String(data.amount),
            depositAddress: String(data.address),
            ticker: 'BTC',
            name: 'Bitcoin',
            decimals: 8,
            network: 'Bitcoin Mainnet',
            pendingAmount: String(data.pendingAmount || '0.00000000'),
            source: String(data.source || 'unknown'),
            confirmedTxCount: Number(data.confirmedTxCount || 0),
            pendingTxCount: Number(data.pendingTxCount || 0),
            verifiedAt: String(data.fetchedAt || new Date().toISOString()),
            stale: false,
            ...(Number.isFinite(price) && price > 0 ? { priceUsd: price } : {})
          };
          syncBitcoinBalances({ BITCOIN_BTC: holding }, 'live', String(data.address));
        } catch (error: any) {
          syncBitcoinBalances({}, 'unavailable', null, error?.message || 'Bitcoin address sync failed.');
        }
      })();

      const coinbasePromise = (async () => {
        try {
          const response = await fetch('/api/coinbase/balances', {
            method: 'GET',
            credentials: 'same-origin',
            headers: authHeaders,
            signal: AbortSignal.timeout(20000)
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || data?.success !== true || data?.source !== 'coinbase_live' || !Array.isArray(data.holdings)) {
            syncCoinbaseBalances({}, 'unavailable', String(data?.message || data?.error || `Coinbase provider read failed (${response.status})`));
            return;
          }

          const pricesData = await pricesPromise;
          const holdings: Record<string, ProviderHolding> = {};
          for (const item of data.holdings) {
            const symbol = String(item?.symbol || '').toUpperCase();
            const amount = String(item?.amount ?? '');
            if (!/^[A-Z0-9]{2,12}$/.test(symbol) || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(amount)) continue;
            const price = Number(pricesData?.[symbol]?.USD);
            holdings[`COINBASE_${symbol}`] = {
              amount,
              ticker: symbol,
              name: String(item?.name || symbol),
              decimals: Number.isInteger(Number(item?.decimals)) ? Number(item.decimals) : 18,
              network: 'Coinbase',
              verifiedAt: String(data.fetchedAt || new Date().toISOString()),
              stale: false,
              ...(Number.isFinite(price) && price > 0 ? { priceUsd: price } : {})
            };
          }

          const usdBalance = Number(data.usdBalance);
          if (Number.isFinite(usdBalance) && usdBalance >= 0) {
            holdings.COINBASE_USD = {
              amount: usdBalance.toFixed(2),
              ticker: 'USD',
              name: 'Coinbase USD available balance',
              decimals: 2,
              network: 'Coinbase',
              verifiedAt: String(data.fetchedAt || new Date().toISOString()),
              stale: false,
              priceUsd: 1
            };
          }
          syncCoinbaseBalances(holdings, 'live');
        } catch (error: any) {
          syncCoinbaseBalances({}, 'unavailable', error?.message || 'Coinbase balance sync failed.');
        }
      })();

      const wisePromise = (async () => {
        try {
          const response = await fetch('/api/wise/balances', {
            method: 'GET',
            credentials: 'same-origin',
            headers: authHeaders,
            signal: AbortSignal.timeout(20000)
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || data?.success !== true || data?.source !== 'wise_live' || !Array.isArray(data.balances)) {
            syncWiseBalances({}, 'unavailable', String(data?.message || data?.error || `Wise provider read failed (${response.status})`));
            return;
          }

          const totals = new Map<string, number>();
          for (const balance of data.balances) {
            const currency = String(balance?.currency || '').toUpperCase();
            const amount = Number(balance?.amount);
            if (!/^[A-Z]{3}$/.test(currency) || !Number.isFinite(amount) || amount < 0) continue;
            totals.set(currency, (totals.get(currency) || 0) + amount);
          }

          const rates = data.ratesToUSD && typeof data.ratesToUSD === 'object' ? data.ratesToUSD : {};
          const holdings: Record<string, ProviderHolding> = {};
          for (const [currency, amount] of totals.entries()) {
            const price = currency === 'USD' ? 1 : Number(rates[currency]);
            holdings[`WISE_${currency}`] = {
              amount: amount.toFixed(2),
              ticker: currency,
              name: `Wise ${currency} balance`,
              decimals: 2,
              network: 'Wise Banking',
              verifiedAt: String(data.fetchedAt || new Date().toISOString()),
              stale: false,
              ...(Number.isFinite(price) && price > 0 ? { priceUsd: price } : {})
            };
          }
          syncWiseBalances(holdings, 'live');
        } catch (error: any) {
          syncWiseBalances({}, 'unavailable', error?.message || 'Wise balance sync failed.');
        }
      })();

      await Promise.all([chainPromise, wisePromise, coinbasePromise, bitcoinPromise]);
    } finally {
      setSyncing(false);
    }
  }, [setActiveAddresses, setSyncing, syncChainBalances, syncWiseBalances, syncCoinbaseBalances, syncBitcoinBalances]);

  useEffect(() => {
    void fetchLiveBalances();
    timerRef.current = setInterval(() => { void fetchLiveBalances(); }, pollIntervalMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fetchLiveBalances, pollIntervalMs]);

  return { refetchNow: fetchLiveBalances };
}
