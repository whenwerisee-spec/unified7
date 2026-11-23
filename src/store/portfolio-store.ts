import { create } from 'zustand';
import { 
  AssetBalance, 
  PortfolioState, 
  computeUnifiedPortfolioState, 
  DEFAULT_ORACLE_PRICES,
  OracleMeta
} from '../lib/portfolio-sync';

export interface InFlightBridgeTx {
  txHash: string;
  sourceChain: string;
  targetChain: string;
  amount: string;
  tokenSymbol: string;
  timestamp: number;
  status: 'pending' | 'attesting' | 'completed' | 'failed';
}

export interface OptimizedStore extends PortfolioState {
  isSyncing: boolean;
  isFetchingInBackground: boolean;
  rawHoldings: Record<string, { amount: number | string; depositAddress?: string }>;
  oraclePrices: Record<string, number>;
  inFlightBridges: InFlightBridgeTx[];
  optimisticBridges: Record<string, any>;

  // Performance & Multi-Threaded Actions
  bootFromLocalDiskCache: () => Promise<void>;
  getSyncWorkerInstance: () => Worker | null;
  dispatchOptimisticBridge: (bridgeTx: {
    txHash: string;
    symbol: string;
    amount: number;
    sourceChain?: string;
    targetChain?: string;
  }) => void;
  ingestWorkerPayload: (computedState: PortfolioState) => void;
  ingestGatewayPayload: (payloads: any) => void;
  
  // Standard Store Actions
  setActiveAddresses: (addresses: {
    connectedWallet?: string | null;
    selectedVault?: string | null;
    monitoredAddresses?: string[];
  }) => void;
  syncBalances: (
    newHoldings?: Record<string, { amount: number | string; depositAddress?: string }>, 
    newPrices?: Record<string, number>
  ) => void;
  setSyncing: (isSyncing: boolean) => void;
  trackBridgeTransaction: (tx: InFlightBridgeTx) => void;
  updateBridgeTransactionStatus: (txHash: string, status: InFlightBridgeTx['status']) => void;
  clearBridgeTransaction: (txHash: string) => void;
}

// Initial baseline holdings (Live data will override these on first sync)
const INITIAL_HOLDINGS: Record<string, { amount: number | string; depositAddress?: string }> = {};

const initialPrices: Record<string, number> = Object.fromEntries(
  Object.entries(DEFAULT_ORACLE_PRICES).map(([k, v]: [string, OracleMeta]) => [k, v.priceUsd])
);

const initialUnified = computeUnifiedPortfolioState(
  INITIAL_HOLDINGS,
  { connectedWallet: null, selectedVault: null, monitoredAddresses: [] },
  initialPrices
);

// Instantiate background web worker safely in browser context
let syncWorker: Worker | null = null;
if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
  try {
    syncWorker = new Worker(new URL('../lib/optimized-sync.worker.ts', import.meta.url), { type: 'module' });
  } catch (e) {
    console.warn('[PortfolioStore] Web Worker initialization fallback:', e);
  }
}

