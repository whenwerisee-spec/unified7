/**
 * Background Cryptographic Audit Seal & Checksum Web Worker
 * Offloads SHA-256 HMAC seal calculation and ISO 20022 XML checksum verification
 * away from the main UI rendering thread.
 */

self.onmessage = async (event: MessageEvent) => {
  const { type, payload, masterKey } = event.data;

  if (type === 'COMPUTE_HMAC_SEAL') {
    try {
      const { txId, clearingReference, lynxPcrn, swiftUetr, amountCad, timestamp } = payload;
      const hmacSecret = String(masterKey || '').trim();
      if (!hmacSecret) throw new Error('No configured audit HMAC secret was supplied; no seal was generated.');

      const signaturePayload = [
        String(txId || ''),
        String(clearingReference || ''),
        String(lynxPcrn || 'NOT PROVIDED'),
        String(swiftUetr || 'NOT PROVIDED'),
        String(amountCad || 0),
        String(timestamp || '')
      ].join(':');

      // Compute SHA-256 HMAC in worker
      const encoder = new TextEncoder();
      const keyData = encoder.encode(hmacSecret);
      const messageData = encoder.encode(signaturePayload);

      const cryptoKey = await self.crypto.subtle.importKey(
        'raw',
        keyData,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );

      const signatureBuffer = await self.crypto.subtle.sign('HMAC', cryptoKey, messageData);
      const signatureArray = Array.from(new Uint8Array(signatureBuffer));
      const computedHmac = signatureArray.map(b => b.toString(16).padStart(2, '0')).join('');

      self.postMessage({
        type: 'HMAC_SEAL_SUCCESS',
        computedHmac,
        signaturePayload,
        timestamp: new Date().toISOString()
      });
    } catch (err: any) {
      self.postMessage({
        type: 'HMAC_SEAL_ERROR',
        message: err?.message || 'HMAC seal computation failed in worker thread'
      });
    }
  } else if (type === 'VERIFY_ISO20022_CHECKSUM') {
    try {
      const { xmlPayload } = payload;
      const encoder = new TextEncoder();
      const data = encoder.encode(xmlPayload);
      const hashBuffer = await self.crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const checksum = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

      self.postMessage({
        type: 'CHECKSUM_SUCCESS',
        checksum,
        timestamp: new Date().toISOString()
      });
    } catch (err: any) {
      self.postMessage({
        type: 'HMAC_SEAL_ERROR',
        message: err?.message || 'ISO 20022 checksum verification failed'
      });
    }
  }
};
