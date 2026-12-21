import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';
import {
  loginAlertEmailTemplate,
  logoutAlertEmailTemplate,
  passwordOtpEmailTemplate,
  passwordUpdatedEmailTemplate,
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
  if (!env.smtpHost || !env.smtpUser || !env.smtpPassword) {
    throw new ApiError(503, 'Email service is not configured on the server.');
  }
  cachedTransporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPassword,
    },
  });
  return cachedTransporter;
}

async function sendMail({ to, subject, text, html, meta }) {
  const brand = env.smtpAppName || 'Dhammawat Jewellers';

  if (testSink) {
    await testSink({ to, subject, text, html, ...meta });
    return { accepted: [to], messageId: 'test-sink' };
  }
  if (process.env.NODE_ENV === 'test') {
    return { accepted: [], messageId: 'test-skipped' };
  }

  const transporter = getTransporter();
  const fromAddress = env.smtpFrom || env.smtpUser;
  try {
    return await transporter.sendMail({
      from: `"${brand}" <${fromAddress}>`,
      replyTo: fromAddress,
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
  const brand = env.smtpAppName || 'Dhammawat Jewellers';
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
  const brand = env.smtpAppName || 'Dhammawat Jewellers';
  const template = passwordUpdatedEmailTemplate({
    brand,
    name,
    email: to,
  });
  return sendMail({ to, ...template });
}

export async function sendLoginEmail({ to, name, ip, userAgent }) {
  const brand = env.smtpAppName || 'Dhammawat Jewellers';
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
  const brand = env.smtpAppName || 'Dhammawat Jewellers';
  const template = logoutAlertEmailTemplate({
    brand,
    name,
    email: to,
    ip,
    userAgent,
  });
  return sendMail({ to, ...template, meta: { type: 'logout' } });
}