export const usePortfolioStore = create<OptimizedStore>((set, get) => {
  // Bind worker message listener on startup
  if (syncWorker) {
    syncWorker.onmessage = (e: MessageEvent) => {
      if (e.data?.type === 'SYNC_SUCCESS' && e.data?.state) {
        get().ingestWorkerPayload(e.data.state);
      } else if (e.data?.type === 'GATEWAY_PAYLOAD_READY' && e.data?.payloads) {
        get().ingestGatewayPayload(e.data.payloads);
      }
    };
  }

  return {
    ...initialUnified,
    isSyncing: false,
    isFetchingInBackground: false,
    rawHoldings: INITIAL_HOLDINGS,
    oraclePrices: initialPrices,
    inFlightBridges: [],
    optimisticBridges: {},

    bootFromLocalDiskCache: async () => {
      // Global browser cache hydration is intentionally disabled. It is not scoped
      // to an authenticated user and could expose another user's portfolio.
      return;
    },

    getSyncWorkerInstance: () => syncWorker,

    ingestGatewayPayload: (payloads: any) => {
      if (!payloads) return;
      set((state) => {
        const nextHoldings = { ...state.rawHoldings };
        const setProviderBalance = (symbol: string, value: unknown, extra: Record<string, unknown> = {}) => {
          const amount = Number(value);
          if (Number.isFinite(amount) && amount >= 0) {
            nextHoldings[symbol] = { ...extra, amount } as { amount: number | string; depositAddress?: string };
          }
        };

        if (payloads.stripe && Object.prototype.hasOwnProperty.call(payloads.stripe, 'balanceUsd')) {
          setProviderBalance('STRIPE_USD', payloads.stripe.balanceUsd);
        }
        if (payloads.wise && Object.prototype.hasOwnProperty.call(payloads.wise, 'cadBalance')) {
          setProviderBalance('WISE_CAD', payloads.wise.cadBalance);
        }
        if (payloads.wise && Object.prototype.hasOwnProperty.call(payloads.wise, 'usdBalance')) {
          setProviderBalance('WISE_USD', payloads.wise.usdBalance);
        }
        if (payloads.coinbase && typeof payloads.coinbase === 'object') {
          Object.entries(payloads.coinbase).forEach(([symbol, data]: [string, any]) => {
            if (data && typeof data === 'object' && Object.prototype.hasOwnProperty.call(data, 'amount')) {
              setProviderBalance(symbol, data.amount, data);
            }
          });
        }

        const updated = computeUnifiedPortfolioState(
          nextHoldings,
          state.activeAddresses,
          state.oraclePrices
        );
        return { ...updated, rawHoldings: nextHoldings };
      });
    },

    dispatchOptimisticBridge: (bridgeTx) => {
      set((state) => {
        const updatedOptimistic = { ...state.optimisticBridges, [bridgeTx.txHash]: bridgeTx };

        // Optimistically update matching balance row immediately for crisp UI feedback
        const updatedBalances = { ...state.balances };
        if (updatedBalances[bridgeTx.symbol]) {
          const target = { ...updatedBalances[bridgeTx.symbol] };
          const newAmount = Math.max(0, parseFloat(target.balanceFormatted) - bridgeTx.amount);
          target.balanceFormatted = newAmount.toFixed(4);
          target.fiatValue = newAmount * target.priceUsd;
          updatedBalances[bridgeTx.symbol] = target;
        }

        // Also track in inFlightBridges for pipeline visibility
        const inFlightEntry: InFlightBridgeTx = {
          txHash: bridgeTx.txHash,
          sourceChain: bridgeTx.sourceChain || 'Source',
          targetChain: bridgeTx.targetChain || 'Destination',
          amount: String(bridgeTx.amount),
          tokenSymbol: bridgeTx.symbol,
          timestamp: Date.now(),
          status: 'pending'
        };

        return {
          optimisticBridges: updatedOptimistic,
          balances: updatedBalances,
          inFlightBridges: [...state.inFlightBridges, inFlightEntry]
        };
      });
    },

    ingestWorkerPayload: (computedState: PortfolioState) => {
      set((state) => {
        const finalBalances = { ...computedState.balances };

        // Re-apply unresolved optimistic adjustments cleanly over the top of live incoming server updates
        for (const [txHash, opt] of Object.entries(state.optimisticBridges)) {
          if (finalBalances[opt.symbol]) {
            const target = { ...finalBalances[opt.symbol] };
            const adjusted = Math.max(0, parseFloat(target.balanceFormatted) - opt.amount);
            target.balanceFormatted = adjusted.toFixed(4);
            target.fiatValue = adjusted * target.priceUsd;
            finalBalances[opt.symbol] = target;
          }
        }

        return {
          ...computedState,
          balances: finalBalances,
          isFetchingInBackground: false,
          isSyncing: false
        };
      });
    },

    setActiveAddresses: (addresses) => {
      set((state) => {
        const newAddresses = {
          connectedWallet: addresses.connectedWallet !== undefined ? addresses.connectedWallet : state.activeAddresses.connectedWallet,
          selectedVault: addresses.selectedVault !== undefined ? addresses.selectedVault : state.activeAddresses.selectedVault,
          monitoredAddresses: addresses.monitoredAddresses || state.activeAddresses.monitoredAddresses
        };

        if (syncWorker) {
          syncWorker.postMessage({
            type: 'EXECUTE_DETERMINISTIC_SYNC',
            rawHoldings: state.rawHoldings,
            activeAddresses: newAddresses,
            customPrices: state.oraclePrices
          });
        }

        const updated = computeUnifiedPortfolioState(state.rawHoldings, newAddresses, state.oraclePrices);
        return {
          ...updated,
          activeAddresses: newAddresses
        };
      });
    },

    syncBalances: (newHoldings, newPrices) => {
      set((state) => {
        const mergedHoldings = newHoldings ? { ...state.rawHoldings, ...newHoldings } : state.rawHoldings;
        const mergedPrices = newPrices ? { ...state.oraclePrices, ...newPrices } : state.oraclePrices;

        // Dispatch heavy computations to Background Web Worker
        if (syncWorker) {
          syncWorker.postMessage({
            type: 'EXECUTE_DETERMINISTIC_SYNC',
            rawHoldings: mergedHoldings,
            activeAddresses: state.activeAddresses,
            customPrices: mergedPrices
          });
        }

        const updated = computeUnifiedPortfolioState(
          mergedHoldings,
          state.activeAddresses,
          mergedPrices
        );

        return {
          ...updated,
          rawHoldings: mergedHoldings,
          oraclePrices: mergedPrices,
          isSyncing: false,
          isFetchingInBackground: false
        };
      });
    },

    setSyncing: (isSyncing) => set({ isSyncing, isFetchingInBackground: isSyncing }),

    trackBridgeTransaction: (tx) => {
      set((state) => ({
        inFlightBridges: [...state.inFlightBridges, tx]
      }));
    },

    updateBridgeTransactionStatus: (txHash, status) => {
      set((state) => {
        const updated = state.inFlightBridges.map(tx => 
          tx.txHash === txHash ? { ...tx, status } : tx
        );

        // If completed or failed, remove from optimistic bridges map
        let newOptimistic = { ...state.optimisticBridges };
        if (status === 'completed' || status === 'failed') {
          delete newOptimistic[txHash];
        }

        return {
          inFlightBridges: updated,
          optimisticBridges: newOptimistic
        };
      });
    },

    clearBridgeTransaction: (txHash) => {
      set((state) => {
        const newOptimistic = { ...state.optimisticBridges };
        delete newOptimistic[txHash];
        return {
          inFlightBridges: state.inFlightBridges.filter(tx => tx.txHash !== txHash),
          optimisticBridges: newOptimistic
        };
      });
    }
  };
});
