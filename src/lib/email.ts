import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';

const smtpHost = process.env.SMTP_HOST || 'smtp.office365.com';
const smtpPort = Number(process.env.SMTP_PORT) || 587;
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASSWORD;
const smtpService = process.env.SMTP_SERVICE;
const smtpSecure = process.env.SMTP_SECURE === 'true' || smtpPort === 465;
const mailProvider = process.env.MAIL_PROVIDER?.toLowerCase();
const graphTenantId = process.env.MICROSOFT_TENANT_ID;
const graphClientId = process.env.MICROSOFT_CLIENT_ID;
const graphClientSecret = process.env.MICROSOFT_CLIENT_SECRET;
const graphMailFrom = process.env.MICROSOFT_MAIL_FROM || process.env.SMTP_FROM || smtpUser;

const transporter = nodemailer.createTransport({
  ...(smtpService ? { service: smtpService } : { host: smtpHost }),
  port: smtpPort,
  secure: smtpSecure,
  requireTLS: !smtpSecure,
  auth: smtpUser && smtpPass ? {
    user: smtpUser,
    pass: smtpPass,
  } : undefined,
  tls: {
    // Office 365 requires modern TLS and can fail auth on older protocols.
    minVersion: 'TLSv1.2',
    servername: smtpHost,
  },
});

const embeddedLogoDataUri = (() => {
  try {
    const logoPath = path.join(process.cwd(), 'public', 'assets', 'images', 'skybird-logo.png');
    const logoBuffer = fs.readFileSync(logoPath);
    return `data:image/png;base64,${logoBuffer.toString('base64')}`;
  } catch {
    return null;
  }
})();

function emailBrandMarkup() {
  if (embeddedLogoDataUri) {
    return `<img src="${embeddedLogoDataUri}" alt="Sky Bird" style="width: 180px; height: auto; display: inline-block;" />`;
  }

  return `<h1 style="color: #0F1F3D; font-size: 28px; margin: 0;">Sky<span style="color: #E8A020;">Birds</span></h1>`;
}

interface EmailOptions {
  to: string;
  cc?: string;
  subject: string;
  html: string;
  replyTo?: string;
}

function splitEmailList(value?: string) {
  return (value || '')
    .split(',')
    .map((email) => email.trim())
    .filter(Boolean);
}

function toGraphRecipients(value?: string) {
  return splitEmailList(value).map((address) => ({
    emailAddress: { address },
  }));
}

function shouldUseMicrosoftGraph() {
  if (mailProvider === 'microsoft-graph') {
    return true;
  }

  return Boolean(graphTenantId && graphClientId && graphClientSecret && graphMailFrom && !smtpPass);
}

async function getMicrosoftGraphAccessToken() {
  if (!graphTenantId || !graphClientId || !graphClientSecret) {
    throw new Error('MICROSOFT_TENANT_ID, MICROSOFT_CLIENT_ID, and MICROSOFT_CLIENT_SECRET are required for Microsoft Graph mail');
  }

  const body = new URLSearchParams({
    client_id: graphClientId,
    client_secret: graphClientSecret,
    grant_type: 'client_credentials',
    scope: 'https://graph.microsoft.com/.default',
  });

  const response = await fetch(`https://login.microsoftonline.com/${graphTenantId}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Microsoft Graph token request failed (${response.status}): ${errorText}`);
  }

  const tokenResponse = await response.json() as { access_token?: string };
  if (!tokenResponse.access_token) {
    throw new Error('Microsoft Graph token response did not include an access token');
  }

  return tokenResponse.access_token;
}

