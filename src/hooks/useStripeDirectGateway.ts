import { useState, useEffect, useCallback } from 'react';

export interface StripeDirectConfig {
  configured: boolean;
  publishableKey?: string;
  gateway: string;
  defaultCurrency: string;
  payoutMethods: string[];
}

export interface StripeDirectBalance {
  availableUsd: number;
  pendingUsd: number;
  instantAvailableUsd: number;
  totalUsd: number;
  currency: string;
  connected: boolean;
  lastSyncedAt: number;
}

export interface StripeClearingLedgerEntry {
  id: string;
  type: 'deposit' | 'payout' | 'topup' | 'transfer';
  amountUsd: number;
  amountCad?: number;
  currency: string;
  status: 'cleared' | 'settling' | 'pending' | 'failed';
  clearingMethod: string;
  payoutId?: string;
  paymentIntentId?: string;
  auditHash: string;
  timestamp: string;
  accountMask?: string;
  bankName?: string;
  beneficiary?: string;
}

export interface StripePayoutReceipt {
  payoutId: string;
  amountUsd: number;
  amountCad: number;
  bankName: string;
  accountMask: string;
  beneficiary: string;
  clearingMethod: string;
  auditHash: string;
  timestamp: string;
  status: 'PROCESSING' | 'SETTLED';
}

export function useStripeDirectGateway() {
  const [config, setConfig] = useState<StripeDirectConfig | null>(null);
  const [balance, setBalance] = useState<StripeDirectBalance>({
    availableUsd: 0,
    pendingUsd: 0,
    instantAvailableUsd: 0,
    totalUsd: 0,
    currency: 'USD',
    connected: false,
    lastSyncedAt: Date.now()
  });
  const [ledgerEntries, setLedgerEntries] = useState<StripeClearingLedgerEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<StripePayoutReceipt | null>(null);

  /**
   * Fetch Stripe Configuration
   */
  const fetchConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/stripe/config');
      if (res.ok) {
        const data = await res.json();
        setConfig({
          configured: !!(data.publishableKey || data.configured),
          publishableKey: data.publishableKey || '',
          gateway: 'stripe_direct_gateway',
          defaultCurrency: data.defaultCurrency || 'USD',
          payoutMethods: ['ACH Express', 'Same-Day Wire', 'Interac Direct Clearing', 'RTP Real-Time']
        });
      }
    } catch {
      // Non-blocking in dev
    }
  }, []);

  /**
   * Fetch Live Stripe Balance & Fiat Clearing state
   */
  const fetchBalance = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/stripe/balance');
      if (res.ok) {
        const data = await res.json();
        const avail = data.availableUsd ?? data.available ?? 0;
        const pend = data.pendingUsd ?? data.pending ?? 0;
        setBalance({
          availableUsd: avail,
          pendingUsd: pend,
          instantAvailableUsd: Math.max(0, avail),
          totalUsd: avail + pend,
          currency: data.currency || 'USD',
          connected: data.connected ?? true,
          lastSyncedAt: Date.now()
        });
      }
    } catch (err: any) {
      if (!silent) setError(err?.message || 'Failed to fetch Stripe direct balance.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  /**
   * Force Sync Fiat Clearing Ledger with Central Ledger Engine
   */
  const syncFiatLedger = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/stripe/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        const data = await res.json();
        await fetchBalance(true);
        return data;
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to synchronize fiat clearing ledgers.');
    } finally {
      setIsLoading(false);
    }
  }, [fetchBalance]);

  /**
   * Create Payment Intent for Inbound Fiat Clearing
   */
  const createPaymentIntent = useCallback(async (amountUsd: number, currency = 'USD') => {
    setIsProcessing(true);
    setError(null);
    try {
      const res = await fetch('/api/stripe/create-payment-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amountUsd, currency })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to initiate payment intent.');
      return data;
    } catch (err: any) {
      setError(err?.message || 'Inbound payment intent creation failed.');
      throw err;
    } finally {
      setIsProcessing(false);
    }
  }, []);

  /**
   * Execute Direct Automated Stripe Express Payout to Linked Bank
   */
  const executePayout = useCallback(async (params: {
    amountCad: number;
    amountUsd: number;
    bankName?: string;
    accountMask?: string;
    accountHolder?: string;
    clearingMethod?: string;
  }): Promise<StripePayoutReceipt> => {
    setIsProcessing(true);
    setError(null);

    try {
      const res = await fetch('/api/stripe/payout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: params.amountCad,
          currency: 'cad'
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Stripe payout request was rejected.');
      }

      // Never manufacture a Stripe payout ID, audit hash, bank destination,
      // or settlement state from a local UI response.
      const providerPayoutId = String(data.payoutId || data.id || '').trim();
      const providerStatus = String(data.payoutStatus || data.status || '').trim().toLowerCase();
      const providerCurrency = String(data.currency || '').trim().toLowerCase();
      const providerAmount = Number(data.amountCents ?? data.amount);
      const amountMatches = Number.isFinite(providerAmount)
        && Math.abs(providerAmount - Math.round(params.amountCad * 100)) <= 0;
      if (
        data.providerConfirmed !== true
        || !/^po_[A-Za-z0-9]+$/.test(providerPayoutId)
        || !['pending', 'in_transit', 'paid'].includes(providerStatus)
        || providerCurrency !== 'cad'
        || !amountMatches
      ) {
        throw new Error('No verified Stripe payout confirmation was returned. No local payout receipt or ledger entry was created.');
      }

      const receipt: StripePayoutReceipt = {
        payoutId: providerPayoutId,
        amountUsd: params.amountUsd,
        amountCad: params.amountCad,
        bankName: String(data.destinationName || 'Stripe destination not independently identified'),
        accountMask: String(data.accountMask || 'Not verified'),
        beneficiary: String(data.beneficiary || 'Not verified'),
        clearingMethod: 'Stripe provider payout API',
        auditHash: String(data.auditHash || ''),
        timestamp: new Date().toISOString(),
        status: providerStatus === 'paid' ? 'SETTLED' : 'PROCESSING'
      };

      setLastReceipt(receipt);

      // Stripe's "paid" status is not proof the beneficiary bank credited funds.
      const newEntry: StripeClearingLedgerEntry = {
        id: receipt.payoutId,
        type: 'payout',
        amountUsd: params.amountUsd,
        amountCad: params.amountCad,
        currency: 'CAD',
        status: providerStatus === 'paid' ? 'settling' : 'pending',
        clearingMethod: receipt.clearingMethod,
        payoutId: receipt.payoutId,
        auditHash: receipt.auditHash,
        timestamp: receipt.timestamp,
        bankName: receipt.bankName,
        accountMask: receipt.accountMask,
        beneficiary: receipt.beneficiary
      };

      setLedgerEntries(prev => [newEntry, ...prev]);
      await fetchBalance(true);

      return receipt;
    } catch (err: any) {
      setError(err?.message || 'Stripe direct payout execution failed.');
      throw err;
    } finally {
      setIsProcessing(false);
    }
  }, [fetchBalance]);

  // Initial load
  useEffect(() => {
    fetchConfig();
    fetchBalance(true);
  }, [fetchConfig, fetchBalance]);

  return {
    config,
    balance,
    ledgerEntries,
    isLoading,
    isProcessing,
    error,
    lastReceipt,
    fetchConfig,
    fetchBalance,
    syncFiatLedger,
    createPaymentIntent,
    executePayout,
    clearError: () => setError(null)
  };
}
