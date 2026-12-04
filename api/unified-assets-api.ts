import express from 'express';
import { authenticateSession } from './auth-session.js';
import { db } from '../src/db/ledger.js';
import { buildEvmWatchTargets, buildEvmWatchTargetsFromUserWallets, mergeEvmWatchTargets, scanConfiguredEvmWatchlist } from '../src/lib/multi-chain-watch-sync.js';
import { getSortedEndpointsForChain } from '../src/lib/rpc-fallback.js';
import { buildUnifiedAssetSnapshot } from '../src/lib/unified-asset-registry.js';
import { auditBitcoinAddressUtxos, btcBalanceToSats } from '../src/lib/bitcoin-utxo-audit.js';
import { scanSolanaWallet } from '../src/lib/solana-wallet-scan.js';
import { enrichAssetPrices } from '../src/lib/unified-asset-pricing.js';
import { readEncryptedUnifiedAssetSnapshot } from '../src/lib/unified-asset-snapshot-store.js';
import { fetchWiseLiveBalances } from '../src/lib/wise-live-integration.js';

export const unifiedAssetsRouter = express.Router();
unifiedAssetsRouter.use(authenticateSession);

function requireAuthenticatedUser(req: any, res: any, next: any) {
  if (!req.user?.id) return res.status(401).json({ error: 'UNAUTHORIZED_ACCESS', message: 'Authentication required' });
  next();
}

// Register public addresses submitted by the authenticated profile. These are watch targets only,
// never proof of ownership, signing authority, or spendability.
unifiedAssetsRouter.post('/api/assets/wallet-addresses', requireAuthenticatedUser, async (req: any, res: any) => {
  try {
    const submitted = Array.isArray(req.body?.addresses) ? req.body.addresses : [];
    if (submitted.length < 1 || submitted.length > 50) {
      return res.status(400).json({ success: false, error: 'INVALID_WALLET_ADDRESS_BATCH', message: 'Submit between 1 and 50 public addresses.' });
    }
    const valid: Array<{ chain: 'ethereum' | 'bitcoin' | 'solana'; address: string }> = [];
    for (const entry of submitted) {
      const chain = String(entry?.chain || '').toLowerCase();
      const address = String(entry?.address || '').trim();
      const ok = chain === 'ethereum' ? /^0x[a-fA-F0-9]{40}$/.test(address)
        : chain === 'bitcoin' ? (/^(bc1|tb1)[ac-hj-np-z02-9]{11,71}$/i.test(address) || /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(address))
        : chain === 'solana' ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address) : false;
      if (!ok) return res.status(400).json({ success: false, error: 'INVALID_PUBLIC_WALLET_ADDRESS', message: 'One or more addresses failed network-format validation.' });
      valid.push({ chain: chain as 'ethereum' | 'bitcoin' | 'solana', address });
    }
    const inserted = db.registerWatchAddresses(String(req.user.id), valid);
    return res.status(200).json({ success: true, registered: valid.length, added: inserted, ownership: 'UNVERIFIED_PUBLIC_WATCH_ADDRESS', balancesChanged: false });
  } catch (error) {
    return res.status(503).json({ success: false, error: 'WALLET_ADDRESS_REGISTRATION_FAILED', message: 'Public watch addresses could not be saved. No balances or transactions were changed.' });
  }
});