async function sendMicrosoftGraphEmail({ to, cc, subject, html, replyTo }: EmailOptions) {
  if (!graphMailFrom) {
    throw new Error('MICROSOFT_MAIL_FROM, SMTP_FROM, or SMTP_USER is required for Microsoft Graph mail');
  }

  const accessToken = await getMicrosoftGraphAccessToken();
  const message: Record<string, unknown> = {
    subject,
    body: {
      contentType: 'HTML',
      content: html,
    },
    toRecipients: toGraphRecipients(to),
  };

  const ccRecipients = toGraphRecipients(cc);
  if (ccRecipients.length > 0) {
    message.ccRecipients = ccRecipients;
  }

  const replyToRecipients = toGraphRecipients(replyTo);
  if (replyToRecipients.length > 0) {
    message.replyTo = replyToRecipients;
  }

  const response = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(graphMailFrom)}/sendMail`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      saveToSentItems: true,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Microsoft Graph sendMail failed (${response.status}): ${errorText}`);
  }
}

export async function sendEmail({ to, cc, subject, html, replyTo }: EmailOptions) {
  if (shouldUseMicrosoftGraph()) {
    return sendMicrosoftGraphEmail({ to, cc, subject, html, replyTo });
  }

  const fromEmail = process.env.SMTP_FROM || smtpUser;

  if (!fromEmail) {
    throw new Error('SMTP_FROM or SMTP_USER is required to send email');
  }

  return transporter.sendMail({
    from: `"Sky Birds" <${fromEmail}>`,
    to,
    cc,
    replyTo,
    subject,
    html,
  });
}

export function verificationEmailTemplate(name: string, verifyUrl: string) {
  return `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #FAF9F6; padding: 40px 24px;">
      <div style="text-align: center; margin-bottom: 32px;">
        ${emailBrandMarkup()}
      </div>
      <div style="background: white; border-radius: 16px; padding: 40px 32px; box-shadow: 0 4px 24px rgba(15,31,61,0.08);">
        <h2 style="color: #0F1F3D; font-size: 22px; margin: 0 0 16px;">Verify Your Email</h2>
        <p style="color: #4A5568; font-size: 15px; line-height: 1.6;">Hi ${name},</p>
        <p style="color: #4A5568; font-size: 15px; line-height: 1.6;">Welcome to Sky Birds! Please verify your email address by clicking the button below.</p>
        <div style="text-align: center; margin: 32px 0;">
          <a href="${verifyUrl}" style="background: #0F1F3D; color: white; padding: 14px 32px; border-radius: 50px; text-decoration: none; font-weight: 700; font-size: 14px; display: inline-block;">Verify Email Address</a>
        </div>
        <p style="color: #8A96A8; font-size: 13px; line-height: 1.6;">This link expires in 24 hours. If you didn't create an account, please ignore this email.</p>
      </div>
      <p style="color: #8A96A8; font-size: 12px; text-align: center; margin-top: 24px;">© 2026 Sky Birds. All rights reserved.</p>
    </div>
  `;
}

export function resetPasswordEmailTemplate(name: string, resetUrl: string) {
  return `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #FAF9F6; padding: 40px 24px;">
      <div style="text-align: center; margin-bottom: 32px;">
        ${emailBrandMarkup()}
      </div>
      <div style="background: white; border-radius: 16px; padding: 40px 32px; box-shadow: 0 4px 24px rgba(15,31,61,0.08);">
        <h2 style="color: #0F1F3D; font-size: 22px; margin: 0 0 16px;">Reset Your Password</h2>
        <p style="color: #4A5568; font-size: 15px; line-height: 1.6;">Hi ${name},</p>
        <p style="color: #4A5568; font-size: 15px; line-height: 1.6;">We received a request to reset your password. Click the button below to set a new password.</p>
        <div style="text-align: center; margin: 32px 0;">
          <a href="${resetUrl}" style="background: #E8A020; color: #0F1F3D; padding: 14px 32px; border-radius: 50px; text-decoration: none; font-weight: 700; font-size: 14px; display: inline-block;">Reset Password</a>
        </div>
        <p style="color: #8A96A8; font-size: 13px; line-height: 1.6;">This link expires in 1 hour. If you didn't request this, please ignore this email.</p>
      </div>
      <p style="color: #8A96A8; font-size: 12px; text-align: center; margin-top: 24px;">© 2026 Sky Birds. All rights reserved.</p>
    </div>
  `;
}

