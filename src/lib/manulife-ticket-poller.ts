/**
 * Manulife ticket status adapter.
 *
 * Local audit rows are not bank evidence. Until an authenticated Manulife
 * channel is configured and independently verifies a matching credit, this
 * adapter deliberately reports an unverified state and sends no clearing email.
 */

export interface ManulifeTicketStatus {
  ticketNumber: string;
  accountHolder: string;
  accountNumber: string;
  transitNumber: string;
  totalAmountCad: number;
  status: 'UNVERIFIED_LOCAL_EVENT';
  lastPolledAt: string;
}

class ManulifeTicketPollerEngine {
  private ticketNumber = '77064986';
  private accountHolder = 'MARCEL WILLIAM JOEY LAFRAMBOISE';
  private accountNumber = '1815740';

  public getTicketStatus(): ManulifeTicketStatus {
    return {
      ticketNumber: this.ticketNumber,
      accountHolder: this.accountHolder,
      accountNumber: this.accountNumber,
      transitNumber: '05012',
      totalAmountCad: 5500000.00,
      status: 'UNVERIFIED_LOCAL_EVENT',
      lastPolledAt: new Date().toISOString()
    };
  }

  /**
   * Kept as a compatibility method for existing callers. It must never
   * manufacture a cleared state or notify the owner that funds have posted.
   */
  public async markTicketClearedAndNotify(_clearedAmountCad: number = 5500000.00): Promise<boolean> {
    console.warn('[MANULIFE-POLLER] Refusing local clearing assertion: authenticated bank confirmation is unavailable.');
    return false;
  }
}

export const manulifeTicketPoller = new ManulifeTicketPollerEngine();
