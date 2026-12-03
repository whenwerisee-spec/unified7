import path from 'node:path';

export const AUTOSORT_CATEGORIES = [
  'Banking & Statements',
  'Wallets & Address Registry',
  'Trading & Execution Receipts',
  'Tax & Cost Basis',
  'Reconciliation & Audit Evidence',
  'Infrastructure & Configuration',
  'Backups & Snapshots',
  'General Documents'
] as const;

export type AutoSortCategory = (typeof AUTOSORT_CATEGORIES)[number];

export interface AutoSortDetection {
  category: AutoSortCategory;
  confidence: number;
  reasons: string[];
  metadata: Record<string, unknown>;
  currencies: string[];
  walletAddresses: Array<{ chain: 'ethereum' | 'bitcoin' | 'solana'; address: string }>;
  preview: string;
  previewRedacted: boolean;
}

const CURRENCIES = ['CAD', 'USD', 'EUR', 'GBP', 'CHF', 'AUD', 'JPY', 'BTC', 'ETH', 'SOL', 'USDC', 'USDT'];

function extractWalletAddresses(text: string): AutoSortDetection['walletAddresses'] {
  const found: AutoSortDetection['walletAddresses'] = [];
  const seen = new Set<string>();
  const add = (chain: 'ethereum' | 'bitcoin' | 'solana', address: string) => {
    const key = chain + ':' + address.toLowerCase();
    if (!seen.has(key) && found.length < 50) {
      seen.add(key);
      found.push({ chain, address });
    }
  };
  for (const address of text.match(/\b0x[a-fA-F0-9]{40}\b/g) || []) add('ethereum', address);
  for (const address of text.match(/\bbc1[a-zA-HJ-NP-Z0-9]{25,59}\b/g) || []) add('bitcoin', address);
  for (const address of text.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g) || []) {
    if (!/^(0x|bc1)/i.test(address)) add('solana', address);
  }
  return found;
}

function redactPreview(text: string): { preview: string; redacted: boolean } {
  let preview = text.slice(0, 1600);
  let redacted = false;
  preview = preview.replace(
    /(private[_ -]?key|secret|password|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|mnemonic|seed phrase)\s*[:=]\s*[^\r\n,;]+/gi,
    (_match, label: string) => {
      redacted = true;
      return label + ': [REDACTED]';
    }
  );
  preview = preview.replace(/\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9_-]{12,}\b/g, () => {
    redacted = true;
    return '[REDACTED_CREDENTIAL]';
  });
  preview = preview.replace(/\b0x[a-fA-F0-9]{64}\b/g, () => {
    redacted = true;
    return '[REDACTED_HEX_SECRET]';
  });
  return { preview, redacted };
}

