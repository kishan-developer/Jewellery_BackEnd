function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderEmailLayout({ brand, eyebrow, heading, bodyHtml, footerNote }) {
  const safeBrand = escapeHtml(brand);
  const safeEyebrow = escapeHtml(eyebrow);
  const safeHeading = escapeHtml(heading);
  const safeFooter = escapeHtml(footerNote);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:24px 16px;background-color:#faf6ee;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2a2218;">
  <div style="max-width:520px;margin:0 auto;background-color:#ffffff;border:1px solid #ece2d0;border-radius:12px;padding:28px;">
    <p style="margin:0 0 4px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#7f5416;">${safeBrand}</p>
    <p style="margin:0 0 18px;font-size:12px;color:#786d5e;">${safeEyebrow}</p>
    <h1 style="margin:0 0 14px;font-size:20px;line-height:1.35;font-weight:700;color:#100e0b;">${safeHeading}</h1>
    ${bodyHtml}
    <hr style="border:none;border-top:1px solid #ece2d0;margin:22px 0 14px;" />
    <p style="margin:0;font-size:12px;line-height:1.5;color:#786d5e;">${safeFooter}</p>
  </div>
</body>
</html>`;
}

export function passwordOtpEmailTemplate({ brand, name, email, otp, expiresMinutes }) {
  const safeName = escapeHtml(name || 'there');
  const safeEmail = escapeHtml(email);
  const safeOtp = escapeHtml(otp);
  const minutes = Number(expiresMinutes) || 10;

  const subject = `${brand}: Your Password Reset Code`;
  const text = [
    `Hi ${name || 'there'},`,
    '',
    `We received a request to update the password for your ${brand} account (${email}).`,
    '',
    `Verification Code: ${otp}`,
    '',
    `This code expires in ${minutes} minutes and can only be used once.`,
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#2a2218;">
      Hi ${safeName},
    </p>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4a4033;">
      Enter the verification code below to confirm <strong>${safeEmail}</strong> and set a new password:
    </p>
    <div style="margin:18px 0;padding:16px;background-color:#faf6ee;border:1px solid #e2cba4;border-radius:10px;text-align:center;">
      <span style="font-family:'Courier New',Courier,monospace;font-size:28px;font-weight:700;letter-spacing:0.3em;color:#100e0b;">${safeOtp}</span>
    </div>
    <p style="margin:0;font-size:13px;line-height:1.6;color:#4a4033;">
      This code expires in <strong>${minutes} minutes</strong> and works once. Please keep it private.
    </p>
  `;

  const html = renderEmailLayout({
    brand,
    eyebrow: 'Account Verification',
    heading: 'Password Reset Verification Code',
    bodyHtml,
    footerNote: 'If you did not request a password change, you can ignore this message.',
  });

  return { subject, text, html };
}

export function passwordUpdatedEmailTemplate({ brand, name, email, updatedAt = new Date() }) {
  const safeName = escapeHtml(name || 'Valued Customer');
  const safeEmail = escapeHtml(email);
  const formattedTime = escapeHtml(
    new Date(updatedAt).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }),
  );

  const subject = `Your ${brand} password was updated`;
  const text = [
    `Hello ${name || 'there'},`,
    '',
    `Your password for ${brand} (${email}) was updated on ${formattedTime} IST.`,
    'All previous login sessions have been signed out for your protection.',
    '',
    'If you did not make this change, contact support immediately.',
  ].join('\n');

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#4a4033;">
      Hello <strong>${safeName}</strong>,
    </p>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4a4033;">
      Your password for <strong>${safeEmail}</strong> was successfully updated on <strong>${formattedTime} IST</strong>.
    </p>
    <div style="margin:16px 0;padding:14px 16px;background-color:#f4fbf6;border:1px solid #ccebd7;border-radius:10px;">
      <p style="margin:0;font-size:13px;color:#17663a;font-weight:600;">All previous sessions have been signed out automatically.</p>
    </div>
  `;

  const html = renderEmailLayout({
    brand,
    eyebrow: 'Security Confirmation',
    heading: 'Your password has been updated',
    bodyHtml,
    footerNote: 'If you did not perform this password change, please reset your password immediately or contact your administrator.',
  });

  return { subject, text, html };
}

function formatIstDateTime(date = new Date()) {
  return new Date(date).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

function formatDeviceSummary(userAgent) {
  const ua = String(userAgent ?? '').trim();
  if (!ua) return 'Web browser';
  return ua.length > 90 ? `${ua.slice(0, 87)}...` : ua;
}

export function loginAlertEmailTemplate({ brand, name, email, ip, userAgent, at = new Date() }) {
  const safeName = escapeHtml(name || 'there');
  const safeEmail = escapeHtml(email);
  const formattedTime = escapeHtml(formatIstDateTime(at));
  const device = escapeHtml(formatDeviceSummary(userAgent));
  const ipText = escapeHtml(ip || 'Unknown');

  const subject = `${brand}: New Sign-In to Your Account`;
  const text = [
    `Hi ${name || 'there'},`,
    '',
    `Your ${brand} account (${email}) just signed in.`,
    '',
    `Time: ${formatIstDateTime(at)} IST`,
    `IP Address: ${ip || 'Unknown'}`,
    `Device: ${formatDeviceSummary(userAgent)}`,
    '',
    'If this was you, no action is needed. If you did not sign in, please update your password immediately.',
  ].join('\n');

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#2a2218;">
      Hi ${safeName},
    </p>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4a4033;">
      We detected a new sign-in to your <strong>${safeEmail}</strong> account.
    </p>
    <div style="margin:16px 0;padding:14px 16px;background-color:#faf6ee;border:1px solid #ece2d0;border-radius:10px;font-size:13px;line-height:1.7;color:#2a2218;">
      <div><strong>Time:</strong> ${formattedTime} IST</div>
      <div><strong>IP Address:</strong> ${ipText}</div>
      <div><strong>Device:</strong> ${device}</div>
    </div>
    <p style="margin:0;font-size:13px;line-height:1.6;color:#4a4033;">
      If this was you, you can safely ignore this message.
    </p>
  `;

  const html = renderEmailLayout({
    brand,
    eyebrow: 'Sign-In Activity',
    heading: 'New sign-in to your account',
    bodyHtml,
    footerNote: 'If you did not recognize this sign-in, please reset your password immediately using Email OTP.',
  });

  return { subject, text, html };
}

