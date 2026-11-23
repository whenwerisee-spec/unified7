/**
 * App-Generated Monthly Account Activity Summary — Not Bank-Issued
 * Renders an official 2-page cryptographically signed PDF Bank Statement for Manulife Bank (*5740).
 */
import { jsPDF } from 'jspdf';
import crypto from 'crypto';

export interface MonthlyStatementData {
  accountHolder: string;
  email: string;
  accountNumber: string;
  transitNumber: string;
  institutionNumber: string;
  periodStart: string;
  periodEnd: string;
  openingBalanceCad: number;
  totalDepositsCad: number;
  totalWithdrawalsCad: number;
  closingBalanceCad: number;
  transactions: Array<{
    date: string;
    description: string;
    reference: string;
    amountCad: number;
    type: 'CREDIT' | 'DEBIT';
  }>;
}

export function generateMonthlyBankStatementPdf(data: MonthlyStatementData): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const margin = 15;
  let y = 15;

  // Page 1 Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 36, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(245, 158, 11); // amber-500
  doc.text('APP-GENERATED ACCOUNT ACTIVITY SUMMARY — NOT BANK-ISSUED', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`User-provided bank metadata (not independently verified) • ${data.periodStart} to ${data.periodEnd}`, margin, 22);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Account Holder: ${data.accountHolder} (${data.email}) | Account #${data.accountNumber}`, margin, 30);

  y = 44;

  const addHeader = (text: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 82, 255); // Sovereign Blue
    doc.text(text, margin, y);
    y += 4.5;
    doc.setLineWidth(0.3);
    doc.setDrawColor(0, 82, 255);
    doc.line(margin, y, 210 - margin, y);
    y += 6.5;
  };

  const addRow = (label: string, val: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label + ':', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(val, margin + 62, y);
    y += 5.2;
  };

  // Section 1: Account Summary
  addHeader('1. APP-RECORDED ACCOUNT SUMMARY — NOT A BANK STATEMENT');
  addRow('Account Owner', data.accountHolder);
  addRow('Primary Bank', 'Manulife Bank of Canada (500 King St N, Waterloo, ON N2J 4C6)');
  addRow('Branch Transit / Institution', `Transit ${data.transitNumber} | Institution #${data.institutionNumber}`);
  addRow('Manulife Account Number', data.accountNumber);
  addRow('Statement Period', `${data.periodStart} &bull; ${data.periodEnd}`);
  addRow('Opening Balance (CAD)', `$${data.openingBalanceCad.toLocaleString('en-US', { minimumFractionDigits: 2 })} CAD`);
  addRow('Total Deposits / Yield (CAD)', `+$${data.totalDepositsCad.toLocaleString('en-US', { minimumFractionDigits: 2 })} CAD`);
  addRow('Total Withdrawals / Wire (CAD)', `-$${data.totalWithdrawalsCad.toLocaleString('en-US', { minimumFractionDigits: 2 })} CAD`);
  addRow('Closing Balance (CAD)', `$${data.closingBalanceCad.toLocaleString('en-US', { minimumFractionDigits: 2 })} CAD`);
  y += 3;

  // Section 2: Itemized Transaction History Table
  addHeader('2. APP-RECORDED TRANSACTION ENTRIES — NOT BANK CONFIRMATIONS');

  // Table Headers
  doc.setFillColor(241, 245, 249); // slate-100
  doc.rect(margin, y, 180, 7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('Date', margin + 2, y + 5);
  doc.text('Description / Clearing Rail', margin + 25, y + 5);
  doc.text('Reference / Lynx PCRN', margin + 110, y + 5);
  doc.text('Amount (CAD)', margin + 152, y + 5);
  y += 9;

  data.transactions.forEach((tx) => {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(tx.date, margin + 2, y);
    doc.text(tx.description.substring(0, 42), margin + 25, y);
    doc.text(tx.reference.substring(0, 22), margin + 110, y);

    if (tx.type === 'CREDIT') {
      doc.setTextColor(16, 185, 129); // green
      doc.text(`+$${tx.amountCad.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, margin + 152, y);
    } else {
      doc.setTextColor(225, 29, 72); // red
      doc.text(`-$${tx.amountCad.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, margin + 152, y);
    }
    y += 5.5;
  });

  y += 4;

  // Section 3: HMAC Integrity Seal
  const signaturePayload = `${data.accountNumber}:${data.periodEnd}:${data.closingBalanceCad}:${data.transactions.length}`;
  const hmacSecret = String(process.env.WIRE_RECEIPT_HMAC_SECRET || '').trim();
  const hmacSeal = hmacSecret ? crypto.createHmac('sha256', hmacSecret).update(signaturePayload).digest('hex') : 'NOT GENERATED — WIRE_RECEIPT_HMAC_SECRET is not configured';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`App-document HMAC integrity (not bank-issued proof): ${hmacSeal}`, margin, y);

  return doc.output('datauristring');
}
