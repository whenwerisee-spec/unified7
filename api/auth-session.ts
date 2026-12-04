import { db } from '../src/db/ledger.js';
import { verifySessionToken } from '../src/lib/auth-security.js';

function getJwtSecret(): string {
  // Resolve at request time: server startup loads Secrets Manager values after
  // static module imports have already been evaluated.
  return String(process.env.JWT_SECRET || '').trim();
}

// Shared in-memory session revocation registry, preserved across middleware imports.
export const activeSessions = new Set<string>();

export function authenticateSession(req: any, res: any, next: any) {
  let token = '';
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const cookies = cookieHeader.split(';').reduce((acc: Record<string, string>, c: string) => {
      const [name, ...valParts] = c.trim().split('=');
      if (name) acc[name] = decodeURIComponent(valParts.join('='));
      return acc;
    }, {});
    token = cookies['cb_session'] || '';
  }
  if (!token && req.headers.authorization) {
    const authParts = req.headers.authorization.split(' ');
    if (authParts[0] === 'Bearer' && authParts[1]) token = authParts[1];
  }
  if (!token) return next();
  const jwtSecret = getJwtSecret();
  if (jwtSecret.length < 32) {
    return res.status(503).json({ error: 'AUTH_CONFIG_UNAVAILABLE', message: 'A configured production JWT secret is required.' });
  }
  try {
    const claims = verifySessionToken(token, jwtSecret);
    if (!claims) return next();
    if (claims.sid && !activeSessions.has(claims.sid)) return next();
    const users = db.execute('SELECT * FROM users WHERE id = ?', [claims.sub]);
    if (!users || users.length === 0) return next();
    const user = users[0];
    req.user = { id: user.id, email: user.email, name: user.name, mfa: claims.mfa };
  } catch {
    // Invalid tokens proceed as unauthenticated; protected handlers reject them.
  }
  next();
}
