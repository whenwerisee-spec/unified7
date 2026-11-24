import { useState, useEffect } from 'react';

export interface BlockchainVaultSummary {
  accountHolder: string;
  evmMasterVault: string;
  bitcoinNativeSegWit: string;
  reconciledNetWorthUsd: number;
  assets: Array<{
    symbol: string;
    name: string;
    balance: number;
    priceUsd: number;
    valuationUsd: number;
    network: string;
  }>;
}

export interface GasPricesSummary {
  ethereumMainnetGwei: number;
  arbitrumGwei: number;
  optimismGwei: number;
  baseGwei: number;
  recommendedMaxPriorityFeeGwei: number;
  updatedAt: string;
}

export function useBlockchainVault() {
  const [vaultSummary, setVaultSummary] = useState<BlockchainVaultSummary | null>(null);
  const [gasPrices, setGasPrices] = useState<GasPricesSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchVaultSummary = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/sovereign/blockchain/vault-summary');
      const data = await res.json();
      if (res.ok && data.success) {
        setVaultSummary(data.summary);
      } else {
        setVaultSummary(null);
        setError(String(data.message || data.error || 'Authoritative vault data is unavailable.'));
      }
    } catch (err: any) {
      setError(err?.message || 'Vault network error');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchGasPrices = async () => {
    try {
      const res = await fetch('/api/sovereign/blockchain/gas-prices');
      const data = await res.json();
      if (res.ok && data.success) {
        setGasPrices(data.gasPrices);
      } else {
        setGasPrices(null);
      }
    } catch {
      // Non-fatal
    }
  };

  useEffect(() => {
    fetchVaultSummary();
    fetchGasPrices();
  }, []);

  return { vaultSummary, gasPrices, isLoading, error, refetchVault: fetchVaultSummary, refetchGas: fetchGasPrices };
}
