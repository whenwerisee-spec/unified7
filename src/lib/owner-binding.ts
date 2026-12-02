export type SovereignOwnerBindingResult = 'unconfigured' | 'match' | 'mismatch';

export interface SovereignOwnerIdentity {
  id?: unknown;
  email?: unknown;
}

/**
 * Evaluates the explicit principal identity binding without consulting broad
 * admin allowlists. When both identity attributes are configured, both must
 * match the authenticated session.
 */
export function evaluateSovereignOwnerBinding(
  user: SovereignOwnerIdentity,
  env: NodeJS.ProcessEnv = process.env
): SovereignOwnerBindingResult {
  const ownerUserId = String(env.SOVEREIGN_OWNER_USER_ID || '').trim();
  const ownerEmail = String(env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
  const hasUserIdBinding = Boolean(ownerUserId);
  const hasEmailBinding = Boolean(ownerEmail);

  if (!hasUserIdBinding && !hasEmailBinding) return 'unconfigured';

  const userIdMatches = hasUserIdBinding && String(user.id || '').trim() === ownerUserId;
  const emailMatches = hasEmailBinding && String(user.email || '').trim().toLowerCase() === ownerEmail;
  const isOwner = hasUserIdBinding && hasEmailBinding
    ? userIdMatches && emailMatches
    : hasUserIdBinding
      ? userIdMatches
      : emailMatches;

  return isOwner ? 'match' : 'mismatch';
}
