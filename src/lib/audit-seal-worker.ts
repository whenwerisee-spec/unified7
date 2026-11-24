/**
 * Browser-side checksum utility.
 *
 * HMAC signing is deliberately disabled here: signing keys must remain on the
 * server and must never be posted to a browser worker. Use the authenticated
 * server-side audit-seal service backed by a dedicated secret-manager key.
 */
self.onmessage = async (event: MessageEvent) => {
  const { type, payload } = event.data || {};

  if (type === 'COMPUTE_HMAC_SEAL') {
    self.postMessage({
      type: 'HMAC_SEAL_ERROR',
      code: 'SERVER_SIDE_SIGNING_REQUIRED',
      message: 'HMAC signing is disabled in browser workers. Request a server-side audit seal.'
    });
    return;
  }

  if (type === 'VERIFY_ISO20022_CHECKSUM') {
    try {
      const xmlPayload = payload?.xmlPayload;
      if (typeof xmlPayload !== 'string' || !xmlPayload.length) {
        throw new Error('ISO20022_XML_PAYLOAD_REQUIRED');
      }
      const data = new TextEncoder().encode(xmlPayload);
      const hashBuffer = await self.crypto.subtle.digest('SHA-256', data);
      const checksum = Array.from(new Uint8Array(hashBuffer))
        .map(byte => byte.toString(16).padStart(2, '0')).join('');
      self.postMessage({
        type: 'CHECKSUM_SUCCESS',
        checksum,
        algorithm: 'SHA-256',
        timestamp: new Date().toISOString()
      });
    } catch (err: any) {
      self.postMessage({
        type: 'CHECKSUM_ERROR',
        message: err?.message || 'ISO 20022 checksum calculation failed'
      });
    }
  }
};
