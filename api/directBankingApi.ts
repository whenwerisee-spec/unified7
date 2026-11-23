import express from 'express';

export const directBankingRouter = express.Router();

directBankingRouter.use((_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'DISABLED',
    reason: 'No authenticated bank API integration is available for account balances, linked institutions, or direct deposits. No local request can mark a bank transfer as dispatched or settled.'
  });
});
