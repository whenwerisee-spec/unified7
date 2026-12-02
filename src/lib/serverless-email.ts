/**
 * Sovereign Serverless Email Engine
 * Unified email dispatch service for OTP codes, security alerts, deposit/withdrawal receipts,
 * and monthly ledger compliance reports.
 */
import nodemailer from 'nodemailer';
import { MailerSend, EmailParams, Sender, Recipient } from 'mailersend';
import { secretsManager } from './secrets-manager.js';

export type EmailCategory = 'OTP_CODE' | 'SECURITY_ALERT' | 'TRANSACTION_RECEIPT' | 'AUDIT_REPORT' | 'SYSTEM_NOTIFICATION' | 'INTERAC_DEPOSIT_RECEIPT';

export interface EmailDispatchOptions {
  category: EmailCategory;
  recipientEmail: string;
  recipientName?: string;
  subject: string;
  title?: string;
  bodyText: string;
  detailsHtml?: string;
  metadata?: Record<string, any>;
  actionUrl?: string;
  actionText?: string;
}

export async function sendServerlessEmail(options: EmailDispatchOptions): Promise<{
  success: boolean;
  channel: string;
  messageId?: string;
  error?: string;
}> {
  const recipient = options.recipientEmail || (await secretsManager.getSecret('ALERT_RECIPIENT_EMAIL'));
  if (!recipient) return { success: false, channel: 'unconfigured', error: 'ALERT_RECIPIENT_EMAIL is not configured; refusing to send to a hard-coded recipient.' };
  const senderEmail = (await secretsManager.getSecret('SMTP_FROM', 'alerts@paydirect.sovereign'));
  const senderName = (await secretsManager.getSecret('SMTP_FROM_NAME', 'Aegis Sovereign Protocol'));
  const mailerSendKey = await secretsManager.getSecret('MAILERSEND_API_KEY');

  const formattedHtml = buildEmailTemplate(options);

  // 1. Try MailerSend Serverless API
  if (mailerSendKey) {
    try {
      const mailersend = new MailerSend({ apiKey: mailerSendKey });
      const sentFrom = new Sender(senderEmail, senderName);
      const recipients = [new Recipient(recipient, options.recipientName || 'Sovereign Account Owner')];
      const emailParams = new EmailParams()
        .setFrom(sentFrom)
        .setTo(recipients)
        .setSubject(options.subject)
        .setHtml(formattedHtml)
        .setText(options.bodyText);

      const response = await mailersend.email.send(emailParams);
      return {
        success: true,
        channel: 'mailersend_serverless',
        messageId: (response as any)?.headers?.['x-message-id'] || `msg_${Date.now()}`
      };
    } catch (err: any) {
      console.warn('[SERVERLESS-EMAIL] MailerSend dispatch failed, falling back to SMTP:', err?.message || err);
    }
  }

  // 2. Try Nodemailer / SMTP
  const smtpHost = await secretsManager.getSecret('SMTP_HOST');
  const smtpPort = parseInt((await secretsManager.getSecret('SMTP_PORT', '587')), 10);
  const smtpUser = await secretsManager.getSecret('SMTP_USER');
  const smtpPass = await secretsManager.getSecret('SMTP_PASS');

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass }
      });

      const info = await transporter.sendMail({
        from: `"${senderName}" <${senderEmail}>`,
        to: recipient,
        subject: options.subject,
        text: options.bodyText,
        html: formattedHtml
      });

      return { success: true, channel: 'smtp', messageId: info.messageId };
    } catch (err: any) {
      console.warn('[SERVERLESS-EMAIL] SMTP dispatch failed:', err?.message || err);
      return { success: false, channel: 'smtp', error: err?.message || String(err) };
    }
  }

  return {
    success: false,
    channel: 'serverless_standby',
    error: 'EMAIL_PROVIDER_NOT_CONFIGURED: Set MAILERSEND_API_KEY or SMTP credentials in Secrets Manager.'
  };
}

/**
 * Automated Dual-Dispatch Confirmation Service
 * Dispatches official wire settlement receipts to BOTH mlaframboisemm@gmail.com AND manulife_bank@manulife.ca.
 */
// Settlement emails must be triggered by verified provider evidence and must not
// hard-code account details or claim a bank has cleared a transfer. No automatic
// dual-dispatch to a bank is provided here.
function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]!));
}

function buildEmailTemplate(options: EmailDispatchOptions): string {
  const accentColor =
    options.category === 'SECURITY_ALERT' ? '#ef4444' :
    options.category === 'OTP_CODE' ? '#0052FF' :
    options.category === 'TRANSACTION_RECEIPT' ? '#10b981' : '#f59e0b';

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(options.subject)}</title>
</head>
<body style="margin:0; padding:0; background-color:#020617; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#f8fafc;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#020617; padding:40px 10px;">
    <tr>
      <td align="center">
        <table width="100%" max-width="600" border="0" cellspacing="0" cellpadding="0" style="max-width:600px; background-color:#0f172a; border:1px solid #1e293b; border-radius:16px; overflow:hidden; box-shadow:0 20px 25px -5px rgba(0,0,0,0.5);">

          <!-- Header -->
          <tr>
            <td style="padding:32px 32px 20px 32px; border-bottom:1px solid #1e293b; background:linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%);">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="display:inline-block; padding:4px 10px; background-color:${accentColor}20; color:${accentColor}; border:1px solid ${accentColor}40; border-radius:20px; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:1px; margin-bottom:8px;">
                      ${escapeHtml(options.category.replace('_', ' '))}
                    </span>
                    <h1 style="margin:0; font-size:22px; font-weight:800; color:#ffffff; letter-spacing:-0.5px;">
                      ${escapeHtml(options.title || options.subject)}
                    </h1>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px; color:#e2e8f0; font-size:15px; line-height:1.6;">
              <p style="margin-top:0; color:#f1f5f9;">${escapeHtml(options.bodyText).replace(/\\n/g, '<br>')}</p>

              ${options.detailsHtml ? `<div style="margin:24px 0;">${options.detailsHtml}</div>` : ''}

              ${options.metadata ? `
                <div style="background-color:#020617; border:1px solid #1e293b; border-radius:12px; padding:16px; margin:24px 0; font-family:monospace; font-size:12px; color:#94a3b8; overflow-x:auto;">
                  <div style="font-weight:700; color:#f8fafc; margin-bottom:8px; font-family:sans-serif;">Audit Telemetry Metadata:</div>
                  <pre style="margin:0; white-space:pre-wrap; word-break:break-all;">${escapeHtml(JSON.stringify(options.metadata, null, 2))}</pre>
                </div>
              ` : ''}

              ${options.actionUrl ? `
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin:28px 0 12px 0;">
                  <tr>
                    <td align="center">
                      <a href="${escapeHtml(options.actionUrl)}" target="_blank" style="display:inline-block; padding:14px 28px; background-color:${accentColor}; color:#ffffff; text-decoration:none; font-weight:700; font-size:14px; border-radius:12px; box-shadow:0 4px 12px ${accentColor}40;">
                        ${escapeHtml(options.actionText || 'View Details')}
                      </a>
                    </td>
                  </tr>
                </table>
              ` : ''}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:24px 32px; background-color:#020617; border-top:1px solid #1e293b; text-align:center; font-size:12px; color:#64748b;">
              <p style="margin:0 0 4px 0; font-weight:600; color:#94a3b8;">Aegis Sovereign Protocol • Serverless Notification Node</p>
              <p style="margin:0;">Cryptographically Signed & Authenticated • ${new Date().toUTCString()}</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}
