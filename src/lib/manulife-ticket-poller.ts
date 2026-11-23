/**
 * Manulife ticket status adapter.
 *
 * This application does not currently have an authenticated Manulife status API
 * or verified inbound settlement webhook. Local audit rows and client-supplied
 * amounts are not bank evidence and must never be used to mark funds as cleared.
 */
export interface ManulifeTicketStatus {
  ticketNumber: string;
  status: 'UNVERIFIED';
  totalAmountCad: null;
  evidence: null;
  lastCheckedAt: string;
}

class ManulifeTicketPollerEngine {
  private readonly ticketNumber = '77064986';

  public getTicketStatus(): ManulifeTicketStatus {
    return {
      ticketNumber: this.ticketNumber,
      status: 'UNVERIFIED',
      totalAmountCad: null,
      evidence: null,
      lastCheckedAt: new Date().toISOString()
    };
  }
}

export const manulifeTicketPoller = new ManulifeTicketPollerEngine();
