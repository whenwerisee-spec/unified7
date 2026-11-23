import express from 'express';

export const settlementCallbackRouter = express.Router();

settlementCallbackRouter.use((_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'DISABLED',
    reason: 'Settlement callbacks are disabled until provider-specific signature verification, replay protection, transaction correlation, and durable idempotent ledger posting are implemented.'
  });
});
