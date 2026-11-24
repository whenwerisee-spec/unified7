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

const customRouter = express.Router();
function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET || '';
  if (secret.length < 32) {
    throw new Error('JWT_SECRET must be explicitly configured with at least 32 characters.');
  }
  return secret;
}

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

  try {
    const claims = verifySessionToken(token, getJwtSecret());
    if (!claims) {
      return next();
    }

    // Every accepted session must carry a registered session ID. A missing
    // or non-active ID is rejected, including after process restart.
    if (!claims.sid || !activeSessions.has(claims.sid)) {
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
customRouter.post('/api/auth/reset-password', (req, res) => {
  return res.status(503).json({
    success: false,
    error: 'SECURE_PASSWORD_RECOVERY_NOT_CONFIGURED',
    message: 'Password recovery is disabled until a verified, single-use recovery-token flow is configured. No account password was changed.'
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

    // Generate session
    const sid = generateSessionId();
    activeSessions.add(sid);

    // Password-only login is not MFA. Do not mint an MFA-passed claim unless
    // an enabled TOTP factor was actually verified above.
    const hasPassedMfa = Boolean(user.twoFactorEnabled);

    const token = signSessionToken(
      { sub: user.id, email: user.email, sid, mfa: hasPassedMfa, name: user.name },
      getJwtSecret(),
      900
    );

    res.setHeader('Set-Cookie', `cb_session=${token}; Path=/; HttpOnly; Secure; SameSite=Strict`);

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

  res.setHeader('Set-Cookie', 'cb_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  return res.status(200).json({ success: true, message: 'Successfully logged out' });
});

// GET /api/messaging/emails (Protected Route)
customRouter.get('/api/messaging/emails', requireAuth, (req, res) => {
  return res.status(200).json({ success: true, emails: [] });
});

// Coinbase trade execution is disabled until authenticated exchange credentials,
// provider-side order state, balance checks, durable idempotency, and reconciliation
// are implemented. Never cache a synthetic failure as an order result.
customRouter.post('/api/coinbase/trade', requireAuth, (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'NOT_EXECUTED',
    error: 'COINBASE_TRADE_ADAPTER_NOT_CONFIGURED',
    ledgerChanged: false,
    externalExecution: false,
    message: 'No authenticated Coinbase trading adapter is connected. No order was submitted and no funds were moved.'
  });
});

// Exchange execution requires a verified live exchange adapter.customRouter.post('/api/exchanges/trade', requireAuth, (_req, res) => {  return res.status(501).json({ success: false, error: 'EXCHANGE_NOT_CONNECTED', message: 'No live exchange adapter is connected; no trade was executed.' });});

// Risk assessment requires a configured live policy engine.customRouter.post('/api/trade/audit-risk', requireAuth, (_req, res) => {  return res.status(501).json({ success: false, error: 'RISK_ENGINE_NOT_CONNECTED', message: 'No live risk engine is connected; no low-risk decision was asserted.' });});

// Spendability is not asserted without live balances and rail health.customRouter.get('/api/transactions/spendability', requireAuth, (_req, res) => {  return res.status(503).json({ error: 'SPENDABILITY_UNAVAILABLE', message: 'Live balance and rail verification is not available; spendability was not asserted.' });});

// GET /api/exchanges/etransfer/get/:id (Protected Route)
customRouter.get('/api/exchanges/etransfer/get/:id', requireAuth, (req, res) => {
  return res.status(404).json({ error: 'NOT_FOUND', message: 'E-transfer not found' });
});

// Legacy bank OAuth redirects are disabled until a real provider adapter
// implements signed state, PKCE, callback validation, token exchange, and
// provider-side settlement confirmation. Never fabricate authorization codes.
customRouter.post('/api/withdraw/redirect', requireAuth, (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'NOT_EXECUTED',
    error: 'BANK_WITHDRAWAL_OAUTH_NOT_CONFIGURED',
    externalExecution: false,
    ledgerChanged: false,
    message: 'No authenticated bank OAuth adapter is connected. No withdrawal or bank authorization was initiated.'
  });
});

customRouter.get('/api/withdraw/callback', (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'NOT_VERIFIED',
    error: 'BANK_WITHDRAWAL_CALLBACK_NOT_CONFIGURED',
    message: 'The bank callback cannot validate state or exchange authorization codes. No code was forwarded or treated as proof of settlement.'
  });
});

// Interac finalization requires a verified live banking adapter and provider receipt.customRouter.post('/api/v1/interac/finalize', requireAuth, (_req, res) => {  return res.status(501).json({ error: 'INTERAC_PROVIDER_NOT_CONNECTED', message: 'No live Interac adapter is connected; no wallet debit, transaction hash, or completed withdrawal was created.' });});

