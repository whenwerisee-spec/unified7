import express from 'express';

export const treasuryAnalyticsRouter = express.Router();

treasuryAnalyticsRouter.use((_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'UNVERIFIED',
    reason: 'Treasury analytics are unavailable until authenticated custody balances, current oracle prices, and provider evidence are reconciled.'
  });
});
