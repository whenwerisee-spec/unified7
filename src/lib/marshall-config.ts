import { ethers } from 'ethers';

export type MarshallConfigSnapshot = {
  address: string;
  ledgerBalance: number | null;
  baseline: number | null;
  hasPrivateKey: boolean;
  lastUpdate: string | null;
  status: 'STABLE' | 'UNCONFIGURED' | 'MISMATCH';
};

function getBrowserAddressOverride(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem('cb_marshall_address_override') || '';
  } catch {
    return '';
  }
}

function sameValidAddress(candidate: string, expected: string): boolean {
  return Boolean(candidate && ethers.isAddress(candidate) &&
    ethers.getAddress(candidate) === ethers.getAddress(expected));
}

function derivePrivateKeyAddress(privateKey: string): string {
  if (!privateKey) return '';
  try {
    return new ethers.Wallet(privateKey).address;
  } catch {
    return '';
  }
}

export function deriveMarshallAddress(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.VITE_MARSHALL_ADDRESS || env.MARSHALL_ADDRESS || '';
  const privateKey = env.MARSHALL_WALLET_PRIVATE_KEY || '';
  const override = getBrowserAddressOverride();
  const derived = derivePrivateKeyAddress(privateKey);

  // A configured key is authoritative. Never let a browser override bypass a mismatch.
  if (privateKey) {
    if (!derived) return '';
    if (configured && !sameValidAddress(configured, derived)) return '';
    if (override && !sameValidAddress(override, derived)) return '';
    return derived;
  }

  // Address-only values can be used for read-only lookup, but never establish signer authority.
  if (override && ethers.isAddress(override)) return ethers.getAddress(override);
  return configured && ethers.isAddress(configured) ? ethers.getAddress(configured) : '';
}

export function getMarshallConfigSnapshot(env: NodeJS.ProcessEnv = process.env): MarshallConfigSnapshot {
  const configured = env.VITE_MARSHALL_ADDRESS || env.MARSHALL_ADDRESS || '';
  const privateKey = env.MARSHALL_WALLET_PRIVATE_KEY || '';
  const override = getBrowserAddressOverride();
  const derivedAddress = derivePrivateKeyAddress(privateKey);
  const mismatch = Boolean(privateKey && (
    !derivedAddress ||
    (configured && !sameValidAddress(configured, derivedAddress)) ||
    (override && !sameValidAddress(override, derivedAddress))
  ));
  const address = mismatch ? '' : deriveMarshallAddress(env);
  const hasPrivateKey = Boolean(derivedAddress && !mismatch);
  const status = mismatch ? 'MISMATCH' : hasPrivateKey ? 'STABLE' : 'UNCONFIGURED';

  return {
    address,
    ledgerBalance: null,
    baseline: null,
    hasPrivateKey,
    lastUpdate: address ? new Date().toISOString() : null,
    status
  };
}
