import express from 'express';

export const blockchainVaultRouter = express.Router();

blockchainVaultRouter.get('/vault-summary', (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'UNVERIFIED',
    reason: 'No authenticated wallet or custody-provider snapshot is available. Reported asset quantities are not returned as live balances.'
  });
});

blockchainVaultRouter.get('/gas-prices', (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'UNAVAILABLE',
    reason: 'A current chain RPC gas estimate is not configured for this endpoint.'
  });
});

blockchainVaultRouter.post('/verify-tx', (req, res) => {
  const { txHash, network } = req.body || {};
  const hash = String(txHash || '');
  const isValidFormat = /^0x[a-fA-F0-9]{64}$/.test(hash);
  if (!isValidFormat) {
    return res.status(400).json({
      success: false,
      status: 'INVALID_HASH_FORMAT',
      txHash: hash
    });
  }

  return res.status(503).json({
    success: false,
    status: 'UNVERIFIED',
    txHash: hash,
    network: typeof network === 'string' ? network : 'unspecified',
    reason: 'Hash format alone does not prove a transaction exists or is confirmed. Live receipt verification is unavailable.'
  });
});
