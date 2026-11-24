/**
 * Read-only UNIFIED7 provider asset report.
 * Requires an authenticated app session token and never reads local JSON ledger balances.
 */
const baseUrl = String(process.env.UNIFIED7_BASE_URL || '').trim().replace(/\/$/, '');
const token = String(process.env.UNIFIED7_API_TOKEN || '').trim();

if (!baseUrl || !token) {
  throw new Error('UNIFIED7_BASE_URL_AND_API_TOKEN_REQUIRED');
}

const endpoints = [
  ['EVM', '/api/sovereign/blockchain/vault-summary'],
  ['Bitcoin', '/api/sovereign/blockchain/bitcoin-summary'],
  ['Wise', '/api/wise/balances'],
  ['Coinbase', '/api/coinbase/balances']
] as const;

const results: Record<string, unknown> = {};
for (const [name, path] of endpoints) {
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(25000)
    });
    const body = await response.json().catch(() => ({}));
    results[name] = {
      httpStatus: response.status,
      success: response.ok && body?.success === true,
      source: body?.source || null,
      status: body?.status || 'UNAVAILABLE',
      fetchedAt: body?.fetchedAt || body?.verifiedAt || null,
      data: response.ok ? body : null,
      error: response.ok ? null : body?.error || body?.message || 'PROVIDER_READ_FAILED'
    };
  } catch (error) {
    results[name] = { success: false, status: 'UNAVAILABLE', error: String(error) };
  }
}

process.stdout.write(JSON.stringify({
  reportType: 'READ_ONLY_PROVIDER_SNAPSHOT',
  generatedAt: new Date().toISOString(),
  sources: results,
  note: 'This report contains provider/RPC responses only. It is not proof of legal ownership, bank settlement, or private-key control.'
}, null, 2) + '\\n');