export function contactNotificationTemplate(data: {
  fullName: string;
  email: string;
  phone: string;
  company: string;
  destination: string;
  travelers: string;
  message: string;
}) {
  return `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #FAF9F6; padding: 40px 24px;">
      <div style="text-align: center; margin-bottom: 32px;">
        ${emailBrandMarkup()}
      </div>
      <div style="background: white; border-radius: 16px; padding: 40px 32px; box-shadow: 0 4px 24px rgba(15,31,61,0.08);">
        <h2 style="color: #0F1F3D; font-size: 22px; margin: 0 0 16px;">New Contact Form Submission</h2>
        <table style="width: 100%; border-collapse: collapse;">
          <tr><td style="padding: 8px 0; color: #8A96A8; font-size: 13px;">Name</td><td style="padding: 8px 0; color: #0F1F3D; font-size: 14px; font-weight: 600;">${data.fullName}</td></tr>
          <tr><td style="padding: 8px 0; color: #8A96A8; font-size: 13px;">Email</td><td style="padding: 8px 0; color: #0F1F3D; font-size: 14px;">${data.email}</td></tr>
          <tr><td style="padding: 8px 0; color: #8A96A8; font-size: 13px;">Phone</td><td style="padding: 8px 0; color: #0F1F3D; font-size: 14px;">${data.phone}</td></tr>
          <tr><td style="padding: 8px 0; color: #8A96A8; font-size: 13px;">Company</td><td style="padding: 8px 0; color: #0F1F3D; font-size: 14px;">${data.company}</td></tr>
          <tr><td style="padding: 8px 0; color: #8A96A8; font-size: 13px;">Destination</td><td style="padding: 8px 0; color: #0F1F3D; font-size: 14px;">${data.destination}</td></tr>
          <tr><td style="padding: 8px 0; color: #8A96A8; font-size: 13px;">Travelers</td><td style="padding: 8px 0; color: #0F1F3D; font-size: 14px;">${data.travelers}</td></tr>
        </table>
        <div style="margin-top: 16px; padding: 16px; background: #FAF9F6; border-radius: 12px;">
          <p style="color: #8A96A8; font-size: 12px; margin: 0 0 8px; text-transform: uppercase; letter-spacing: 1px;">Message</p>
          <p style="color: #0F1F3D; font-size: 14px; line-height: 1.6; margin: 0;">${data.message}</p>
        </div>
      </div>
    </div>
  `;
}

export function contactConfirmationTemplate(data: {
  fullName: string;
  email: string;
  phone?: string;
  company?: string;
  destination?: string;
  travelers?: string;
  message?: string;
}) {
  return `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #FAF9F6; padding: 40px 24px;">
      <div style="text-align: center; margin-bottom: 32px;">
        ${emailBrandMarkup()}
      </div>
      <div style="background: white; border-radius: 16px; padding: 40px 32px; box-shadow: 0 4px 24px rgba(15,31,61,0.08);">
        <h2 style="color: #0F1F3D; font-size: 22px; margin: 0 0 16px;">We've Received Your Enquiry!</h2>
        <p style="color: #4A5568; font-size: 15px; line-height: 1.6;">Hi ${data.fullName},</p>
        <p style="color: #4A5568; font-size: 15px; line-height: 1.6;">Thank you for reaching out to Sky Birds. Our corporate travel desk has received your enquiry and will get back to you within <strong>4 business hours</strong> with a customized quote.</p>
        <div style="background: #FAF9F6; border-radius: 12px; padding: 20px; margin: 20px 0;">
          <p style="color: #8A96A8; font-size: 12px; margin: 0 0 12px; text-transform: uppercase; letter-spacing: 1px;">Your Enquiry Summary</p>
          <table style="width: 100%; border-collapse: collapse;">
            ${data.company ? `<tr><td style="padding: 6px 0; color: #8A96A8; font-size: 13px; width: 40%;">Company</td><td style="padding: 6px 0; color: #0F1F3D; font-size: 14px;">${data.company}</td></tr>` : ''}
            ${data.destination ? `<tr><td style="padding: 6px 0; color: #8A96A8; font-size: 13px;">Destination</td><td style="padding: 6px 0; color: #0F1F3D; font-size: 14px;">${data.destination}</td></tr>` : ''}
            ${data.travelers ? `<tr><td style="padding: 6px 0; color: #8A96A8; font-size: 13px;">Travelers</td><td style="padding: 6px 0; color: #0F1F3D; font-size: 14px;">${data.travelers}</td></tr>` : ''}
          </table>
        </div>
        <p style="color: #8A96A8; font-size: 13px; line-height: 1.6;">If you need to reach us sooner, call us at <strong>+91 90991 99590</strong> or <strong>+91 92740 43135</strong> (Mon–Sat, 9am–7pm IST).</p>
      </div>
      <p style="color: #8A96A8; font-size: 12px; text-align: center; margin-top: 24px;">© 2026 Sky Birds. All rights reserved.</p>
    </div>
  `;
}