// Prices require an authoritative market-data provider; no in-memory or random prices are served.customRouter.get('/api/prices', (_req, res) => {  return res.status(503).json({ error: 'PRICE_PROVIDER_NOT_CONNECTED', message: 'No live market-data provider is configured; no price snapshot was generated.' });});
});

// Coinbase compatibility endpoints do not have an authenticated provider adapter.
// They must not claim configuration, live balances, or deposits from local fixtures.
customRouter.get('/api/coinbase/config', requireAuth, (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'NOT_VERIFIED',
    error: 'COINBASE_CONFIGURATION_NOT_VERIFIED',
    message: 'No authenticated Coinbase configuration/health adapter is connected to this route.'
  });
});

customRouter.post('/api/coinbase/config', requireAuth, (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'NOT_EXECUTED',
    error: 'COINBASE_CONFIGURATION_UPDATE_NOT_SUPPORTED',
    message: 'This compatibility route cannot update provider credentials or configuration.'
  });
});

// A database wallet row is not an exchange balance. Do not invent holdings or
// use a fallback user identity. The authoritative provider balance adapter is absent.
customRouter.get('/api/coinbase/balances', requireAuth, (_req: any, res) => {
  return res.status(503).json({
    success: false,
    status: 'NOT_VERIFIED',
    error: 'COINBASE_BALANCE_ADAPTER_NOT_CONFIGURED',
    message: 'No authenticated Coinbase account-balance adapter is connected. Local wallet records are not represented as Coinbase balances.'
  });
});

// No external deposit adapter: do not create a fake transaction ID or report success.
customRouter.post('/api/coinbase/deposit', requireAuth, (_req, res) => {
  return res.status(503).json({
    success: false,
    error: 'COINBASE_DEPOSIT_ADAPTER_NOT_CONFIGURED',
    status: 'NOT_EXECUTED',
    ledgerChanged: false,
    externalExecution: false,
    message: 'Deposit is unavailable because no authenticated Coinbase deposit adapter is connected.'
  });
});

// POST /api/coinbase/withdraw
// This legacy compatibility route has no authenticated provider settlement adapter.
// Never manufacture a successful withdrawal or transaction reference.
customRouter.post('/api/coinbase/withdraw', requireAuth, (_req, res) => {
  return res.status(503).json({
    success: false,
    error: 'COINBASE_WITHDRAWAL_ADAPTER_NOT_CONFIGURED',
    status: 'NOT_EXECUTED',
    ledgerChanged: false,
    externalExecution: false,
    message: 'Withdrawal is unavailable: no authenticated Coinbase settlement adapter is connected to this route.'
  });
});

// POST /api/coinbase/send
// This legacy compatibility route has no authenticated provider settlement adapter.
// Never manufacture a successful transfer or transaction reference.
customRouter.post('/api/coinbase/send', requireAuth, (_req, res) => {
  return res.status(503).json({
    success: false,
    error: 'COINBASE_SEND_ADAPTER_NOT_CONFIGURED',
    status: 'NOT_EXECUTED',
    ledgerChanged: false,
    externalExecution: false,
    message: 'Transfer is unavailable: no authenticated Coinbase settlement adapter is connected to this route.'
  });
});

// No quiz-reward provider or ledger credit workflow is configured.
customRouter.post('/api/coinbase/quiz', requireAuth, (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'NOT_EXECUTED',
    error: 'QUIZ_REWARD_ADAPTER_NOT_CONFIGURED',
    ledgerChanged: false,
    message: 'No reward was credited; a verified reward policy and ledger workflow are not connected.'
  });
});

// GET & POST /api/coinbase/test
// A local route response is not proof of an authenticated Coinbase connection.
customRouter.all('/api/coinbase/test', (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'NOT_VERIFIED',
    error: 'COINBASE_CONNECTIVITY_NOT_VERIFIED',
    message: 'No authenticated Coinbase provider health check is configured on this route.'
  });
});

// GET /api/runtime/config
// Do not publish hardcoded claims about production mode, MFA, or KYC state.
customRouter.get('/api/runtime/config', (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'NOT_VERIFIED',
    error: 'RUNTIME_CONFIGURATION_NOT_VERIFIED',
    message: 'Runtime security posture must be obtained from the authenticated server configuration.'
  });
});

// POST /api/dev/run-tests
// Test results must come from an actual test runner, never a static success response.
customRouter.post('/api/dev/run-tests', (_req, res) => {
  return res.status(503).json({
    success: false,
    status: 'NOT_EXECUTED',
    error: 'TEST_RUNNER_NOT_CONNECTED',
    message: 'No server-side test runner is connected to this endpoint. Use the repository CI workflow for test evidence.'
  });
});

export default customRouter;
