import assert from 'node:assert/strict';
import { signSessionToken } from '../src/lib/auth-security.ts';

// Reproduce production ordering: auth middleware is imported before Secret Manager
// populates process.env.JWT_SECRET during asynchronous server bootstrap.
const previousSecret = process.env.JWT_SECRET;
delete process.env.JWT_SECRET;

try {
  const { authenticateSession } = await import('../api/auth-session.ts');
  const runtimeSecret = 'runtime-loaded-jwt-secret-32-chars-minimum';
  process.env.JWT_SECRET = runtimeSecret;

  const token = signSessionToken({ sub: 'bootstrap-order-regression-user' }, runtimeSecret);
  let nextCalled = false;
  let statusCode: number | undefined;
  let responseBody: unknown;

  authenticateSession(
    { headers: { authorization: `Bearer ${token}` } },
    {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: unknown) {
        responseBody = body;
        return this;
      }
    },
    () => { nextCalled = true; }
  );

  assert.equal(statusCode, undefined, 'A JWT secret loaded after module import must not trigger AUTH_CONFIG_UNAVAILABLE.');
  assert.equal(responseBody, undefined, 'No auth configuration error should be returned.');
  assert.equal(nextCalled, true, 'Middleware should continue after resolving the runtime JWT secret.');
  console.log('JWT secret bootstrap-order regression test passed.');
} finally {
  if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret;
}
