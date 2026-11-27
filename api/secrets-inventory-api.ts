import express from 'express';
import { authenticateSession } from './auth-session.js';
import { secretsManager } from '../src/lib/secrets-manager.js';

export const secretsInventoryRouter = express.Router();
secretsInventoryRouter.use(authenticateSession);

function requireAuthenticatedOwner(req: any, res: any, next: any) {
  if (!req.user?.id) {
    return res.status(401).json({
      success: false,
      error: 'UNAUTHORIZED_ACCESS',
      message: 'Authentication required'
    });
  }
  next();
}

/**
 * Metadata-only inventory. Secret values, previews, credentials and key
 * material are never returned to the browser.
 */
secretsInventoryRouter.get('/api/secrets/inventory', requireAuthenticatedOwner, async (req: any, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    await secretsManager.initializeOnStartup();

    const allowedEmails = [
      process.env.SOVEREIGN_OWNER_EMAIL,
      ...(process.env.SOVEREIGN_ADMIN_EMAILS || '').split(',')
    ].map((value) => String(value || '').trim().toLowerCase()).filter(Boolean);
    const allowedUserId = String(process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
    const userEmail = String(req.user?.email || '').trim().toLowerCase();
    const userId = String(req.user?.id || '').trim();

    if (allowedEmails.length === 0 && !allowedUserId) {
      return res.status(503).json({
        success: false,
        error: 'SECRETS_OWNER_BINDING_NOT_CONFIGURED',
        message: 'The server-side secrets inventory is available only after an explicit owner identity binding is configured.'
      });
    }
    if (!(userEmail && allowedEmails.includes(userEmail)) && !(userId && allowedUserId && userId === allowedUserId)) {
      return res.status(403).json({ success: false, error: 'SECRETS_INVENTORY_FORBIDDEN' });
    }

    const inventory = await secretsManager.getSecretsInventory();
    const secrets = inventory.map((item) => ({
      name: item.name,
      source: item.source,
      configured: item.source !== 'missing'
    }));
    return res.status(200).json({
      success: true,
      scope: 'SERVER_SIDE_SECRET_METADATA_ONLY',
      totalCount: secrets.length,
      configuredCount: secrets.filter((item) => item.configured).length,
      missingCount: secrets.filter((item) => !item.configured).length,
      secrets
    });
  } catch {
    return res.status(503).json({
      success: false,
      error: 'SECRETS_INVENTORY_UNAVAILABLE',
      message: 'Secret metadata could not be loaded. No secret values were returned.'
    });
  }
});

export default secretsInventoryRouter;
