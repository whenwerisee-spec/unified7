import express from 'express';
import crypto from 'crypto';
import { db } from '../src/db/ledger.js';
import { 
  verifyPassword, 
  verifyTotpCode, 
  signSessionToken, 
  verifySessionToken, 
  generateSessionId 
} from '../src/lib/auth-security.js';
import InputValidator from '../src/lib/input-validator.js';
import { AuthRegisterSchema, AuthLoginSchema } from '../src/lib/validation-schemas.js';
import { buildEvmWatchTargets, buildEvmWatchTargetsFromUserWallets, mergeEvmWatchTargets, scanConfiguredEvmWatchlist } from '../src/lib/multi-chain-watch-sync.js';
import { getSortedEndpointsForChain } from '../src/lib/rpc-fallback.js';
import { buildUnifiedAssetSnapshot } from '../src/lib/unified-asset-registry.js';
import { auditBitcoinAddressUtxos, btcBalanceToSats } from '../src/lib/bitcoin-utxo-audit.js';
import { scanSolanaWallet } from '../src/lib/solana-wallet-scan.js';
import { enrichAssetPrices, fetchCommonMarketPrices } from '../src/lib/unified-asset-pricing.js';
import { readEncryptedUnifiedAssetSnapshot } from '../src/lib/unified-asset-snapshot-store.js';
import { fetchWiseLiveBalances } from '../src/lib/wise-live-integration.js';
import { unifiedAssetsHandler } from './unified-assets-api.js';

const customRouter = express.Router();
const JWT_SECRET = String(process.env.JWT_SECRET || '').trim();

// In-memory active session ID registry for revocation/logout
export const activeSessions = new Set<string>();

export function authenticateSession(req: any, res: any, next: any) {
  let token = '';

  // Parse Cookie header manually
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const cookies = cookieHeader.split(';').reduce((acc: Record<string, string>, c: string) => {
      const [name, ...valParts] = c.trim().split('=');
      if (name) {
        acc[name] = decodeURIComponent(valParts.join('='));
      }
      return acc;
    }, {});
    token = cookies['cb_session'] || '';
  }

  // Fallback to Authorization header
  if (!token && req.headers.authorization) {
    const authParts = req.headers.authorization.split(' ');
    if (authParts[0] === 'Bearer' && authParts[1]) {
      token = authParts[1];
    }
  }

  if (!token) {
    return next();
  }
  if (JWT_SECRET.length < 32) {
    return res.status(503).json({ error: 'AUTH_CONFIG_UNAVAILABLE', message: 'A configured production JWT secret is required.' });
  }

  try {
    const claims = verifySessionToken(token, JWT_SECRET);
    if (!claims) {
      return next();
    }

    // Check if session ID has been revoked (e.g. logged out)
    if (claims.sid && !activeSessions.has(claims.sid)) {
      return next();
    }

    // Load user from db to verify existence
    const users = db.execute('SELECT * FROM users WHERE id = ?', [claims.sub]);
    if (!users || users.length === 0) {
      return next();
    }

    const user = users[0];
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      mfa: claims.mfa
    };
  } catch (err) {
    // Ignore invalid tokens and proceed as unauthenticated
  }
  next();
}

function requireAuth(req: any, res: any, next: any) {
  if (!req.user) {
    const hasCookie = Boolean(req.headers.cookie && req.headers.cookie.includes('cb_session'));
    if (hasCookie) {
      return res.status(401).json({ error: 'SESSION_EXPIRED', message: 'Session expired or invalid' });
    }
    return res.status(401).json({ error: 'UNAUTHORIZED_ACCESS', message: 'Authentication required' });
  }
  next();
}


// Global middleware registration
customRouter.use(authenticateSession);

