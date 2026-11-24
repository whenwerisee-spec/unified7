/**
 * Unified portfolio derivation.
 *
 * Provider balances are the source of quantities. Oracle prices are optional:
 * missing prices remain explicitly unvalued and are never treated as $0 value.
 * Raw token units are computed with decimal strings/BigInt, not floating point.
 */

export interface RawAssetHolding {
  amount: number | string;
  depositAddress?: string;
  contractAddress?: string;
  ticker?: string;
  name?: string;
  decimals?: number;
  network?: string;
  priceUsd?: number;
  verifiedAt?: string;
  stale?: boolean;
  pendingAmount?: string;
  source?: string;
  confirmedTxCount?: number;
  pendingTxCount?: number;
}

export interface AssetBalance {
  id: string;
  symbol: string;
  name: string;
  decimals: number;
  balanceRaw: string;
  balanceFormatted: string;
  priceUsd: number;
  fiatValue: number;
  valuationAvailable: boolean;
  dataStatus: 'LIVE' | 'STALE' | 'UNVERIFIED';
  verifiedAt?: string;
  change24h: number;
  network: string;
  depositAddress?: string;
  contractAddress?: string;
  pendingAmount?: string;
  source?: string;
  confirmedTxCount?: number;
  pendingTxCount?: number;
}

export interface PortfolioState {
  activeAddresses: {
    connectedWallet?: string | null;
    selectedVault?: string | null;
    bitcoin?: string | null;
    monitoredAddresses: string[];
  };
  balances: Record<string, AssetBalance>;
  totalNetWorthFiat: number;
  valuationComplete: boolean;
  unpricedSymbols: string[];
  lastSyncedTimestamp: number;
}

export interface OracleMeta {
  priceUsd: number;
  change24h: number;
  name: string;
  decimals: number;
  network: string;
}

export const DEFAULT_ORACLE_PRICES: Record<string, OracleMeta> = {
  BTC: { name: 'Bitcoin', priceUsd: 0, change24h: 0, decimals: 8, network: 'Bitcoin' },
  OP: { name: 'Optimism', priceUsd: 0, change24h: 0, decimals: 18, network: 'Optimism' },
  ARB: { name: 'Arbitrum', priceUsd: 0, change24h: 0, decimals: 18, network: 'Arbitrum' },
  BNB: { name: 'BNB', priceUsd: 0, change24h: 0, decimals: 18, network: 'BNB Smart Chain' },
  ETH: { name: 'Ethereum', priceUsd: 0, change24h: 0, decimals: 18, network: 'Ethereum' },
  SOL: { name: 'Solana', priceUsd: 0, change24h: 0, decimals: 9, network: 'Solana' },
  USDC: { name: 'USD Coin', priceUsd: 0, change24h: 0, decimals: 6, network: 'Ethereum / Base' },
  USDF: { name: 'Falcon USD', priceUsd: 0, change24h: 0, decimals: 18, network: 'Ethereum' },
  XAUT: { name: 'Tether Gold', priceUsd: 0, change24h: 0, decimals: 6, network: 'Ethereum' },
  LEO: { name: 'UNUS SED LEO', priceUsd: 0, change24h: 0, decimals: 18, network: 'Ethereum' },
  POL: { name: 'Polygon', priceUsd: 0, change24h: 0, decimals: 18, network: 'Polygon' },
  WISE_CAD: { name: 'Wise CAD Balance', priceUsd: 0, change24h: 0, decimals: 2, network: 'Wise Banking' },
  WISE_USD: { name: 'Wise USD Cash', priceUsd: 0, change24h: 0, decimals: 2, network: 'Wise Banking' },
  WISE_EUR: { name: 'Wise EUR Balance', priceUsd: 0, change24h: 0, decimals: 2, network: 'Wise Banking' },
  WISE_GBP: { name: 'Wise GBP Balance', priceUsd: 0, change24h: 0, decimals: 2, network: 'Wise Banking' }
};

/** Expand ordinary or scientific numeric notation into a non-exponential decimal string. */
function expandDecimal(input: string): string | null {
  const value = input.trim();
  if (!/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return null;
  if (value.startsWith('-')) return null;
  const [coefficient, exponentText] = value.toLowerCase().split('e');
  const exponent = Number(exponentText || 0);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 100) return null;
  const dot = coefficient.indexOf('.');
  const integerDigits = dot < 0 ? coefficient.length : dot;
  const digits = coefficient.replace('.', '');
  const decimalPosition = integerDigits + exponent;
  if (decimalPosition <= 0) return '0.' + '0'.repeat(-decimalPosition) + digits;
  if (decimalPosition >= digits.length) return digits + '0'.repeat(decimalPosition - digits.length);
  return digits.slice(0, decimalPosition) + '.' + digits.slice(decimalPosition);
}

