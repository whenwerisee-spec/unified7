/**
 * Internal wire transaction summary generator.
 *
 * This document is NOT a bank-issued receipt and does NOT prove that a wire
 * was submitted, accepted, cleared, credited, or settled. External confirmation
 * must come from the sending/receiving financial institution.
 */
import { jsPDF } from 'jspdf';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface WireReceiptDetails {
  txId: string;
  clearingReference: string;
  lynxPcrn?: string;
  swiftUetr?: string;
  amountCad: number;
  amountUsd: number;
  exchangeRate: number;
  timestamp: string;
  accountHolder: string;
  recipientEmail: string;
  sourceOfFunds?: string;
  reasonForTransfer?: string;
  originatingBankName?: string;
  originatingBankBic?: string;
  beneficiaryBankName?: string;
  beneficiaryBankAddress?: string;
  beneficiaryAccountName?: string;
  beneficiaryAccountMasked?: string;
  beneficiaryTransitNumber?: string;
  beneficiaryInstitutionNumber?: string;
  receivingBankConfirmation?: string;
}

export function generateWireTransferReceiptPdf(details: WireReceiptDetails): string {
  if (!details?.txId || !details?.clearingReference) {
    throw new Error('WIRE_SUMMARY_REQUIRES_TRANSACTION_AND_REFERENCE_IDS');
  }
  if (!Number.isFinite(details.amountCad) || details.amountCad <= 0 ||
      !Number.isFinite(details.amountUsd) || details.amountUsd <= 0 ||
      !Number.isFinite(details.exchangeRate) || details.exchangeRate <= 0) {
    throw new Error('WIRE_SUMMARY_REQUIRES_VALID_AMOUNT_AND_EXCHANGE_RATE');
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 15;
  let y = 15;
  const value = (v?: string) => (v && String(v).trim() ? String(v).trim() : 'NOT PROVIDED');

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(245, 158, 11);
  doc.text('INTERNAL WIRE TRANSACTION SUMMARY', margin, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(226, 232, 240);
  doc.text('NOT A BANK RECEIPT • NOT PROOF OF PAYMENT OR SETTLEMENT', margin, 22);
  doc.setFontSize(8);
  doc.text(`Reference: ${details.clearingReference} | Created: ${details.timestamp}`, margin, 30);
  y = 44;

  const addHeader = (heading: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(0, 82, 255);
    doc.text(heading, margin, y);
    y += 4.5;
    doc.setLineWidth(0.3);
    doc.setDrawColor(0, 82, 255);
    doc.line(margin, y, 195, y);
    y += 6.5;
  };
  const addRow = (label: string, val: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label + ':', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(val, 115);
    doc.text(wrapped, margin + 62, y);
    y += Math.max(5.2, wrapped.length * 4);
  };

  addHeader('1. INTERNAL TRANSACTION DETAILS');
  addRow('Application Transaction ID', details.txId);
  addRow('Application Reference', details.clearingReference);
  addRow('Payments Canada Lynx PCRN', value(details.lynxPcrn));
  addRow('SWIFT UETR', value(details.swiftUetr));
  addRow('Amount (CAD)', `$${details.amountCad.toLocaleString('en-CA', { minimumFractionDigits: 2 })} CAD`);
  addRow('USD Equivalent (application estimate)', `$${details.amountUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD`);
  addRow('Exchange Rate (application value)', `1 USD = ${details.exchangeRate.toFixed(4)} CAD`);
  addRow('Application Timestamp', details.timestamp);
  addRow('Source of Funds', value(details.sourceOfFunds));
  addRow('Transfer Purpose', value(details.reasonForTransfer));
  addRow('External Settlement Status', 'NOT VERIFIED — obtain confirmation directly from the financial institution');

  y += 2.5;
  addHeader('2. BANK DETAILS (ONLY IF SUPPLIED AND VERIFIED OUTSIDE THIS APP)');
  addRow('Originating Institution', value(details.originatingBankName));
  addRow('Originating BIC', value(details.originatingBankBic));
  addRow('Beneficiary Institution', value(details.beneficiaryBankName));
  addRow('Beneficiary Bank Address', value(details.beneficiaryBankAddress));
  addRow('Beneficiary Account Name', value(details.beneficiaryAccountName));
  addRow('Beneficiary Account (masked)', value(details.beneficiaryAccountMasked));
  addRow('Transit Number', value(details.beneficiaryTransitNumber));
  addRow('Institution Number', value(details.beneficiaryInstitutionNumber));
  addRow('Receiving Bank Confirmation', value(details.receivingBankConfirmation));

  y += 3;
  addHeader('3. IMPORTANT VERIFICATION NOTICE');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const notice = 'This is an application-generated internal summary only. It is not issued, endorsed, or authenticated by a bank, Payments Canada, SWIFT, or a payment provider. An application reference, PCRN/UETR text, hash, or HMAC does not by itself prove that funds were transmitted or credited. Confirm the transaction directly with the sending and receiving financial institutions using their official contact channels.';
  const noticeLines = doc.splitTextToSize(notice, 180);
  doc.text(noticeLines, margin, y);
  y += noticeLines.length * 4 + 8;

  const hmacSecret = String(process.env.WIRE_RECEIPT_HMAC_SECRET || '').trim();
  let sealLabel = 'Internal HMAC integrity seal: NOT CONFIGURED';
  if (hmacSecret) {
    const payload = [
      details.txId,
      details.clearingReference,
      value(details.lynxPcrn),
      value(details.swiftUetr),
      String(details.amountCad),
      details.timestamp
    ].join(':');
    const seal = crypto.createHmac('sha256', hmacSecret).update(payload, 'utf8').digest('hex');
    sealLabel = `Internal HMAC integrity seal (not bank confirmation): ${seal}`;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(doc.splitTextToSize(sealLabel, 180), margin, y);

  const outputDir = path.join(process.cwd(), 'backups', 'receipts');
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, `INTERNAL_SUMMARY_${details.txId}.pdf`);
  const output = doc.output('arraybuffer');
  fs.writeFileSync(outputPath, Buffer.from(output));
  return outputPath;
}
