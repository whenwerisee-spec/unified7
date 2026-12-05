import { useCallback, useState } from 'react';
import { ethers } from 'ethers';
import { usePortfolioStore } from '../store/portfolio-store';

export interface StandardTransferParams {
  toAddress: string;
  amountEth: string;
}

export interface WormholeBridgeParams {
  sourceNetwork: string;
  targetNetwork: string;
  symbol: string;
  amount: number | string;
}

export function useTransactionExecutor(refetchBalancesNow: () => Promise<void>) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTxHash, setActiveTxHash] = useState<string | null>(null);

  const trackBridge = usePortfolioStore((state) => state.trackBridgeTransaction);
  const updateBridgeStatus = usePortfolioStore((state) => state.updateBridgeTransactionStatus);
  const expectedConnectedWallet = usePortfolioStore((state) => state.activeAddresses.connectedWallet);

  /**
   * Pipeline 1: Native EIP-1193 Standard EVM Asset Transfers
   */
  const executeStandardTransfer = useCallback(async (params: StandardTransferParams) => {
    if (typeof window === 'undefined' || !(window as any).ethereum) {
      throw new Error("No EIP-1193 Web3 provider interface detected.");
    }
    
    setIsProcessing(true);
    try {
      if (!ethers.isAddress(params.toAddress)) {
        throw new Error('INVALID_RECIPIENT_ADDRESS');
      }
      let value: bigint;
      try {
        value = ethers.parseEther(params.amountEth);
      } catch {
        throw new Error('INVALID_NATIVE_TRANSFER_AMOUNT');
      }
      if (value <= 0n) throw new Error('TRANSFER_AMOUNT_MUST_BE_POSITIVE');

      const provider = new ethers.BrowserProvider((window as any).ethereum);
      const network = await provider.getNetwork();
      if (network.chainId !== 1n) {
        throw new Error('UNSUPPORTED_NETWORK: switch the connected wallet to Ethereum Mainnet before sending ETH.');
      }
      const signer = await provider.getSigner();
      const signerAddress = await signer.getAddress();
      if (expectedConnectedWallet && signerAddress.toLowerCase() !== expectedConnectedWallet.toLowerCase()) {
        throw new Error('CONNECTED_SIGNER_MISMATCH: the wallet selected in UNIFIED7 does not match the active signing account.');
      }

      // Validate against the signer’s current chain balance, never the portfolio
      // display baseline. Reserve an estimated fee plus a 20% gas-limit margin.
      const [balance, feeData, estimatedGas] = await Promise.all([
        provider.getBalance(signerAddress),
        provider.getFeeData(),
        provider.estimateGas({ from: signerAddress, to: params.toAddress, value })
      ]);
      const feePerGas = feeData.maxFeePerGas ?? feeData.gasPrice;
      if (feePerGas === null) throw new Error('NETWORK_FEE_DATA_UNAVAILABLE');
      const gasLimit = (estimatedGas * 120n + 99n) / 100n;
      const maximumFee = gasLimit * feePerGas;
      if (balance < value + maximumFee) {
        const available = balance > maximumFee ? balance - maximumFee : 0n;
        throw new Error(
          'INSUFFICIENT_ONCHAIN_BALANCE: spendable ETH after estimated gas is ' +
          ethers.formatEther(available) + ' ETH; requested ' + params.amountEth + ' ETH.'
        );
      }

      const txResponse = await signer.sendTransaction({
        to: params.toAddress,
        value,
        gasLimit
      });

      setActiveTxHash(txResponse.hash);

      // Await network block confirmation 
      await txResponse.wait(1);

      // Trigger instant app-wide data refresh to reflect new balances
      await refetchBalancesNow();
      return txResponse.hash;
    } catch (error) {
      console.error("Standard asset transfer execution halted:", error);
      throw error;
    } finally {
      setIsProcessing(false);
      setActiveTxHash(null);
    }
  }, [expectedConnectedWallet, refetchBalancesNow]);

  /**
   * Pipeline 2: Interoperable Wormhole L2 Cross-Chain Bridges
   */
  const executeCrossChainBridge = useCallback(async (params: WormholeBridgeParams) => {
    throw new Error("Wormhole cross-chain bridge provider is not yet configured for live production execution. Simulated bridging is disabled.");
  }, []);

  return {
    executeStandardTransfer,
    executeCrossChainBridge,
    isProcessing,
    activeTxHash
  };
}