export function bookingConfirmationTemplate(data: {
  name: string;
  destination: string;
  travelDate: string;
  returnDate: string;
  travelers: number;
  amount: string;
  bookingId: string;
}) {
  return `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #FAF9F6; padding: 40px 24px;">
      <div style="text-align: center; margin-bottom: 32px;">
        ${emailBrandMarkup()}
      </div>
      <div style="background: white; border-radius: 16px; padding: 40px 32px; box-shadow: 0 4px 24px rgba(15,31,61,0.08);">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="width: 64px; height: 64px; background: rgba(42,127,212,0.1); border-radius: 50%; margin: 0 auto 16px; display: flex; align-items: center; justify-content: center;">
            <span style="font-size: 28px;">✈️</span>
          </div>
          <h2 style="color: #0F1F3D; font-size: 22px; margin: 0;">Booking Confirmed!</h2>
        </div>
        <p style="color: #4A5568; font-size: 15px; line-height: 1.6;">Hi ${data.name}, your booking has been confirmed.</p>
        <div style="background: #FAF9F6; border-radius: 12px; padding: 20px; margin: 20px 0;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr><td style="padding: 6px 0; color: #8A96A8; font-size: 13px;">Booking ID</td><td style="padding: 6px 0; color: #0F1F3D; font-size: 14px; font-weight: 700;">${data.bookingId}</td></tr>
            <tr><td style="padding: 6px 0; color: #8A96A8; font-size: 13px;">Destination</td><td style="padding: 6px 0; color: #0F1F3D; font-size: 14px;">${data.destination}</td></tr>
            <tr><td style="padding: 6px 0; color: #8A96A8; font-size: 13px;">Travel Date</td><td style="padding: 6px 0; color: #0F1F3D; font-size: 14px;">${data.travelDate}</td></tr>
            <tr><td style="padding: 6px 0; color: #8A96A8; font-size: 13px;">Return Date</td><td style="padding: 6px 0; color: #0F1F3D; font-size: 14px;">${data.returnDate}</td></tr>
            <tr><td style="padding: 6px 0; color: #8A96A8; font-size: 13px;">Travelers</td><td style="padding: 6px 0; color: #0F1F3D; font-size: 14px;">${data.travelers}</td></tr>
            <tr><td style="padding: 6px 0; color: #8A96A8; font-size: 13px;">Amount Paid</td><td style="padding: 6px 0; color: #2A7FD4; font-size: 16px; font-weight: 700;">${data.amount}</td></tr>
          </table>
        </div>
        <p style="color: #8A96A8; font-size: 13px; line-height: 1.6;">Our team will reach out with your detailed itinerary within 24 hours.</p>
      </div>
      <p style="color: #8A96A8; font-size: 12px; text-align: center; margin-top: 24px;">© 2026 Sky Birds. All rights reserved.</p>
    </div>
  `;
}
