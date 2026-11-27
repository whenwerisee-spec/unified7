import { db } from '../src/db/ledger.js';
import { buildEvmWatchTargets, buildEvmWatchTargetsFromUserWallets, mergeEvmWatchTargets, scanConfiguredEvmWatchlist } from '../src/lib/multi-chain-watch-sync.js';
import { getSortedEndpointsForChain } from '../src/lib/rpc-fallback.js';
import { buildUnifiedAssetSnapshot } from '../src/lib/unified-asset-registry.js';
import { auditBitcoinAddressUtxos, btcBalanceToSats } from '../src/lib/bitcoin-utxo-audit.js';
import { scanSolanaWallet } from '../src/lib/solana-wallet-scan.js';
import { enrichAssetPrices, fetchCommonMarketPrices } from '../src/lib/unified-asset-pricing.js';
import { readEncryptedUnifiedAssetSnapshot } from '../src/lib/unified-asset-snapshot-store.js';
import { fetchWiseLiveBalances } from '../src/lib/wise-live-integration.js';

// Shared read-only handler. The mounting server supplies its canonical session middleware.
export async function unifiedAssetsHandler(req: any, res: any) {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    const cached = await readEncryptedUnifiedAssetSnapshot(req.user.id);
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
    const ledgerWallets = db.execute(
      'SELECT * FROM wallets WHERE user_id = ?',
      [req.user.id]
    ) as Array<Record<string, unknown>>;
    const userWalletTargets = buildEvmWatchTargetsFromUserWallets(
      ledgerWallets.map((wallet: any) => ({
        id: String(wallet.id || ''),
        publicAddressEthereum: String(wallet.publicAddressEthereum || wallet.public_address_ethereum || '')
      }))
    );
    const importedOwnerUserId = String(process.env.UNIFIED_ASSET_OWNER_USER_ID || process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
    const importedOwnerEmail = String(process.env.UNIFIED_ASSET_OWNER_EMAIL || process.env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
    const allowImportedRegistry = Boolean(
      (importedOwnerUserId && String(req.user.id) === importedOwnerUserId) ||
      (importedOwnerEmail && String(req.user.email || '').trim().toLowerCase() === importedOwnerEmail)
    );
    const evmTargets = allowImportedRegistry
      ? mergeEvmWatchTargets(buildEvmWatchTargets(), userWalletTargets)
      : userWalletTargets;
    const evmScans = await scanConfiguredEvmWatchlist(evmTargets);
    const bitcoinAudits = await Promise.all(ledgerWallets.map(async (wallet: any) => {
      const address = String(wallet.publicAddressBitcoin || wallet.public_address_bitcoin || '').trim();
      if (!address) return null;
      const expectedLedgerSats = String(wallet.assetSymbol || wallet.asset_symbol || '').toUpperCase() === 'BTC' ? btcBalanceToSats(wallet.balance) : null;
      const audit = await auditBitcoinAddressUtxos({
        address,
        expectedLedgerSats,
        network: process.env.BTC_NETWORK === 'testnet' ? 'testnet' : 'mainnet'
      });
      return { walletRecordId: String(wallet.id || ''), audit };
    }));
    const solanaScans = await Promise.all(ledgerWallets.map(async (wallet: any) => {
      const address = String(wallet.publicAddressSolana || wallet.public_address_solana || '').trim();
      if (!address) return null;
      return scanSolanaWallet(
        { id: String(wallet.id || ''), address },
        { rpcUrl: process.env.SOLANA_RPC_URL || getSortedEndpointsForChain('Solana')[0], network: process.env.SOLANA_NETWORK === 'devnet' ? 'devnet' : 'mainnet-beta' }
      );
    }));
    const ownerUserId = String(process.env.WISE_OWNER_USER_ID || process.env.SOVEREIGN_OWNER_USER_ID || '').trim();
    const ownerEmail = String(process.env.WISE_OWNER_EMAIL || process.env.SOVEREIGN_OWNER_EMAIL || '').trim().toLowerCase();
    const isWiseOwner = Boolean(
      (ownerUserId && String(req.user.id) === ownerUserId) ||
      (ownerEmail && String(req.user.email || '').trim().toLowerCase() === ownerEmail)
    );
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
      } catch {
        // Do not synthesize balances if the live provider is unavailable.
      }
    }
    const snapshot = buildUnifiedAssetSnapshot(
      ledgerWallets,
      evmScans,
      bitcoinAudits.filter((item): item is NonNullable<typeof item> => item !== null),
      solanaScans.filter((item): item is NonNullable<typeof item> => item !== null),
      wiseProviderBalances
    );
    const pricing = await enrichAssetPrices(snapshot.observations);
    const onChainPriced = pricing.observations.filter((item) => item.source === 'ONCHAIN_RPC');
    const allOnChainPriced = onChainPriced.length > 0 && onChainPriced.every((item) => item.priceUsd !== null && Number.isFinite(Number(item.amount)));
    const onChainUsdTotal = allOnChainPriced
      ? onChainPriced.reduce((sum, item) => sum + Number(item.amount) * Number(item.priceUsd), 0)
      : null;
    return res.status(200).json({
      success: true,
      scope: 'READ_ONLY_MULTI_SOURCE_ASSET_INVENTORY',
      limitations: [
        'Wise balances are included only when SOVEREIGN_OWNER_USER_ID or SOVEREIGN_OWNER_EMAIL (or the Wise-specific override) explicitly binds the provider account to this user.',
        'Imported Unified6 addresses are scanned only when SOVEREIGN_OWNER_USER_ID or SOVEREIGN_OWNER_EMAIL (or the imported-asset override) binds them to this user; imported-only observations remain labelled unverified and are excluded from valuation.',
        'Automatic ERC-20 discovery requires an Alchemy-compatible indexed RPC. Without it, only server-configured EVM_WATCH_TOKENS_JSON contracts are scanned.',
        'Bitcoin observations require publicAddressBitcoin on the authenticated wallet record and use BTC_NETWORK; only confirmed UTXOs are counted.',
        'Solana observations require publicAddressSolana on the authenticated wallet record and use SOLANA_RPC_URL or the existing public RPC fallback matrix.',
        'CoinGecko pricing may be partial or rate-limited. Missing prices remain null; USD valuation covers only fully priced authenticated on-chain observations.',
        'Internal ledger and provider-held fiat balances are kept separate from on-chain valuation to prevent double-counting.',
        'The background encrypted snapshot requires SOVEREIGN_ENCRYPTION_KEY or SOVEREIGN_DB_ENCRYPTION_KEY; without it, the worker retains no plaintext cache and the API performs live reads.',
        'An address in a wallet record is not cryptographic proof of ownership or signing authority. No spendability or transaction capability is asserted.',
        'Coinbase, Stripe, Plaid, Manulife, and Payments Canada bank-rail balances are not included without verified provider adapters.'
      ],
      ...snapshot,
      observations: pricing.observations,
      valuation: {
        status: onChainUsdTotal === null ? (onChainPriced.length ? 'PARTIAL' : 'UNAVAILABLE') : 'LIVE',
        currency: 'USD', total: onChainUsdTotal,
        scope: 'ONCHAIN_RPC_ONLY', pricedAssetsCount: onChainPriced.filter((item) => item.priceUsd !== null).length,
        unpricedAssetsCount: onChainPriced.filter((item) => item.priceUsd === null).length,
        excludesInternalLedger: true
      },
      pricing: { status: pricing.status, provider: pricing.provider, observedAt: pricing.observedAt },
    });
  } catch {
    return res.status(500).json({
      success: false,
      error: 'UNIFIED_ASSET_SNAPSHOT_FAILED',
      message: 'The read-only asset snapshot could not be assembled. No ledger or wallet state was changed.'
    });
  }
}
