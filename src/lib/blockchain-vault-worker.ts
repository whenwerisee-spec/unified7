/**
 * Browser worker for deterministic portfolio valuation only.
 * On-chain receipt verification must be performed by a trusted server-side
 * RPC adapter and must include a fetched receipt and confirmation policy.
 */
self.onmessage = async (event: MessageEvent) => {
  const { type, payload } = event.data || {};

  if (type === 'CALCULATE_VAULT_VALUATION') {
    try {
      const holdings = Array.isArray(payload?.holdings) ? payload.holdings : [];
      let totalUsdValuation = 0;
      const processedAssets = holdings.map((asset: any) => {
        const balance = Number(asset.balance);
        const price = Number(asset.priceUsd);
        const hasValidInputs = Number.isFinite(balance) && Number.isFinite(price) && balance >= 0 && price >= 0;
        const valuation = hasValidInputs ? Number((balance * price).toFixed(2)) : null;
        if (valuation !== null) totalUsdValuation += valuation;
        return { ...asset, valuationUsd: valuation, valuationStatus: hasValidInputs ? 'CALCULATED' : 'UNAVAILABLE' };
      });

      self.postMessage({
        type: 'VALUATION_SUCCESS',
        totalUsdValuation: Number(totalUsdValuation.toFixed(2)),
        processedAssets,
        valuationIsPartial: processedAssets.some((asset: any) => asset.valuationUsd === null),
        timestamp: new Date().toISOString()
      });
    } catch (err: any) {
      self.postMessage({ type: 'VALUATION_ERROR', message: err?.message || 'Vault valuation calculation failed' });
    }
    return;
  }

  if (type === 'VERIFY_ONCHAIN_RECEIPT') {
    const txHash = String(payload?.txHash || '');
    const validHashFormat = /^0x[a-fA-F0-9]{64}$/.test(txHash);
    self.postMessage({
      type: 'ONCHAIN_RECEIPT_UNVERIFIED',
      txHash,
      network: payload?.network || null,
      validHashFormat,
      confirmed: false,
      verificationStatus: 'NOT_CHECKED_ON_CHAIN',
      message: 'Hash format alone is not proof of broadcast, inclusion, or confirmation. Use the server-side RPC receipt verifier.',
      timestamp: new Date().toISOString()
    });
  }
};
