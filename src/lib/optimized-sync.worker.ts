/**
 * Browser worker for deterministic portfolio calculations and local caching.
 * Provider health is intentionally not synthesized here; health must come from
 * authenticated, live provider probes on the server.
 */
import { computeUnifiedPortfolioState, PortfolioState } from './portfolio-sync';

const CACHE_DB_NAME = 'core_portfolio_cache';
const STORE_NAME = 'state_history';

function saveStateToDisk(state: PortfolioState) {
  try {
    if (typeof indexedDB === 'undefined') return;
    const request = indexedDB.open(CACHE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => {
      try {
        const db = request.result;
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(state, 'latest_portfolio');
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      } catch (error) {
        console.warn('[Worker] Portfolio cache write failed:', error);
      }
    };
    request.onerror = () => console.warn('[Worker] Portfolio cache database open failed');
  } catch (error) {
    console.warn('[Worker] IndexedDB access failed:', error);
  }
}

self.onmessage = async (event: MessageEvent) => {
  const { type, rawHoldings, activeAddresses, customPrices, payloads } = event.data || {};

  if (type === 'EXECUTE_DETERMINISTIC_SYNC') {
    try {
      const state = computeUnifiedPortfolioState(rawHoldings, activeAddresses, customPrices);
      saveStateToDisk(state);
      self.postMessage({ type: 'SYNC_SUCCESS', state });
    } catch (error: any) {
      self.postMessage({ type: 'SYNC_ERROR', message: error?.message || 'Deterministic sync failed' });
    }
    return;
  }

  if (type === 'INGEST_AGGREGATED_GATEWAY_DATA') {
    self.postMessage({
      type: 'GATEWAY_PAYLOAD_READY',
      payloads,
      providerVerification: 'NOT_PERFORMED'
    });
    return;
  }

  if (type === 'AUDIT_LIVE_CONNECTIONS_HEALTH') {
    self.postMessage({
      type: 'LIVE_CONNECTIONS_HEALTH_UNAVAILABLE',
      status: 'UNKNOWN',
      rails: [],
      message: 'Browser worker does not probe payment providers. Request live health from the authenticated server-side provider monitor.',
      timestamp: new Date().toISOString()
    });
  }
};
