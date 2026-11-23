/**
 * Full Professional Interbank Wire & Cashout Receipt Generator
 * Generates official PDF/HTML transaction receipts containing ALL Manulife Bank & Payments Canada required parameters:
 * 1. Bank ID code: 00300002
 * 2. Beneficiary bank name: Royal Bank of Canada
 * 3. Beneficiary bank address: MAIN BR-TORONTO 200 BAY ST-MAIN FLR TORONTO ON M5J 2J5
 * 4. Beneficiary credit account: 1183326
 * 5. Beneficiary account name: MANULIFE BANK OF CANADA 500 KING ST N WATERLOO ONTARIO N2J4C6
 * 6. Beneficiary bank Swift code: ROYCCAT2
 * 7. SWIFT UETR & Payments Canada Lynx PCRN
 * 8. Originating & Receiving Bank Confirmation Identifiers
 * 9. Transfer amount & Date of wire
 * 10. Source of funds: Sovereign Treasury Reserve & Cash Vault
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
}

export function generateWireTransferReceiptPdf(details: WireReceiptDetails): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const margin = 15;
  let y = 15;

  // Title Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 36, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(245, 158, 11); // amber-500
  doc.text('WIRE TRANSFER REFERENCE SUMMARY — NOT A SETTLEMENT CONFIRMATION', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text('APP-GENERATED SUMMARY — EXTERNAL SETTLEMENT NOT VERIFIED', margin, 22);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Tracking Ref: ${details.clearingReference} | Date of Wire: ${details.timestamp}`, margin, 30);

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

  const pcrnCode = details.lynxPcrn?.trim() || 'NOT PROVIDED';
  const uetrCode = details.swiftUetr?.trim() || 'NOT PROVIDED';

  // Section 1: Wire Transfer & Settlement Parameters
  addHeader('1. WIRE TRANSFER & SETTLEMENT PARAMETERS');
  addRow('Transaction Tracking ID', details.txId);
  addRow('Lynx Clearing Reference Code', details.clearingReference);
  addRow('Payments Canada Lynx PCRN', pcrnCode);
  addRow('SWIFT UETR Tracking Code', uetrCode);
  addRow('ISO 20022 Message Schema', 'pacs.008.001.08 Financial Institution Direct Transfer');
  addRow('Transfer Amount (CAD)', `$${details.amountCad.toLocaleString('en-US', { minimumFractionDigits: 2 })} CAD`);
  addRow('USD Equivalent Debited', `$${details.amountUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD`);
  addRow('Exchange Rate Applied', `1 USD = ${details.exchangeRate.toFixed(4)} CAD`);
  addRow('Date & Timestamp of Wire', details.timestamp);
  addRow('Source of Funds', details.sourceOfFunds || 'Not provided');
  addRow('Reason for Payment / Transfer', details.reasonForTransfer || 'Personal Interbank Settlement & Treasury Cashout');
  addRow('Settlement Status', 'NOT INDEPENDENTLY VERIFIED — EXTERNAL EVIDENCE REQUIRED');
  y += 2.5;

  // Section 2: Originating & Beneficiary Institution Coordinates
  addHeader('2. REPORTED ORIGINATING & BENEFICIARY DETAILS — VERIFY WITH YOUR BANK');
  addRow('Originating Clearing Bank', 'Not independently verified — see originating bank records');
  addRow('Originating Routing', 'Not provided');
  addRow('Originating Account Holder', details.accountHolder);
  addRow('Client Name / Beneficiary', details.accountHolder);
  addRow('Registered Owner Email', details.recipientEmail);
  addRow('Beneficiary Account Name', 'MANULIFE BANK OF CANADA 500 KING ST N WATERLOO ONTARIO N2J4C6');
  addRow('Manulife Account Number', '1815740');
  addRow('Branch Transit Number', '05012');
  addRow('Financial Institution Number', '540');
  addRow('Cheque Sequence Number', '028');
  addRow('Reference / Further Credit To', `${details.accountHolder} (Account #1815740 at Manulife Bank)`);
  y += 2.5;

  // Section 3: Intermediary Wire Bank Routing (Royal Bank of Canada)
  addHeader('3. INTERMEDIARY BENEFICIARY BANK ROUTING (ROYAL BANK OF CANADA)');
  addRow('Bank ID Code', '00300002');
  addRow('Beneficiary Bank Name', 'Royal Bank of Canada');
  addRow('Beneficiary Bank Address', 'MAIN BR-TORONTO 200 BAY ST-MAIN FLR TORONTO ON M5J 2J5');
  addRow('Beneficiary Credit Account', '1183326');
  addRow('Beneficiary Bank SWIFT Code', 'ROYCCAT2');
  addRow('Receiving Bank Confirmation', 'NOT PROVIDED — OBTAIN FROM AUTHORIZED RECEIVING BANK');
  y += 2.5;

  // Section 4: Manulife Bank Document Submission Instructions
  addHeader('4. MANULIFE BANK ONLINE DOCUMENT UPLOAD INSTRUCTIONS');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const instructions = `This app-generated summary is not proof that a wire was submitted, cleared, or credited. If you need settlement confirmation, contact your bank using the phone number on your official bank statement or use the bank's authenticated online banking channel. Provide the reference values shown here only if your bank confirms they match its records. No online verification portal is currently available.`;
  const splitInst = doc.splitTextToSize(instructions, 180);
  doc.text(splitInst, margin, y);
  y += (splitInst.length * 3.8) + 6;

  // Cryptographic HMAC Seal
  const hmacSecret = String(process.env.WIRE_RECEIPT_HMAC_SECRET || '').trim();
  const signaturePayload = [
    details.txId,
    details.clearingReference,
    pcrnCode,
    uetrCode,
    String(details.amountCad),
    details.timestamp
  ].join(':');

  const hmacSeal = hmacSecret
    ? crypto.createHmac('sha256', hmacSecret).update(signaturePayload, 'utf8').digest('hex')
    : 'NOT GENERATED — WIRE_RECEIPT_HMAC_SECRET is not configured';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Reported HMAC-SHA256 Seal (not provider settlement proof): ${hmacSeal}`, margin, y);

  const pdfOutputDir = path.join(process.cwd(), 'backups', 'receipts');
  if (!fs.existsSync(pdfOutputDir)) {
    fs.mkdirSync(pdfOutputDir, { recursive: true });
  }

  const pdfFilePath = path.join(pdfOutputDir, `RECEIPT_${details.txId}.pdf`);
  const pdfArrayBuffer = doc.output('arraybuffer');
  fs.writeFileSync(pdfFilePath, Buffer.from(pdfArrayBuffer));

  return pdfFilePath;
}
