import express from 'express';
import { authenticateSession } from './auth-session.js';
import { fetchWiseLiveBalances } from '../src/lib/wise-live-integration.js';
import { coinbaseRequest, parseCoinbaseCredentials } from '../src/lib/coinbase-service.js';
import { isUsableStripeKey } from '../src/lib/api-key-sanitizer.js';

export const integrationGatewayRouter = express.Router();
integrationGatewayRouter.use(authenticateSession);

function requireAuthenticatedUser(req: any, res: any, next: any) {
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
 * Read-only integration control-plane surface.
 *
 * This intentionally exposes no provider credentials, arbitrary URL fetches,
 * raw provider payloads, or execution capability. Only the explicitly implemented Wise, Coinbase, and Stripe read-only adapters are registered.
 * Additional provider operations require independent implementation,
 * review, registration, and permissioning.
 */
integrationGatewayRouter.get('/api/integrations/registry', requireAuthenticatedUser, (req: any, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const ownerUserId = String(process.env.WISE_OWNER_USER_ID || process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
  const ownerEmail = String(process.env.WISE_OWNER_EMAIL || process.env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
  const userEmail = String(req.user?.email || '').trim().toLowerCase();
  const ownerBound = Boolean((ownerUserId || ownerEmail) && (!ownerUserId || String(req.user.id) === ownerUserId) && (!ownerEmail || userEmail === ownerEmail));
  const wiseTokenConfigured = Boolean(String(process.env.WISE_API_TOKEN || process.env.WISE_ALL_ACCESS_KEY || process.env.WISE_PERSONAL_TOKEN || process.env.WISE_ACCESS_TOKEN || '').trim());
  const wiseStatus = !ownerBound ? 'OWNER_BINDING_REQUIRED' : !wiseTokenConfigured ? 'NOT_CONFIGURED' : 'CONFIGURED_UNVERIFIED';
  const coinbaseOwnerId = String(process.env.COINBASE_OWNER_USER_ID || process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
  const coinbaseOwnerEmail = String(process.env.COINBASE_OWNER_EMAIL || process.env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
  const coinbaseOwnerBound = Boolean((coinbaseOwnerId || coinbaseOwnerEmail) && (!coinbaseOwnerId || String(req.user.id) === coinbaseOwnerId) && (!coinbaseOwnerEmail || userEmail === coinbaseOwnerEmail));
  const coinbaseCreds = parseCoinbaseCredentials();
  const coinbaseStatus = !coinbaseOwnerBound ? 'OWNER_BINDING_REQUIRED' : !coinbaseCreds.isValid || coinbaseCreds.keyType !== 'cdp_ec' ? 'NOT_CONFIGURED_OR_UNSUPPORTED_KEY' : 'CONFIGURED_UNVERIFIED';
  const stripeOwnerId = String(process.env.STRIPE_OWNER_USER_ID || process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
  const stripeOwnerEmail = String(process.env.STRIPE_OWNER_EMAIL || process.env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
  const stripeOwnerBound = Boolean((stripeOwnerId || stripeOwnerEmail) && (!stripeOwnerId || String(req.user.id) === stripeOwnerId) && (!stripeOwnerEmail || userEmail === stripeOwnerEmail));
  const stripeStatus = !stripeOwnerBound ? 'OWNER_BINDING_REQUIRED' : !isUsableStripeKey(process.env.STRIPE_SECRET_KEY) || !String(process.env.STRIPE_SECRET_KEY).startsWith('sk_live_') ? 'NOT_CONFIGURED_OR_LIVE_KEY_REQUIRED' : 'CONFIGURED_UNVERIFIED';
  return res.status(200).json({
    success: true,
    scope: 'AUTHENTICATED_READ_ONLY_INTEGRATION_CONTROL_PLANE',
    executionAvailable: false,
    registeredAdapters: [{
      adapterId: 'wise-readonly-balances',
      provider: 'Wise',
      permission: 'R1',
      status: wiseStatus,
      operation: 'read-balances',
      endpoint: '/api/integrations/wise/balances',
      moneyMovementEnabled: false
    }, {
      adapterId: 'stripe-readonly-platform-balance',
      provider: 'Stripe',
      permission: 'R1',
      status: stripeStatus,
      operation: 'read-platform-balance',
      endpoint: '/api/integrations/stripe/balance',
      moneyMovementEnabled: false
    }, {
      adapterId: 'coinbase-readonly-accounts',
      provider: 'Coinbase',
      permission: 'R1',
      status: coinbaseStatus,
      operation: 'read-accounts',
      endpoint: '/api/integrations/coinbase/accounts',
      moneyMovementEnabled: false
    }],
    policy: {
      defaultPermission: 'DENY',
      permissionLevels: {
        R0: 'Public health or metadata only',
        R1: 'Owner-authorized read-only provider data',
        W1: 'Provider write; requires a separately approved operation',
        M1: 'Money movement, signing, or broadcast; disabled in this gateway'
      },
      rawPayloadLogging: false,
      secretsReturned: false,
      arbitraryProviderUrlsAccepted: false
    },
    message: 'Only the Wise, Coinbase, and Stripe read-only adapters are registered; their statuses are configuration metadata, not proof of successful live provider requests.'
  });
});

/**
 * Owner-bound, read-only Wise balance observation. The existing provider
 * client targets Wise's fixed API host and never returns credentials here.
 * Empty/error responses are not represented as zero balances.
 */
integrationGatewayRouter.get('/api/integrations/wise/balances', requireAuthenticatedUser, async (req: any, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const ownerUserId = String(process.env.WISE_OWNER_USER_ID || process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
  const ownerEmail = String(process.env.WISE_OWNER_EMAIL || process.env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
  const userEmail = String(req.user?.email || '').trim().toLowerCase();
  const ownerBound = Boolean((ownerUserId || ownerEmail) && (!ownerUserId || String(req.user.id) === ownerUserId) && (!ownerEmail || userEmail === ownerEmail));
  if (!ownerBound) {
    return res.status(403).json({ success: false, error: 'WISE_OWNER_BINDING_REQUIRED', balances: [], externalBalancesVerified: false });
  }

  const tokenConfigured = Boolean(String(process.env.WISE_API_TOKEN || process.env.WISE_ALL_ACCESS_KEY || process.env.WISE_PERSONAL_TOKEN || process.env.WISE_ACCESS_TOKEN || '').trim());
  if (!tokenConfigured) {
    return res.status(503).json({ success: false, error: 'WISE_CREDENTIALS_NOT_CONFIGURED', balances: [], externalBalancesVerified: false });
  }

  try {
    const providerBalances = await fetchWiseLiveBalances();
    if (!providerBalances.length) {
      return res.status(503).json({ success: false, error: 'WISE_LIVE_BALANCES_UNAVAILABLE', balances: [], externalBalancesVerified: false, message: 'Wise returned no usable balance observations. No zero balance was inferred.' });
    }
    return res.status(200).json({
      success: true,
      provider: 'Wise',
      scope: 'OWNER_BOUND_READ_ONLY_PROVIDER_BALANCES',
      externalBalancesVerified: true,
      moneyMovementEnabled: false,
      observedAt: new Date().toISOString(),
      balances: providerBalances.map((balance) => ({
        profileType: String(balance.type || 'profile'),
        currency: String(balance.currency || ''),
        amount: Number(balance.amount)
      }))
    });
  } catch {
    return res.status(503).json({ success: false, error: 'WISE_PROVIDER_UNAVAILABLE', balances: [], externalBalancesVerified: false, message: 'The live Wise balance request failed. No balance or connectivity was asserted.' });
  }
});

/**
 * Owner-bound Coinbase Advanced Trade account observation. Only CDP ES256
 * credentials are accepted here; legacy HMAC fallback is intentionally not
 * enabled for this gateway. The request is GET-only and returns no account IDs.
 */
integrationGatewayRouter.get('/api/integrations/coinbase/accounts', requireAuthenticatedUser, async (req: any, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const ownerUserId = String(process.env.COINBASE_OWNER_USER_ID || process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
  const ownerEmail = String(process.env.COINBASE_OWNER_EMAIL || process.env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
  const userEmail = String(req.user?.email || '').trim().toLowerCase();
  const ownerBound = Boolean((ownerUserId || ownerEmail) && (!ownerUserId || String(req.user.id) === ownerUserId) && (!ownerEmail || userEmail === ownerEmail));
  if (!ownerBound) {
    return res.status(403).json({ success: false, error: 'COINBASE_OWNER_BINDING_REQUIRED', accounts: [], externalAccountsVerified: false });
  }

  const credentials = parseCoinbaseCredentials();
  if (!credentials.isValid || credentials.keyType !== 'cdp_ec') {
    return res.status(503).json({ success: false, error: 'COINBASE_CDP_ES256_CREDENTIALS_REQUIRED', accounts: [], externalAccountsVerified: false });
  }

  try {
    // Coinbase returns cursor-based pages (maximum limit 250). Bound this
    // request to five pages so a large account set cannot monopolize a worker.
    const MAX_PAGES = 5;
    const PAGE_LIMIT = 250;
    const providerAccounts: Array<{ currency?: string; available_balance?: { value?: string; currency?: string } }> = [];
    const seenCursors = new Set<string>();
    let cursor = '';
    let hasMore = false;
    let pagesFetched = 0;

    for (let page = 0; page < MAX_PAGES; page += 1) {
      const query = cursor
        ? `?limit=${PAGE_LIMIT}&cursor=${encodeURIComponent(cursor)}`
        : `?limit=${PAGE_LIMIT}`;
      const result = await coinbaseRequest<{
        accounts?: Array<{ currency?: string; available_balance?: { value?: string; currency?: string } }>;
        has_next?: boolean;
        cursor?: string;
      }>({
        method: 'GET',
        path: '/api/v3/brokerage/accounts',
        query,
        keyId: credentials.apiKeyId,
        secretRaw: credentials.privateKeyPem,
        timeoutMs: 10000
      });

      if (!result.ok || !Array.isArray(result.data?.accounts)) {
        return res.status(503).json({
          success: false,
          error: 'COINBASE_ACCOUNTS_UNAVAILABLE',
          accounts: [],
          externalAccountsVerified: false,
          pagesFetched
        });
      }

      providerAccounts.push(...result.data.accounts);
      pagesFetched += 1;
      hasMore = result.data.has_next === true;
      if (!hasMore) break;

      const nextCursor = String(result.data.cursor || '');
      if (!nextCursor || nextCursor.length > 2048 || seenCursors.has(nextCursor)) {
        return res.status(503).json({
          success: false,
          error: 'COINBASE_PAGINATION_SCHEMA_UNAVAILABLE',
          accounts: [],
          externalAccountsVerified: false,
          pagesFetched
        });
      }
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    }

    const accounts = providerAccounts.map((account) => {
      const currency = String(account.available_balance?.currency || account.currency || '').trim().toUpperCase();
      const amount = Number(account.available_balance?.value);
      return { currency, availableBalance: Number.isFinite(amount) ? amount : null };
    }).filter((account) => /^[A-Z0-9]{2,12}$/.test(account.currency) && account.availableBalance !== null);

    return res.status(200).json({
      success: true,
      provider: 'Coinbase',
      scope: 'OWNER_BOUND_READ_ONLY_ACCOUNT_BALANCES',
      externalAccountsVerified: true,
      paginationComplete: !hasMore,
      hasMore,
      pagesFetched,
      moneyMovementEnabled: false,
      observedAt: new Date().toISOString(),
      accounts
    });
  } catch {
    return res.status(503).json({ success: false, error: 'COINBASE_PROVIDER_UNAVAILABLE', accounts: [], externalAccountsVerified: false });
  }
});

/**
 * Owner-bound Stripe platform-balance observation. This deliberately queries
 * only the platform /v1/balance endpoint (not connected-account balances),
 * preserves currencies separately, and never invokes payout/transfer APIs.
 */
integrationGatewayRouter.get('/api/integrations/stripe/balance', requireAuthenticatedUser, async (req: any, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const ownerUserId = String(process.env.STRIPE_OWNER_USER_ID || process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
  const ownerEmail = String(process.env.STRIPE_OWNER_EMAIL || process.env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
  const userEmail = String(req.user?.email || '').trim().toLowerCase();
  const ownerBound = Boolean((ownerUserId || ownerEmail) && (!ownerUserId || String(req.user.id) === ownerUserId) && (!ownerEmail || userEmail === ownerEmail));
  if (!ownerBound) {
    return res.status(403).json({ success: false, error: 'STRIPE_OWNER_BINDING_REQUIRED', balances: [], externalBalanceVerified: false });
  }

  const stripeKey = String(process.env.STRIPE_SECRET_KEY || '').trim();
  if (!isUsableStripeKey(stripeKey) || !stripeKey.startsWith('sk_live_')) {
    return res.status(503).json({ success: false, error: 'STRIPE_LIVE_SECRET_NOT_CONFIGURED', balances: [], externalBalanceVerified: false });
  }

  try {
    const response = await fetch('https://api.stripe.com/v1/balance', {
      method: 'GET',
      headers: { Authorization: `Bearer ${stripeKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000)
    });
    if (!response.ok) {
      return res.status(503).json({ success: false, error: 'STRIPE_BALANCE_UNAVAILABLE', balances: [], externalBalanceVerified: false });
    }
    const payload = await response.json() as { available?: Array<{ amount?: number; currency?: string }>; pending?: Array<{ amount?: number; currency?: string }> };
    const normalize = (items: Array<{ amount?: number; currency?: string }> | undefined) => (Array.isArray(items) ? items : []).map((item) => ({
      currency: String(item.currency || '').trim().toUpperCase(),
      amount: Number.isInteger(item.amount) ? Number(item.amount) / 100 : null
    })).filter((item) => /^[A-Z]{3}$/.test(item.currency) && item.amount !== null);
    const available = normalize(payload.available);
    const pending = normalize(payload.pending);
    if (!available.length && !pending.length) {
      return res.status(503).json({ success: false, error: 'STRIPE_BALANCE_SCHEMA_UNAVAILABLE', balances: [], externalBalanceVerified: false });
    }
    return res.status(200).json({
      success: true,
      provider: 'Stripe',
      scope: 'OWNER_BOUND_READ_ONLY_PLATFORM_BALANCE',
      externalBalanceVerified: true,
      moneyMovementEnabled: false,
      observedAt: new Date().toISOString(),
      available,
      pending
    });
  } catch {
    return res.status(503).json({ success: false, error: 'STRIPE_PROVIDER_UNAVAILABLE', balances: [], externalBalanceVerified: false });
  }
});

/**
 * Fail-closed dispatch placeholder. The route deliberately accepts identifiers
 * only; it never accepts a provider URL, credentials, arbitrary headers, or
 * executable payload. No adapter is currently registered.
 */
integrationGatewayRouter.post('/api/integrations/:adapterId/operations/:operationId', requireAuthenticatedUser, (req, res) => {
  const adapterId = String(req.params.adapterId || '');
  const operationId = String(req.params.operationId || '');
  const identifierPattern = /^[a-z][a-z0-9-]{1,62}$/;

  if (!identifierPattern.test(adapterId) || !identifierPattern.test(operationId)) {
    return res.status(400).json({
      success: false,
      error: 'INVALID_ADAPTER_OPERATION',
      executed: false
    });
  }

  res.setHeader('Cache-Control', 'no-store');
  return res.status(501).json({
    success: false,
    error: 'ADAPTER_NOT_REGISTERED',
    adapterId,
    operationId,
    executed: false,
    moneyMovementEnabled: false,
    message: 'No reviewed provider adapter is registered. No external request or financial operation was performed.'
  });
});

export default integrationGatewayRouter;