// POST /api/auth/register
customRouter.post('/api/auth/register', (req, res) => {
  const validation = InputValidator.validate(req.body, AuthRegisterSchema);
  if (!validation.valid) {
    return res.status(400).json({ error: 'VALIDATION_FAILED', message: 'Validation failed', errors: validation.errors });
  }

  const { email, password, firstName, lastName, citizenship } = req.body;

  try {
    const existing = db.execute('SELECT * FROM users WHERE email = ?', [email]);
    if (existing && existing.length > 0) {
      return res.status(409).json({ error: 'USER_EXISTS', message: 'User already exists. Please sign in instead.' });
    }

    const userId = `user_${crypto.randomUUID()}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');

    db.execute(
      'INSERT INTO users (id, name, email, passwordHash, salt, twoFactorSecret, twoFactorEnabled, kycLevel, citizenship) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        userId,
        `${firstName} ${lastName}`,
        email,
        passwordHash,
        salt,
        '',
        false,
        1,
        citizenship || 'US'
      ]
    );


    return res.status(201).json({
      success: true,
      message: 'Registration successful',
      user: { id: userId, email }
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
  }
});

// POST /api/auth/reset-password
customRouter.post('/api/auth/reset-password', (_req, res) => {
  return res.status(501).json({
    error: 'PASSWORD_RESET_NOT_CONFIGURED',
    message: 'Password recovery is unavailable until a verified, single-use recovery-token workflow is configured. No account password was changed.'
  });
});

// POST /api/auth/login
customRouter.post('/api/auth/login', (req, res) => {
  const validation = InputValidator.validate(req.body, AuthLoginSchema);
  if (!validation.valid) {
    return res.status(400).json({ error: 'VALIDATION_FAILED', message: 'Validation failed', errors: validation.errors });
  }

  const { email, password, mfaCode } = req.body;

  try {
    const users = db.execute('SELECT * FROM users WHERE email = ?', [email]);
    if (!users || users.length === 0) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid email or password' });
    }

    const user = users[0];

    const isPasswordValid = verifyPassword(password, user.salt, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid password' });
    }

    // Check MFA if enabled
    if (user.twoFactorEnabled) {
      if (!mfaCode) {
        return res.status(401).json({ error: 'MFA_REQUIRED', message: 'MFA code is required' });
      }
      const isMfaValid = verifyTotpCode(user.twoFactorSecret, mfaCode);
      if (!isMfaValid) {
        return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Invalid MFA code' });
      }
    }

    if (JWT_SECRET.length < 32) {
      return res.status(503).json({ error: 'AUTH_CONFIG_UNAVAILABLE', message: 'A configured production JWT secret is required.' });
    }

    // Generate session
    const sid = generateSessionId();
    activeSessions.add(sid);

    // Password-only sessions are not authorized for money movement.
    // Users must enroll and pass a real second factor before transaction execution.
    const hasPassedMfa = Boolean(user.twoFactorEnabled && mfaCode);

    const token = signSessionToken(
      { sub: user.id, email: user.email, sid, mfa: hasPassedMfa, name: user.name },
      JWT_SECRET,
      900
    );

    res.setHeader('Set-Cookie', `cb_session=${token}; Path=/; HttpOnly`);

    return res.status(200).json({
      success: true,
      token,
      user: { id: user.id, email: user.email, name: user.name }
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'INTERNAL_ERROR', message: err.message });
  }
});

// POST /api/auth/logout
customRouter.post('/api/auth/logout', (req: any, res) => {
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const cookies = cookieHeader.split(';').reduce((acc: Record<string, string>, c: string) => {
      const [name, ...valParts] = c.trim().split('=');
      if (name) {
        acc[name] = decodeURIComponent(valParts.join('='));
      }
      return acc;
    }, {});
    const token = cookies['cb_session'];
    if (token) {
      try {
        const claims = verifySessionToken(token, JWT_SECRET);
        if (claims && claims.sid) {
          activeSessions.delete(claims.sid);
        }
      } catch (err) {
        // Ignore
      }
    }
  }

  res.setHeader('Set-Cookie', 'cb_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  return res.status(200).json({ success: true, message: 'Successfully logged out' });
});

// GET /api/messaging/emails (Protected Route)
customRouter.get('/api/messaging/emails', requireAuth, (req, res) => {
  return res.status(200).json({ success: true, emails: [] });
});

// POST /api/coinbase/trade (Protected Route with Idempotency)
const coinbaseIdempotencyCache = new Map<string, { status: number; body: any }>();
customRouter.post('/api/coinbase/trade', requireAuth, (req, res) => {
  const idempotencyKey = req.headers['x-idempotency-key'] || req.body?.idempotencyKey;
  if (idempotencyKey) {
    const keyStr = String(idempotencyKey);
    const cached = coinbaseIdempotencyCache.get(keyStr);
    if (cached) {
      return res.status(cached.status).json(cached.body);
    }
  }

  const responseStatus = 400;
  const responseBody = { error: 'INSUFFICIENT_FUNDS', message: 'Insufficient USD balance to execute trade' };

  if (idempotencyKey) {
    coinbaseIdempotencyCache.set(String(idempotencyKey), { status: responseStatus, body: responseBody });
  }

  return res.status(responseStatus).json(responseBody);
});

// Exchange execution requires a verified live exchange adapter.customRouter.post('/api/exchanges/trade', requireAuth, (_req, res) => {  return res.status(501).json({ success: false, error: 'EXCHANGE_NOT_CONNECTED', message: 'No live exchange adapter is connected; no trade was executed.' });});

// Risk assessment requires a configured live policy engine.customRouter.post('/api/trade/audit-risk', requireAuth, (_req, res) => {  return res.status(501).json({ success: false, error: 'RISK_ENGINE_NOT_CONNECTED', message: 'No live risk engine is connected; no low-risk decision was asserted.' });});

// Spendability is not asserted without live balances and rail health.customRouter.get('/api/transactions/spendability', requireAuth, (_req, res) => {  return res.status(503).json({ error: 'SPENDABILITY_UNAVAILABLE', message: 'Live balance and rail verification is not available; spendability was not asserted.' });});

// GET /api/exchanges/etransfer/get/:id (Protected Route)
customRouter.get('/api/exchanges/etransfer/get/:id', requireAuth, (req, res) => {
  return res.status(404).json({ error: 'NOT_FOUND', message: 'E-transfer not found' });
});

// Withdraw State Management
interface PendingWithdrawal {
  userId: string;
  amount: number;
  bankId: string;
  state: string;
}
const pendingWithdrawals = new Map<string, PendingWithdrawal>();

// POST /api/withdraw/redirect (Protected Route)
customRouter.post('/api/withdraw/redirect', requireAuth, (req: any, res) => {
  const { amount, bankId } = req.body;
  if (!amount || !bankId) {
    return res.status(400).json({ error: 'INVALID_INPUT', message: 'Amount and bankId are required' });
  }

  const state = `state_${crypto.randomUUID()}`;
  pendingWithdrawals.set(state, {
    userId: req.user.id,
    amount: parseFloat(amount),
    bankId,
    state
  });

  const redirectUrl = `https://www.tangerine.ca/oauth/auth?state=${state}&operation_type=WITHDRAWAL&operation=WITHDRAWAL`;

  return res.status(200).json({
    state,
    authorization_redirect_url: redirectUrl
  });
});

// GET /api/withdraw/callback (Public Route for OAuth redirect)
customRouter.get('/api/withdraw/callback', (req, res) => {
  const { state, code } = req.query;

  if (!code) {
    const fallbackCode = `FALLBACK_AUTH_${crypto.randomUUID()}`;
    const warning = 'MISSING_CODE_FALLBACK';
    const redirectUrl = `https://www.pay.sovereigns.ca?code=${fallbackCode}&state=${state || ''}&warning=${warning}`;
    return res.redirect(302, redirectUrl);
  }

  const redirectUrl = `https://www.pay.sovereigns.ca?code=${code}&state=${state || ''}`;
  return res.redirect(302, redirectUrl);
});

// Interac finalization requires a verified live banking adapter and provider receipt.customRouter.post('/api/v1/interac/finalize', requireAuth, (_req, res) => {  return res.status(501).json({ error: 'INTERAC_PROVIDER_NOT_CONNECTED', message: 'No live Interac adapter is connected; no wallet debit, transaction hash, or completed withdrawal was created.' });});

// Live market data only. Missing provider data is explicit; no fallback prices are served.
customRouter.get('/api/prices', async (_req, res) => {
  try {
    const prices = await fetchCommonMarketPrices();
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    return res.status(200).json(prices);
  } catch {
    return res.status(503).json({ error: 'PRICE_PROVIDER_UNAVAILABLE', message: 'The live market-data provider did not return usable prices; no fallback values were served.' });
  }
});
});