function toTokenUnits(input: number | string, decimals: number): { raw: string; formatted: string; amount: number } | null {
  const source = expandDecimal(String(input));
  if (source === null) return null;
  const [wholePart, fractionPart = ''] = source.split('.');
  const whole = wholePart || '0';
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(fractionPart)) return null;
  if (fractionPart.length > decimals && /[1-9]/.test(fractionPart.slice(decimals))) return null;
  const fraction = fractionPart.slice(0, decimals).padEnd(decimals, '0');
  const raw = (BigInt(whole) * (10n ** BigInt(decimals)) + BigInt(fraction || '0')).toString();
  const displayFraction = fractionPart.slice(0, decimals).replace(/0+$/, '');
  const formatted = displayFraction ? `${whole}.${displayFraction}` : whole;
  const amount = Number(source);
  if (!Number.isFinite(amount)) return null;
  return { raw, formatted, amount };
}

export function computeUnifiedPortfolioState(
  rawHoldings: Record<string, RawAssetHolding>,
  activeAddresses: {
    connectedWallet?: string | null;
    selectedVault?: string | null;
    monitoredAddresses?: string[];
  },
  customPrices?: Record<string, number>
): PortfolioState {
  const balances: Record<string, AssetBalance> = {};
  const unpricedSymbols: string[] = [];
  let totalNetWorthFiat = 0;

  for (const [symbol, holding] of Object.entries(rawHoldings)) {
    const displaySymbol = holding?.ticker || symbol;
    const meta: OracleMeta = DEFAULT_ORACLE_PRICES[displaySymbol] || {
      name: displaySymbol,
      priceUsd: 0,
      change24h: 0,
      decimals: 18,
      network: 'EVM'
    };
    const decimals = Math.max(0, Math.min(Number.isInteger(holding?.decimals) ? Number(holding?.decimals) : meta.decimals, 36));
    const tokenUnits = toTokenUnits(holding?.amount ?? 0, decimals);
    const customPrice = customPrices?.[symbol];
    const candidatePrice = Number(customPrice) > 0 ? customPrice : (holding?.priceUsd ?? meta.priceUsd);
    const safePrice = Number.isFinite(Number(candidatePrice)) && Number(candidatePrice) > 0
      ? Number(candidatePrice)
      : 0;
    const amount = tokenUnits?.amount ?? 0;
    const valuationAvailable = tokenUnits !== null && (amount === 0 || safePrice > 0);
    const fiatValue = valuationAvailable ? amount * safePrice : 0;

    if (!valuationAvailable) unpricedSymbols.push(symbol);
    if (valuationAvailable && Number.isFinite(fiatValue)) totalNetWorthFiat += fiatValue;

    balances[symbol] = {
      id: symbol,
      symbol: displaySymbol,
      name: holding?.name || meta.name || displaySymbol,
      decimals,
      balanceRaw: tokenUnits?.raw ?? '',
      balanceFormatted: tokenUnits?.formatted ?? 'Unavailable',
      priceUsd: safePrice,
      fiatValue: Number.isFinite(fiatValue) ? fiatValue : 0,
      valuationAvailable: valuationAvailable && Number.isFinite(fiatValue),
      dataStatus: holding?.stale ? 'STALE' : holding?.verifiedAt ? 'LIVE' : 'UNVERIFIED',
      verifiedAt: holding?.verifiedAt,
      change24h: Number.isFinite(meta.change24h) ? meta.change24h : 0,
      network: holding?.network || meta.network || 'EVM',
      depositAddress: holding?.depositAddress,
      contractAddress: holding?.contractAddress,
      pendingAmount: holding?.pendingAmount,
      source: holding?.source,
      confirmedTxCount: holding?.confirmedTxCount,
      pendingTxCount: holding?.pendingTxCount
    };
  }

  return {
    activeAddresses: {
      connectedWallet: activeAddresses.connectedWallet || null,
      selectedVault: activeAddresses.selectedVault || null,
      monitoredAddresses: activeAddresses.monitoredAddresses || []
    },
    balances,
    totalNetWorthFiat,
    valuationComplete: unpricedSymbols.length === 0,
    unpricedSymbols: unpricedSymbols.sort(),
    lastSyncedTimestamp: Date.now()
  };
}
