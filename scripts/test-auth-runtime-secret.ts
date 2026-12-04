import assert from 'node:assert/strict';
import { activeSessions, authenticateSession } from '../api/auth-session';
import { db } from '../src/db/ledger';
import { signSessionToken } from '../src/lib/auth-security';

const originalSecret = process.env.JWT_SECRET;
const originalExecute = db.execute;
const testSecret = 'runtime-loaded-jwt-secret-0123456789abcdef';
const sessionId = 'synthetic-runtime-secret-session';

try {
  // Simulate the server importing auth middleware before Secrets Manager loads
  // JWT_SECRET, then supplying it before the first authenticated request.
  delete process.env.JWT_SECRET;
  activeSessions.add(sessionId);
  (db as any).execute = () => [{
    id: 'synthetic-user',
    email: 'synthetic@example.invalid',
    name: 'Synthetic User'
  }];
  process.env.JWT_SECRET = testSecret;

  const token = signSessionToken({
    sub: 'synthetic-user',
    email: 'synthetic@example.invalid',
    sid: sessionId,
    mfa: true
  }, testSecret);

  const req: any = { headers: { authorization: `Bearer ${token}` } };
  let nextCalled = false;
  const res: any = {
    statusCode: 200,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; }
  };

  authenticateSession(req, res, () => { nextCalled = true; });

  assert.equal(nextCalled, true, 'Valid session should continue after runtime secret initialization');
  assert.equal(req.user?.id, 'synthetic-user', 'User should be resolved using the valid session');
  assert.equal(req.user?.mfa, true, 'MFA claim should be preserved');
  console.log('PASS: auth middleware reads JWT_SECRET at request time after late runtime initialization.');
} finally {
  activeSessions.delete(sessionId);
  (db as any).execute = originalExecute;
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
}