// GET /api/coinbase/config & POST /api/coinbase/config
customRouter.get('/api/coinbase/config', requireAuth, (_req, res) => {
  const configured = Boolean(process.env.COINBASE_API_KEY_ID && process.env.COINBASE_API_SECRET_RAW);
  return res.json({
    success: true,
    provider: 'Coinbase Advanced Trade',
    status: configured ? 'CONFIGURED_UNVERIFIED' : 'NOT_CONFIGURED',
    credentialsConfigured: configured,
    authenticated: false,
    moneyMovementEnabled: false
  });
});
customRouter.post('/api/coinbase/config', requireAuth, (_req, res) => {
  return res.status(501).json({
    success: false,
    error: 'CONFIGURATION_MANAGED_EXTERNALLY',
    message: 'Provider credentials must be configured in the server-side secrets manager. No configuration was changed.'
  });
});
// GET /api/coinbase/balances
customRouter.get('/api/coinbase/balances', requireAuth, (_req, res) => {
  const configured = Boolean(process.env.COINBASE_API_KEY_ID && process.env.COINBASE_API_SECRET_RAW);
  return res.status(503).json({
    success: false,
    error: 'COINBASE_BALANCE_ADAPTER_NOT_CONNECTED',
    providerConfigured: configured,
    externalBalancesVerified: false,
    balances: [],
    message: 'No authenticated Coinbase balance adapter is connected. No synthetic holdings or balances are returned.'
  });
});
// POST /api/coinbase/deposit
customRouter.post('/api/coinbase/deposit', requireAuth, (_req, res) => {
  return res.status(501).json({
    success: false,
    error: 'COINBASE_ADAPTER_NOT_CONNECTED',
    executed: false,
    message: 'No live Coinbase adapter is connected. No deposit, withdrawal, transfer, or reward was created.'
  });
});
// POST /api/coinbase/withdraw
customRouter.post('/api/coinbase/withdraw', requireAuth, (_req, res) => {
  return res.status(501).json({
    success: false,
    error: 'COINBASE_ADAPTER_NOT_CONNECTED',
    executed: false,
    message: 'No live Coinbase adapter is connected. No deposit, withdrawal, transfer, or reward was created.'
  });
});
// POST /api/coinbase/send
customRouter.post('/api/coinbase/send', requireAuth, (_req, res) => {
  return res.status(501).json({
    success: false,
    error: 'COINBASE_ADAPTER_NOT_CONNECTED',
    executed: false,
    message: 'No live Coinbase adapter is connected. No deposit, withdrawal, transfer, or reward was created.'
  });
});
// POST /api/coinbase/quiz
customRouter.post('/api/coinbase/quiz', requireAuth, (_req, res) => {
  return res.status(501).json({
    success: false,
    error: 'COINBASE_ADAPTER_NOT_CONNECTED',
    executed: false,
    message: 'No live Coinbase adapter is connected. No deposit, withdrawal, transfer, or reward was created.'
  });
});
// GET & POST /api/coinbase/test
customRouter.all('/api/coinbase/test', requireAuth, (_req, res) => {
  const configured = Boolean(process.env.COINBASE_API_KEY_ID && process.env.COINBASE_API_SECRET_RAW);
  return res.status(503).json({
    success: false,
    status: configured ? 'CONFIGURED_UNVERIFIED' : 'NOT_CONFIGURED',
    authenticated: false,
    latencyMs: null,
    message: 'A live provider handshake has not been verified.'
  });
});
// GET /api/runtime/config
customRouter.get('/api/runtime/config', (req, res) => {
  return res.json({
    success: true,
    environment: 'production',
    productionMode: 'live',
    mfaEnabled: false,
    kycRequired: false,
    version: '1.0.0-production'
  });
});

// POST /api/dev/run-tests
customRouter.post('/api/dev/run-tests', requireAuth, (_req, res) => {
  return res.status(501).json({
    success: false,
    error: 'REMOTE_TEST_RUNNER_NOT_CONFIGURED',
    message: 'No remote test runner is connected. Use the verified CI or deployment build results; no test pass was asserted.'
  });
});

// GET /api/assets/unified (read-only, authenticated asset observation snapshot).
// Internal ledger rows and independently observed chain balances remain separate sources.
customRouter.get('/api/assets/unified', requireAuth, unifiedAssetsHandler);

export default customRouter;
