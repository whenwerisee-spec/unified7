import express from 'express';

export const rebalancerRouter = express.Router();

rebalancerRouter.get('/status', (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'UNVERIFIED',
    reason: 'No reconciled, authenticated portfolio snapshot is available for allocation calculations.'
  });
});

rebalancerRouter.post('/execute', (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'DISABLED',
    reason: 'Portfolio rebalancing is disabled until authenticated custody balances, a durable double-entry ledger, and independently verified execution providers are available.'
  });
});
