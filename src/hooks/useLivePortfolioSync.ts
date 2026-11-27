import { useEffect, useRef, useCallback } from 'react';
import { ethers } from 'ethers';
import { usePortfolioStore } from '../store/portfolio-store';

/**
 * Read-only wallet portfolio sync.
 * Reads only the wallet explicitly connected or selected in the UI.
 * Token contracts are queried only on the chain they belong to.
 */
export function useLivePortfolioSync(pollIntervalMs: number = 30000) {
  const syncBalances = usePortfolioStore((state) => state.syncBalances);
  const setSyncing = usePortfolioStore((state) => state.setSyncing);
  const activeAddresses = usePortfolioStore((state) => state.activeAddresses);
  const bootFromLocalDiskCache = usePortfolioStore((state) => state.bootFromLocalDiskCache);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    void bootFromLocalDiskCache();
  }, [bootFromLocalDiskCache]);

  const fetchLiveBalances = useCallback(async () => {
    const ethereum = typeof window !== 'undefined' ? (window as any).ethereum : undefined;
    const target = activeAddresses.connectedWallet || activeAddresses.selectedVault;
    if (!ethereum || !target || !ethers.isAddress(target)) {
      setSyncing(false);
      return;
    }

    setSyncing(true);
    try {
      const provider = new ethers.BrowserProvider(ethereum);
      const network = await provider.getNetwork();
      const address = ethers.getAddress(target);
      const nativeBalance = await provider.getBalance(address);
      const nativeAmount = Number(ethers.formatEther(nativeBalance));
      const observations: Record<string, { amount: number; depositAddress: string }> = {};

      if (Number.isFinite(nativeAmount)) {
        const nativeSymbol = network.chainId === 1n ? 'ETH' : `NATIVE_${network.chainId.toString()}`;
        observations[nativeSymbol] = { amount: nativeAmount, depositAddress: address };
      }

      // USDC is queried only on Ethereum mainnet. Never query placeholder contracts.
      if (network.chainId === 1n) {
        const usdc = new ethers.Contract(
          '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
          [
            'function balanceOf(address account) view returns (uint256)',
            'function decimals() view returns (uint8)'
          ],
          provider
        );
        try {
          const [balance, decimals] = await Promise.all([
            usdc.balanceOf(address),
            usdc.decimals()
          ]);
          const amount = Number(ethers.formatUnits(balance, decimals));
          if (Number.isFinite(amount)) {
            observations.USDC = { amount, depositAddress: address };
          }
        } catch (error) {
          console.warn('[PortfolioSync] USDC read unavailable:', error);
        }
      }

      if (Object.keys(observations).length > 0) {
        syncBalances(observations);
      }
    } catch (error) {
      console.warn('[PortfolioSync] Read-only wallet sync unavailable:', error);
    } finally {
      setSyncing(false);
    }
  }, [activeAddresses.connectedWallet, activeAddresses.selectedVault, setSyncing, syncBalances]);

  useEffect(() => {
    void fetchLiveBalances();
    timerRef.current = setInterval(() => void fetchLiveBalances(), pollIntervalMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fetchLiveBalances, pollIntervalMs]);

  return { refetchNow: fetchLiveBalances };
}
