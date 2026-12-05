import { useEffect, useRef, useCallback, useState } from 'react';
import { ethers } from 'ethers';
import { usePortfolioStore } from '../store/portfolio-store';

/**
 * Hook to continuously or periodically poll on-chain balances from active providers
 * (e.g. window.ethereum / EIP-1193) and pump raw balances into the centralized usePortfolioStore.
 */
export function useLivePortfolioSync(pollIntervalMs: number = 30000) {
  const syncBalances = usePortfolioStore((state) => state.syncBalances);
  const setSyncing = usePortfolioStore((state) => state.setSyncing);
  const activeAddresses = usePortfolioStore((state) => state.activeAddresses);
  const [assetSnapshot, setAssetSnapshot] = useState<any>(null);
  const bootFromLocalDiskCache = usePortfolioStore((state) => state.bootFromLocalDiskCache);
  
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // SWR Instant Local Disk Cache Hydration
  useEffect(() => {
    bootFromLocalDiskCache();
  }, [bootFromLocalDiskCache]);

  const fetchUnifiedAssetSnapshot = useCallback(async () => {
    try {
      const response = await fetch('/api/assets/unified', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) {
        setAssetSnapshot(null);
        return;
      }
      const payload = await response.json();
      setAssetSnapshot(payload?.success ? payload : null);
    } catch (error) {
      console.warn('[UNIFIED-ASSET-SYNC] Authenticated inventory refresh unavailable:', error);
      setAssetSnapshot(null);
    }
  }, []);

  const fetchLiveBalances = useCallback(async () => {
    setSyncing(true);
    try {
      await fetchUnifiedAssetSnapshot();
      if (typeof window === 'undefined' || !(window as any).ethereum) return;

      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const accounts = await provider.send('eth_accounts', []) as string[];
      const selectedAddress = activeAddresses.connectedWallet || accounts[0] || '';
      if (!selectedAddress || !ethers.isAddress(selectedAddress)) return;
      if (accounts.length > 0 && !accounts.some((account) => account.toLowerCase() === selectedAddress.toLowerCase())) {
        console.warn('[PORTFOLIO-SYNC] Selected wallet is not present in the connected provider account list.');
        return;
      }

      // Only publish the native balance read from the currently connected provider.
      // Token inventory is supplied by the authenticated multi-chain snapshot API;
      // no placeholder token contracts or fallback treasury addresses are used here.
      const balance = await provider.getBalance(selectedAddress);
      syncBalances({
        ETH: {
          amount: Number(ethers.formatEther(balance)),
          depositAddress: selectedAddress
        }
      });
    } catch (err) {
      console.warn('[PORTFOLIO-SYNC] Live balance refresh skipped:', err);
    } finally {
      setSyncing(false);
    }
  }, [activeAddresses.connectedWallet, fetchUnifiedAssetSnapshot, setSyncing, syncBalances]);

  useEffect(() => {
    fetchLiveBalances();

    timerRef.current = setInterval(fetchLiveBalances, pollIntervalMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fetchLiveBalances, pollIntervalMs]);

  return {
    refetchNow: fetchLiveBalances,
    assetSnapshot
  };
}
