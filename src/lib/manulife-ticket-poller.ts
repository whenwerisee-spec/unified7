/**
 * Manulife ticket status adapter.
 *
 * Local audit rows are not bank evidence. Until an authenticated Manulife
 * integration is configured, this module must never report funds as cleared
 * or send a funds-posted notification.
 */
export interface ManulifeTicketStatus {
  ticketNumber: string;
  status: 'UNVERIFIED_EXTERNAL_STATUS';
  lastPolledAt: string;
}

class ManulifeTicketPollerEngine {
  private readonly ticketNumber = '77064986';

  public getTicketStatus(): ManulifeTicketStatus {
    return {
      ticketNumber: this.ticketNumber,
      status: 'UNVERIFIED_EXTERNAL_STATUS',
      lastPolledAt: new Date().toISOString()
    };
  }

  /**
   * Retained as a compatibility method for any existing caller.
   * It intentionally performs no database write and sends no email.
   */
  public async markTicketClearedAndNotify(_clearedAmountCad?: number): Promise<boolean> {
    console.warn(
      '[MANULIFE-POLLER] Refusing local clearance: authenticated external bank confirmation is not configured.'
    );
    return false;
  }
}

export const manulifeTicketPoller = new ManulifeTicketPollerEngine();