export function logoutAlertEmailTemplate({ brand, name, email, ip, userAgent, at = new Date() }) {
  const safeName = escapeHtml(name || 'there');
  const safeEmail = escapeHtml(email);
  const formattedTime = escapeHtml(formatIstDateTime(at));
  const device = escapeHtml(formatDeviceSummary(userAgent));
  const ipText = escapeHtml(ip || 'Unknown');

  const subject = `${brand}: Signed Out of Your Account`;
  const text = [
    `Hi ${name || 'there'},`,
    '',
    `Your ${brand} account (${email}) has been signed out.`,
    '',
    `Time: ${formatIstDateTime(at)} IST`,
    `IP Address: ${ip || 'Unknown'}`,
    `Device: ${formatDeviceSummary(userAgent)}`,
    '',
    'Your session token has been revoked safely.',
  ].join('\n');

  const bodyHtml = `
    <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#2a2218;">
      Hi ${safeName},
    </p>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#4a4033;">
      You have been signed out of <strong>${safeEmail}</strong>, and your session has been closed.
    </p>
    <div style="margin:16px 0;padding:14px 16px;background-color:#faf6ee;border:1px solid #ece2d0;border-radius:10px;font-size:13px;line-height:1.7;color:#2a2218;">
      <div><strong>Time:</strong> ${formattedTime} IST</div>
      <div><strong>IP Address:</strong> ${ipText}</div>
      <div><strong>Device:</strong> ${device}</div>
    </div>
  `;

  const html = renderEmailLayout({
    brand,
    eyebrow: 'Session Ended',
    heading: 'You have signed out',
    bodyHtml,
    footerNote: 'Thank you for visiting Dhammawat Jewellers. Sign in anytime to continue.',
  });

  return { subject, text, html };
}

export function supportQueryEmailTemplate({ brand, ticket, store, at = new Date() }) {
  const safeName = escapeHtml(ticket.customerName || 'Customer');
  const safeEmail = escapeHtml(ticket.customerEmail || 'Not provided');
  const safePhone = escapeHtml(ticket.customerPhone || 'Not provided');
  const safeCategory = escapeHtml(ticket.category || 'General');
  const safeSubject = escapeHtml(ticket.subject || 'Customer Enquiry');
  const safeMessage = escapeHtml(ticket.message || 'No additional details provided.').replace(/\n/g, '<br />');
  const safeCode = escapeHtml(ticket.ticketCode || 'TKT');
  const formattedTime = escapeHtml(formatIstDateTime(at));

  const subject = `[${ticket.ticketCode}] New Customer Query: ${ticket.subject}`;
  const text = [
    `New customer enquiry submitted on ${brand}`,
    '',
    `Ticket Code: ${ticket.ticketCode}`,
    `Customer: ${ticket.customerName || 'Customer'}`,
    `Phone / WhatsApp: ${ticket.customerPhone || 'Not provided'}`,
    `Email: ${ticket.customerEmail || 'Not provided'}`,
    `Category: ${ticket.category || 'General'}`,
    `Subject: ${ticket.subject}`,
    `Submitted At: ${formatIstDateTime(at)} IST`,
    '',
    'Message:',
    ticket.message || 'No additional details provided.',
    '',
    store?.whatsapp ? `Quick WhatsApp Store Line: https://wa.me/${String(store.whatsapp).replace(/\D/g, '')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#2a2218;">
      A customer has submitted a new concierge &amp; support query on <strong>${escapeHtml(brand)}</strong>.
    </p>
    <div style="margin:14px 0;padding:14px 16px;background-color:#faf6ee;border:1px solid #ece2d0;border-radius:10px;font-size:13px;line-height:1.7;color:#2a2218;">
      <div><strong>Ticket Code:</strong> <span style="font-family:monospace;color:#7f5416;">${safeCode}</span></div>
      <div><strong>Customer Name:</strong> ${safeName}</div>
      <div><strong>Phone / WhatsApp:</strong> ${safePhone}</div>
      <div><strong>Email:</strong> ${safeEmail}</div>
      <div><strong>Category:</strong> ${safeCategory}</div>
      <div><strong>Submitted At:</strong> ${formattedTime} IST</div>
    </div>
    <p style="margin:14px 0 6px;font-size:13px;font-weight:700;color:#100e0b;">Subject: ${safeSubject}</p>
    <div style="margin:0 0 16px;padding:14px 16px;background-color:#ffffff;border:1px solid #ece2d0;border-radius:10px;font-size:13px;line-height:1.65;color:#2a2218;">
      ${safeMessage}
    </div>
  `;

  const html = renderEmailLayout({
    brand,
    eyebrow: 'Customer Concierge Alert',
    heading: `New Customer Query (${safeCode})`,
    bodyHtml,
    footerNote: 'You can review, respond, and update the status of this query inside your Admin Dashboard under Support & Complaints.',
  });

  return { subject, text, html };
}
