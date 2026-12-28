import nodemailer from 'nodemailer';
import { ApiError } from './ApiError.js';
import {
  loginAlertEmailTemplate,
  logoutAlertEmailTemplate,
  passwordOtpEmailTemplate,
  passwordUpdatedEmailTemplate,
  supportQueryEmailTemplate,
} from './emailTemplates.js';

let cachedTransporter = null;
let testSink = null;

/**
 * Allows automated tests to intercept outgoing emails without making real SMTP connections.
 */
export function setTestMailSink(fn) {
  testSink = typeof fn === 'function' ? fn : null;
}

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;
  const smtpHost = process.env.SMTP_HOST ?? '';
  const smtpPort = Number(process.env.SMTP_PORT ?? 587);
  const smtpUser = process.env.SMTP_USER ?? '';
  const smtpPassword = process.env.SMTP_PASSWORD ?? '';
  if (!smtpHost || !smtpUser || !smtpPassword) {
    throw new ApiError(503, 'Email service is not configured on the server.');
  }
  cachedTransporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: {
      user: smtpUser,
      pass: smtpPassword,
    },
  });
  return cachedTransporter;
}

async function sendMail({ to, replyTo, subject, text, html, meta }) {
  const brand = process.env.SMTP_APP_NAME || 'Dhammawat Jewellers';

  if (testSink) {
    await testSink({ to, replyTo, subject, text, html, ...meta });
    return { accepted: [to], messageId: 'test-sink' };
  }
  if (process.env.NODE_ENV === 'test') {
    return { accepted: [], messageId: 'test-skipped' };
  }

  const transporter = getTransporter();
  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER || '';
  try {
    return await transporter.sendMail({
      from: `"${brand}" <${fromAddress}>`,
      replyTo: replyTo || fromAddress,
      to,
      subject,
      text,
      html,
    });
  } catch (err) {
    console.error('[mailer] SMTP delivery failed:', err?.message || err);
    throw err;
  }
}

export async function sendPasswordOtpEmail({ to, name, otp, expiresMinutes }) {
  const brand = process.env.SMTP_APP_NAME || 'Dhammawat Jewellers';
  const template = passwordOtpEmailTemplate({
    brand,
    name,
    email: to,
    otp,
    expiresMinutes,
  });
  return sendMail({ to, ...template, meta: { otp } });
}

export async function sendPasswordUpdatedEmail({ to, name }) {
  const brand = process.env.SMTP_APP_NAME || 'Dhammawat Jewellers';
  const template = passwordUpdatedEmailTemplate({
    brand,
    name,
    email: to,
  });
  return sendMail({ to, ...template });
}

export async function sendLoginEmail({ to, name, ip, userAgent }) {
  const brand = process.env.SMTP_APP_NAME || 'Dhammawat Jewellers';
  const template = loginAlertEmailTemplate({
    brand,
    name,
    email: to,
    ip,
    userAgent,
  });
  return sendMail({ to, ...template, meta: { type: 'login' } });
}

export async function sendLogoutEmail({ to, name, ip, userAgent }) {
  const brand = process.env.SMTP_APP_NAME || 'Dhammawat Jewellers';
  const template = logoutAlertEmailTemplate({
    brand,
    name,
    email: to,
    ip,
    userAgent,
  });
  return sendMail({ to, ...template, meta: { type: 'logout' } });
}

export async function sendSupportQueryEmail({ to, replyTo, ticket, store }) {
  const brand = store?.brandName || process.env.SMTP_APP_NAME || 'Dhammawat Jewellers';
  const template = supportQueryEmailTemplate({
    brand,
    ticket,
    store,
  });
  return sendMail({
    to,
    replyTo,
    ...template,
    meta: { type: 'support-query', ticketCode: ticket.ticketCode },
  });
}
