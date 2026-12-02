/**
 * Local wire-request summary generator.
 * This document is not a bank receipt, payment instruction, Lynx submission,
 * SWIFT confirmation, or proof of settlement.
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
  doc.text('LOCAL WIRE REQUEST SUMMARY — NOT A BANK RECEIPT', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text('NOT SUBMITTED TO PAYMENTS CANADA LYNX — SETTLEMENT NOT VERIFIED', margin, 22);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Local Reference: ${details.clearingReference} | Request Timestamp: ${details.timestamp}`, margin, 30);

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
  addHeader('1. LOCAL REQUEST DETAILS — NOT A BANK SUBMISSION');
  addRow('Transaction Tracking ID', details.txId);
  addRow('Local Request Reference', details.clearingReference);
  addRow('User-Supplied Lynx PCRN (Unverified)', pcrnCode);
  addRow('User-Supplied SWIFT UETR (Unverified)', uetrCode);
  addRow('ISO 20022 Message Schema', 'pacs.008.001.08 Financial Institution Direct Transfer');
  addRow('Transfer Amount (CAD)', `$${details.amountCad.toLocaleString('en-US', { minimumFractionDigits: 2 })} CAD`);
  addRow('USD Equivalent Estimate (Not Debited)', `$${details.amountUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD`);
  addRow('User-Provided Exchange Rate (Unverified)', `1 USD = ${details.exchangeRate.toFixed(4)} CAD`);
  addRow('Date & Timestamp of Wire', details.timestamp);
  addRow('Source of Funds', details.sourceOfFunds || 'NOT VERIFIED');
  addRow('Reason for Payment / Transfer', details.reasonForTransfer || 'NOT PROVIDED');
  addRow('Settlement Status', 'NOT SUBMITTED — NO EXTERNAL BANK CONFIRMATION');
  y += 2.5;

  // Section 2: Originating & Beneficiary Institution Coordinates
  addHeader('2. ORIGINATING & BENEFICIARY INSTITUTION COORDINATES');
  addRow('Originating Institution', 'NOT CONFIGURED / NOT INDEPENDENTLY VERIFIED');
  addRow('Originating Routing', 'NOT PROVIDED');
  addRow('Originating Account Holder', details.accountHolder);
  addRow('Client Name / Beneficiary', details.accountHolder);
  addRow('Registered Owner Email', details.recipientEmail);
  addRow('Beneficiary Account Name', 'NOT VERIFIED — USE BANK-PROVIDED DETAILS');
  addRow('Beneficiary Account Number', 'NOT INCLUDED');
  addRow('Branch Transit Number', 'NOT INCLUDED');
  addRow('Financial Institution Number', 'NOT INCLUDED');
  addRow('Cheque Sequence Number', 'NOT INCLUDED');
  addRow('Reference / Further Credit To', 'NOT PROVIDED');
  y += 2.5;

  // Section 3: Intermediary bank details are not configured or verified
  addHeader('3. INTERMEDIARY BANK ROUTING — NOT CONFIGURED');
  addRow('Bank ID Code', 'NOT PROVIDED');
  addRow('Beneficiary Bank Name', 'NOT VERIFIED');
  addRow('Beneficiary Bank Address', 'NOT PROVIDED');
  addRow('Beneficiary Credit Account', 'NOT INCLUDED');
  addRow('Beneficiary Bank SWIFT Code', 'NOT PROVIDED');
  addRow('Receiving Bank Confirmation', 'NOT PROVIDED — OBTAIN FROM AUTHORIZED RECEIVING BANK');
  y += 2.5;

  // Section 4: Limitations
  addHeader('4. DOCUMENT LIMITATIONS');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const instructions = 'This is a locally generated request summary only. It is not an instruction accepted by a bank, not a Payments Canada Lynx or SWIFT message submission, and not evidence that funds were debited, transmitted, credited, or settled. Obtain bank-issued confirmation directly from the relevant financial institution.';
  const splitInst = doc.splitTextToSize(instructions, 180);
  doc.text(splitInst, margin, y);
  y += (splitInst.length * 3.8) + 6;

  // Optional local document-integrity checksum (not bank proof)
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
    : 'NOT CONFIGURED';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Local Document HMAC (not bank confirmation): ${hmacSeal}`, margin, y);

  const pdfOutputDir = path.join(process.cwd(), 'backups', 'receipts');
  if (!fs.existsSync(pdfOutputDir)) {
    fs.mkdirSync(pdfOutputDir, { recursive: true });
  }

  const pdfFilePath = path.join(pdfOutputDir, `LOCAL_WIRE_REQUEST_${details.txId}.pdf`);
  const pdfArrayBuffer = doc.output('arraybuffer');
  fs.writeFileSync(pdfFilePath, Buffer.from(pdfArrayBuffer));

  return pdfFilePath;
}