export function detectAutoSortMetadata(input: {
  originalName: string;
  relativePath: string;
  mimeType: string;
  buffer: Buffer;
}): AutoSortDetection {
  const extension = path.extname(input.originalName).toLowerCase();
  const sourcePath = (input.relativePath + ' ' + input.originalName).toLowerCase();
  const textLike = input.mimeType.startsWith('text/') ||
    ['.csv', '.tsv', '.json', '.md', '.txt', '.log', '.xml', '.ofx', '.qfx', '.html'].includes(extension);
  const sample = input.buffer.subarray(0, 65536).toString('utf8').replace(/\0/g, '');
  const printable = sample.replace(/[^\x20-\x7E\r\n\t]/g, '').length / Math.max(1, sample.length);
  const text = textLike || printable > 0.9 ? sample : '';
  const combined = sourcePath + '\n' + text.toLowerCase();
  const scores = Object.fromEntries(AUTOSORT_CATEGORIES.map((category) => [category, 0])) as Record<AutoSortCategory, number>;
  const reasons: Partial<Record<AutoSortCategory, string[]>> = {};
  const bump = (category: AutoSortCategory, score: number, reason: string) => {
    scores[category] += score;
    (reasons[category] ||= []).push(reason);
  };

  if (/\.(ofx|qfx)$/.test(extension) || /bank|statement|interac|e-?transfer|wire|iban|transit|routing|wise|chequing|checking/.test(combined)) {
    bump('Banking & Statements', 55, 'Banking or statement indicators');
  }
  const walletAddresses = extractWalletAddresses(text);
  if (walletAddresses.length || /wallet|keystore|xpub|bip39|metamask|ledger|trezor|phantom|solana|ethereum|bitcoin|address_book/.test(combined)) {
    bump('Wallets & Address Registry', walletAddresses.length ? 75 : 45, 'Wallet or public-address indicators');
  }
  if (/trade|order|fill|swap|quote|slippage|execution|coinbase|kraken|binance|uniswap|exchange/.test(combined)) {
    bump('Trading & Execution Receipts', 55, 'Trading or execution indicators');
  }
  if (/t5008|1099|schedule\s*3|capital\s*gain|cost\s*basis|tax|cra|irs|w-?8ben|w-?9|acb/.test(combined)) {
    bump('Tax & Cost Basis', 65, 'Tax or cost-basis indicators');
  }
  if (/audit|reconcil|evidence|ledger|posting|webhook|hmac|settlement_proof|compliance|journal/.test(combined)) {
    bump('Reconciliation & Audit Evidence', 55, 'Audit or reconciliation indicators');
  }
  if (/\.env|\.ya?ml$|\.toml$|\.ini$|config|docker|nginx|deploy|runbook|gateway|endpoint/.test(combined)) {
    bump('Infrastructure & Configuration', 55, 'Infrastructure or configuration indicators');
  }
  if (/\.(db|sqlite3?|bak|dump|tar|zip|gz)$/.test(extension) || /backup|snapshot|restore|recovery_manifest/.test(combined)) {
    bump('Backups & Snapshots', 70, 'Backup or archive indicators');
  }
  if (/readme|info|notes|blueprint|spec|manual|summary/.test(combined)) {
    bump('General Documents', 30, 'Documentation indicators');
  }

  let category: AutoSortCategory = 'General Documents';
  for (const candidate of AUTOSORT_CATEGORIES) if (scores[candidate] > scores[category]) category = candidate;
  const confidence = Math.min(99, Math.max(40, scores[category] || 40));
  const currencies = CURRENCIES.filter((currency) => new RegExp('\\b' + currency + '\\b', 'i').test(input.relativePath + ' ' + text));
  const csvLines = extension === '.csv' || extension === '.tsv' ? text.split(/\r?\n/).filter(Boolean) : [];
  const headers = csvLines.length > 1 ? csvLines[0].split(/[;,\t]/).slice(0, 20).map((v) => v.replace(/^["']|["']$/g, '').trim()) : [];
  const jsonKeys: string[] = [];
  if (extension === '.json' && input.buffer.length <= 1024 * 1024) {
    try {
      const parsed = JSON.parse(input.buffer.toString('utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) jsonKeys.push(...Object.keys(parsed).slice(0, 30));
    } catch { /* metadata extraction is best-effort */ }
  }
  const secretLike = /\.(env|pem|key|p12|pfx|keystore)$/i.test(extension) ||
    /(private[_ -]?key|mnemonic|seed phrase|password|api[_ -]?key|secret|access[_ -]?token)/i.test(text) ||
    /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9_-]{12,}\b/.test(text) ||
    /\b0x[a-fA-F0-9]{64}\b/.test(text);
  const safePreview = secretLike ? { preview: '[Preview withheld: potentially sensitive configuration or credential content]', redacted: true } : redactPreview(text);
  return {
    category,
    confidence,
    reasons: reasons[category] || ['General document classification'],
    currencies,
    walletAddresses,
    preview: text ? safePreview.preview : '[Binary file; content preview unavailable]',
    previewRedacted: safePreview.redacted,
    metadata: {
      extension: extension || '(none)',
      mimeType: input.mimeType || 'application/octet-stream',
      relativeFolderDepth: input.relativePath.split('/').filter(Boolean).length - 1,
      csvHeaders: headers,
      csvRows: csvLines.length > 1 ? csvLines.length - 1 : null,
      jsonKeys: jsonKeys.length ? jsonKeys : null,
      detectedCurrencies: currencies,
      detectedWalletAddressCount: walletAddresses.length,
      textLines: text ? text.split(/\r?\n/).length : null,
      previewRedacted: safePreview.redacted
    }
  };
}