// Dedicated read-only endpoint. It deliberately does not mount the broader custom API router.
unifiedAssetsRouter.get('/api/assets/unified', requireAuthenticatedUser, async (req: any, res: any) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    const cached = await readEncryptedUnifiedAssetSnapshot(String(req.user.id));
    if (cached) {
      return res.status(200).json({
        success: true,
        scope: 'READ_ONLY_MULTI_SOURCE_ASSET_INVENTORY',
        limitations: [
          'Cached observations are source-separated. Ownership, signing authority, and spendability are not asserted.',
          'Imported registry addresses remain unverified and are excluded from on-chain valuation.',
          'Provider-held fiat is included only when an explicit owner binding and a live provider response exist.'
        ],
        ...cached.snapshot,
        cache: { source: 'ENCRYPTED_PERSISTENT_SYNC_WORKER', ageMs: cached.ageMs, generatedAt: cached.generatedAt }
      });
    }

    const ledgerWallets = db.execute('SELECT * FROM wallets WHERE user_id = ?', [req.user.id]) as Array<Record<string, any>>;
    if (!Array.isArray(ledgerWallets)) {
      return res.status(503).json({ success: false, error: 'USER_WALLET_INVENTORY_UNAVAILABLE', message: 'Wallet records are unavailable; no inventory was asserted.' });
    }
    const userWalletTargets = buildEvmWatchTargetsFromUserWallets(ledgerWallets);
    const importedOwnerUserId = String(process.env.UNIFIED_ASSET_OWNER_USER_ID || process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
    const importedOwnerEmail = String(process.env.UNIFIED_ASSET_OWNER_EMAIL || process.env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
    const allowImportedRegistry = Boolean(
      (importedOwnerUserId && String(req.user.id) === importedOwnerUserId) ||
      (importedOwnerEmail && String(req.user.email || '').trim().toLowerCase() === importedOwnerEmail)
    );
    const evmTargets = allowImportedRegistry ? mergeEvmWatchTargets(buildEvmWatchTargets(), userWalletTargets) : userWalletTargets;
    const evmScans = await scanConfiguredEvmWatchlist(evmTargets);

    const bitcoinAudits = await Promise.all(ledgerWallets.map(async (wallet: any) => {
      const address = String(wallet.publicAddressBitcoin || wallet.public_address_bitcoin || '').trim();
      if (!address) return null;
      const expectedLedgerSats = String(wallet.assetSymbol || wallet.asset_symbol || '').toUpperCase() === 'BTC' ? btcBalanceToSats(wallet.balance) : null;
      return { walletRecordId: String(wallet.id || ''), audit: await auditBitcoinAddressUtxos({
        address, expectedLedgerSats, network: process.env.BTC_NETWORK === 'testnet' ? 'testnet' : 'mainnet'
      }) };
    }));
    const solanaScans = await Promise.all(ledgerWallets.map(async (wallet: any) => {
      const address = String(wallet.publicAddressSolana || wallet.public_address_solana || '').trim();
      if (!address) return null;
      return scanSolanaWallet({ id: String(wallet.id || ''), address }, {
        rpcUrl: process.env.SOLANA_RPC_URL || getSortedEndpointsForChain('Solana')[0],
        network: process.env.SOLANA_NETWORK === 'devnet' ? 'devnet' : 'mainnet-beta'
      });
    }));

    const ownerUserId = String(process.env.WISE_OWNER_USER_ID || process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
    const ownerEmail = String(process.env.WISE_OWNER_EMAIL || process.env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
    const isWiseOwner = Boolean((ownerUserId && String(req.user.id) === ownerUserId) ||
      (ownerEmail && String(req.user.email || '').trim().toLowerCase() === ownerEmail));
    let wiseProviderBalances: Array<{ provider: string; profileType: string; currency: string; amount: number; observedAt: string }> = [];
    if (isWiseOwner) {
      try {
        const balances = await fetchWiseLiveBalances();
        wiseProviderBalances = balances.map((balance) => ({
          provider: 'Wise', profileType: String(balance.type || 'profile'),
          currency: String(balance.currency || ''), amount: Number(balance.amount),
          providerAccountRef: String(balance.profileId || '') + ':' + String(balance.balanceId || ''),
          observedAt: new Date().toISOString()
        }));
      } catch { /* Provider balances stay absent when live verification fails. */ }
    }

    const snapshot = buildUnifiedAssetSnapshot(
      ledgerWallets, evmScans,
      bitcoinAudits.filter((item): item is NonNullable<typeof item> => item !== null),
      solanaScans.filter((item): item is NonNullable<typeof item> => item !== null),
      wiseProviderBalances
    );
    const pricing = await enrichAssetPrices(snapshot.observations);
    const onChainPriced = pricing.observations.filter((item) => item.source === 'ONCHAIN_RPC');
    const allOnChainPriced = onChainPriced.length > 0 && onChainPriced.every((item) => item.priceUsd !== null && Number.isFinite(Number(item.amount)));
    const onChainUsdTotal = allOnChainPriced ? onChainPriced.reduce((sum, item) => sum + Number(item.amount) * Number(item.priceUsd), 0) : null;

    return res.status(200).json({
      success: true,
      scope: 'READ_ONLY_MULTI_SOURCE_ASSET_INVENTORY',
      limitations: [
        'Provider-held balances require explicit owner binding and live provider responses.',
        'Imported addresses remain unverified and are excluded from on-chain valuation.',
        'Automatic ERC-20 discovery requires an Alchemy-compatible indexed RPC; otherwise configured watch contracts only.',
        'Bitcoin and Solana scans use public addresses stored on authenticated wallet records and configured networks.',
        'Prices may be partial/rate-limited; missing prices remain null.',
        'Internal ledger/provider fiat are excluded from on-chain valuation to avoid double counting.',
        'Address records are not proof of ownership, signing authority, or spendability. No transactions are executed.'
      ],
      ...snapshot,
      observations: pricing.observations,
      valuation: {
        status: onChainUsdTotal === null ? (onChainPriced.length ? 'PARTIAL' : 'UNAVAILABLE') : 'LIVE',
        currency: 'USD', total: onChainUsdTotal, scope: 'ONCHAIN_RPC_ONLY',
        pricedAssetsCount: onChainPriced.filter((item) => item.priceUsd !== null).length,
        unpricedAssetsCount: onChainPriced.filter((item) => item.priceUsd === null).length,
        excludesInternalLedger: true
      },
      pricing: { status: pricing.status, provider: pricing.provider, observedAt: pricing.observedAt }
    });
  } catch {
    return res.status(503).json({
      success: false, error: 'UNIFIED_ASSET_SNAPSHOT_FAILED',
      message: 'Read-only asset observations are unavailable. No ledger or wallet state was changed.'
    });
  }
});

export default unifiedAssetsRouter;
