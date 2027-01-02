const nodemailer = require('nodemailer');
const MailComposer = require('nodemailer/lib/mail-composer');
const { google } = require('googleapis');

const getFrontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:8080').replace(/\/$/, '');

const escapeHTML = (str) => {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};
exports.escapeHTML = escapeHTML;

const safeMailUrl = (rawUrl, fallbackPath = '/dashboard') => {
  const base = getFrontendUrl();
  if (!rawUrl || typeof rawUrl !== 'string') {
    return `${base}${fallbackPath}`;
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) {
    return `${base}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Reject invalid URLs
  }
  return `${base}${fallbackPath}`;
};

const hasGmailOAuthCredentials = () =>
  Boolean(
    process.env.EMAIL_USER &&
      process.env.EMAIL_USER.trim() &&
      process.env.EMAIL_CLIENT_ID &&
      process.env.EMAIL_CLIENT_ID.trim() &&
      process.env.EMAIL_CLIENT_SECRET &&
      process.env.EMAIL_CLIENT_SECRET.trim() &&
      process.env.EMAIL_REFRESH_TOKEN &&
      process.env.EMAIL_REFRESH_TOKEN.trim()
  );

const getEmailTransportMode = () => {
  if (process.env.MOCK_EMAIL === 'true') return 'mock';
  if (hasGmailOAuthCredentials()) {
    return process.env.EMAIL_USE_GMAIL_API === 'false' ? 'gmail_oauth2' : 'gmail_api';
  }
  if (process.env.EMAIL_CLIENT_ID && process.env.EMAIL_USER) return 'gmail_oauth2';
  if (process.env.EMAIL_USER && process.env.EMAIL_PASS) return 'gmail_app_password';
  if (process.env.SMTP_HOST && process.env.SMTP_HOST.trim()) return 'smtp';
  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim()) return 'resend';
  if (process.env.EMAIL_USER) return 'gmail_unverified';
  return 'unconfigured';
};

const isEmailConfigured = () => getEmailTransportMode() !== 'unconfigured';

const getFromAddress = () => {
  if (process.env.EMAIL_FROM && process.env.EMAIL_FROM.trim()) {
    return process.env.EMAIL_FROM.trim();
  }
  const senderEmail = (process.env.SMTP_USER || process.env.EMAIL_USER || 'no-reply@studenthub.local').trim();
  return `"StudentHub" <${senderEmail}>`;
};

const getEmailStatus = () => {
  const mode = getEmailTransportMode();
  return {
    configured: isEmailConfigured(),
    transportMode: mode,
    fromDomain: getFromAddress().includes('@') ? getFromAddress().split('@')[1].replace(/[>\s]/g, '') : 'studenthub.local',
    frontendUrl: getFrontendUrl(),
  };
};

exports.getEmailTransportMode = getEmailTransportMode;
exports.isEmailConfigured = isEmailConfigured;
exports.getEmailStatus = getEmailStatus;

const createTransporter = () => {
  if (process.env.SMTP_HOST && process.env.SMTP_HOST.trim()) {
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const smtpUser = process.env.SMTP_USER || process.env.EMAIL_USER;
    const smtpPass = process.env.SMTP_PASS || process.env.EMAIL_PASS;

    return nodemailer.createTransport({
      host: process.env.SMTP_HOST.trim(),
      port,
      secure,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      ...(smtpUser && smtpPass ? { auth: { user: smtpUser, pass: smtpPass } } : {}),
    });
  }

  if (process.env.EMAIL_CLIENT_ID) {
    return nodemailer.createTransport({
      service: 'gmail',
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      auth: {
        type: 'OAuth2',
        user: process.env.EMAIL_USER,
        clientId: process.env.EMAIL_CLIENT_ID,
        clientSecret: process.env.EMAIL_CLIENT_SECRET,
        refreshToken: process.env.EMAIL_REFRESH_TOKEN,
      },
    });
  }

  return nodemailer.createTransport({
    service: 'gmail',
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: process.env.EMAIL_USER || 'mock@example.com',
      pass: process.env.EMAIL_PASS || 'mockpass',
    },
  });
};

const buildRawMimeMessage = (mailOptions) =>
  new Promise((resolve, reject) => {
    const composer = new MailComposer(mailOptions);
    composer.compile().build((err, messageBuffer) => {
      if (err) return reject(err);
      return resolve(Buffer.from(messageBuffer).toString('base64url'));
    });
  });

const sendViaGmailApi = async (mailOptions) => {
  const oauth2Client = new google.auth.OAuth2(
    process.env.EMAIL_CLIENT_ID.trim(),
    process.env.EMAIL_CLIENT_SECRET.trim()
  );
  oauth2Client.setCredentials({
    refresh_token: process.env.EMAIL_REFRESH_TOKEN.trim(),
  });
  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
  const raw = await buildRawMimeMessage(mailOptions);
  return gmail.users.messages.send(
    {
      userId: 'me',
      requestBody: { raw },
    },
    { timeout: 10000 }
  );
};

exports.sendViaGmailApi = sendViaGmailApi;

const sendEmailBase = async (to, subject, htmlContent, retries = 1, attempt = 0) => {
  if (!to || typeof to !== 'string' || !to.includes('@')) {
    return;
  }

  const safeSubject = String(subject || 'Notification from StudentHub').replace(/[\r\n]+/g, ' ').slice(0, 200);
  const plainText = htmlContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  if (process.env.MOCK_EMAIL === 'true') {
    exports.mockEmailOutbox = exports.mockEmailOutbox || [];
    exports.mockEmailOutbox.push({
      to,
      subject: safeSubject,
      htmlContent,
      textContent: plainText,
      template: 'MOCK',
      timestamp: new Date(),
    });
    console.log(`[MOCK EMAIL CAPTURED] To: ${to} | Subject: ${safeSubject}`);
    return;
  }

  if (!isEmailConfigured()) {
    const recipientDomain = to.includes('@') ? to.split('@')[1] : 'unknown';
    console.log(`[EMAIL UNCONFIGURED] Skipped dispatch to *@${recipientDomain} | Subject: ${safeSubject}`);
    return;
  }

  const mode = getEmailTransportMode();
  const fromAddress = getFromAddress();
  const domainPart = fromAddress.includes('@') ? fromAddress.split('@')[1].replace(/[>\s]/g, '') : 'studenthub.local';
  const mailOptions = {
    from: fromAddress,
    to,
    subject: safeSubject,
    html: htmlContent,
    text: plainText,
    headers: {
      'List-Unsubscribe': `<mailto:unsubscribe@${domainPart}>, <${safeMailUrl('/settings/notifications')}>`,
    },
  };

  if (mode === 'gmail_api') {
    try {
      await exports.sendViaGmailApi(mailOptions);
      return;
    } catch (apiError) {
      const status = apiError?.response?.status || apiError?.code;
      const errMsg = String(apiError?.response?.data?.error?.message || apiError?.message || '');
      const isPermanent = Number(status) === 400 || /invalid recipient|invalid_grant|bad recipient/i.test(errMsg);
      if (isPermanent) {
        console.error('Gmail API rejected email permanently:', errMsg);
        const outErr = new Error('Something went wrong sending that email — try again in a moment');
        outErr.statusCode = Number(status) || 400;
        outErr.isPermanent = true;
        throw outErr;
      }
      // If Gmail REST API has a transient or host restriction error, try Gmail OAuth2 SMTP once before retry
      if (process.env.EMAIL_DISABLE_SMTP_FALLBACK !== 'true') {
        try {
          const transporter = createTransporter();
          await transporter.sendMail(mailOptions);
          return;
        } catch (smtpFallbackErr) {
          console.warn('Gmail SMTP fallback after Gmail API error failed:', smtpFallbackErr?.message || errMsg);
        }
      }
      if (retries > 0) {
        const backoffMs = Math.min(5000, 1000 * Math.pow(2, attempt));
        await new Promise((r) => setTimeout(r, backoffMs));
        return sendEmailBase(to, safeSubject, htmlContent, retries - 1, attempt + 1);
      }
      console.error('Failed to send via Gmail API:', errMsg);
      const outErr = new Error('Something went wrong sending that email — try again in a moment');
      outErr.statusCode = Number(status) || 502;
      outErr.isPermanent = false;
      throw outErr;
    }
  }

  if (mode === 'resend') {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [to],
          subject: safeSubject,
          html: htmlContent,
          text: plainText,
        }),
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined,
      });
      if (!res.ok) {
        const bodyErr = await res.text().catch(() => '');
        const httpErr = new Error(`Resend HTTP ${res.status}: ${bodyErr.slice(0, 180)}`);
        httpErr.statusCode = res.status;
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          httpErr.isPermanent = true;
        }
        throw httpErr;
      }
      return;
    } catch (error) {
      if (!error.isPermanent && retries > 0) {
        const backoffMs = Math.min(5000, 1000 * Math.pow(2, attempt));
        await new Promise((r) => setTimeout(r, backoffMs));
        return sendEmailBase(to, safeSubject, htmlContent, retries - 1, attempt + 1);
      }
      console.error('Resend email dispatch failed:', error.message);
      const outErr = new Error('Something went wrong sending that email — try again in a moment');
      outErr.statusCode = error.statusCode || 502;
      outErr.isPermanent = Boolean(error.isPermanent);
      throw outErr;
    }
  }

  const transporter = createTransporter();

  try {
    await transporter.sendMail(mailOptions);
    return;
  } catch (error) {
    const msg = String(error?.message || '');
    const isPermanent = Boolean(error?.responseCode && error.responseCode >= 500 && error.responseCode < 600) || /invalid|rejected|bad recipient/i.test(msg);
    if (!isPermanent && retries > 0) {
      const backoffMs = Math.min(5000, 1000 * Math.pow(2, attempt));
      console.warn(`Email failed to send. Retrying in ${backoffMs}ms... (${retries} left)`);
      await new Promise((res) => setTimeout(res, backoffMs));
      return sendEmailBase(to, safeSubject, htmlContent, retries - 1, attempt + 1);
    }
    console.error('Failed to send email:', msg);
    const outErr = new Error('Something went wrong sending that email — try again in a moment');
    outErr.isPermanent = isPermanent;
    throw outErr;
  }
};

const getBaseTemplate = (headline, bodyHtml, buttonText, buttonLink, plainTextLink, extraHtml = '') => {
  const safeHeadline = escapeHTML(headline);
  const safeBtnHref = buttonLink ? safeMailUrl(buttonLink) : null;
  const safeBtnText = buttonText ? escapeHTML(buttonText) : null;
  const footerHref =
    plainTextLink && typeof plainTextLink === 'object'
      ? safeMailUrl(plainTextLink.href)
      : typeof plainTextLink === 'string'
      ? safeMailUrl(plainTextLink)
      : null;
  const footerText =
    plainTextLink && typeof plainTextLink === 'object'
      ? escapeHTML(plainTextLink.text || 'Manage preferences')
      : "That wasn't me";

  return `
<div style="background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 36px 16px; color: #0f172a;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px 32px;">
    <div style="text-align: center; margin-bottom: 24px;">
      <div style="display: inline-block; background-color: #0f172a; color: #ffffff; font-weight: 700; font-size: 16px; letter-spacing: 0.4px; padding: 8px 16px; border-radius: 10px;">
        StudentHub
      </div>
    </div>

    <h1 style="font-size: 22px; line-height: 1.3; font-weight: 700; margin: 0 0 16px; text-align: center; color: #0f172a;">${safeHeadline}</h1>

    <div style="font-size: 15px; line-height: 1.6; text-align: center; margin-bottom: 24px; color: #334155;">
      ${bodyHtml}
    </div>

    ${extraHtml || ''}

    ${
      safeBtnText && safeBtnHref
        ? `
    <div style="text-align: center; margin: 28px 0;">
      <a href="${escapeHTML(safeBtnHref)}" style="display: inline-block; background-color: #0ea5e9; color: #ffffff; padding: 12px 26px; text-decoration: none; font-weight: 600; font-size: 15px; border-radius: 10px;">
        ${safeBtnText}
      </a>
    </div>
    `
        : ''
    }

    ${
      footerHref
        ? `
    <div style="text-align: center; margin-top: 12px;">
      <a href="${escapeHTML(footerHref)}" style="font-size: 13px; color: #64748b; text-decoration: underline;">
        ${footerText}
      </a>
    </div>
    `
        : ''
    }

    <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 32px 0 18px;" />
    <p style="font-size: 12px; color: #94a3b8; text-align: center; margin: 0;">
      © ${new Date().getFullYear()} StudentHub · Built for student collaboration, learning, and career growth.
    </p>
  </div>
</div>
`;
};

const preferencesLink = () => ({ text: 'Notification Preferences', href: `${getFrontendUrl()}/settings/notifications` });

// --- Authentication & Onboarding Emails ---

exports.sendWelcomeEmail = async (email, fullName, verifyToken = null) => {
  const safeName = escapeHTML(fullName || 'Student');
  const dashUrl = `${getFrontendUrl()}/dashboard`;
  const verifyUrl = verifyToken ? `${getFrontendUrl()}/verify-email?token=${encodeURIComponent(verifyToken)}` : null;

  const highlightsHtml = `
    <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; text-align: left; margin-bottom: 12px;">
      <p style="margin: 0 0 10px; font-size: 14px; font-weight: 600; color: #0f172a;">What you can do right away on StudentHub:</p>
      <ul style="margin: 0; padding-left: 18px; font-size: 14px; line-height: 1.7; color: #334155;">
        <li><strong>Virtual Classrooms &amp; Live Study Rooms:</strong> Join free classes or start peer focus sprints with WebRTC, shared notes, and whiteboards.</li>
        <li><strong>Communities &amp; Study Groups:</strong> Connect with classmates, ask Q&amp;A questions, and organize shared resources.</li>
        <li><strong>Career &amp; Quiz Prep:</strong> Practice DSA, mock interviews, and interactive quiz sessions.</li>
      </ul>
    </div>
  `;

  const bodyHtml = verifyUrl
    ? `Welcome to StudentHub, <strong>${safeName}</strong>! Your account is ready. Please confirm your email address so classmates can collaborate with you and you receive important session reminders.`
    : `Welcome to StudentHub, <strong>${safeName}</strong>! Your account is active and ready for live classrooms, communities, and study groups.`;

  const html = getBaseTemplate(
    `Welcome to StudentHub, ${safeName}`,
    bodyHtml,
    verifyUrl ? 'Verify Email & Get Started' : 'Open Your Dashboard',
    verifyUrl || dashUrl,
    preferencesLink(),
    highlightsHtml
  );

  return sendEmailBase(email, 'Welcome to StudentHub!', html);
};

exports.sendWelcomeVerifiedEmail = async (email, fullName) => {
  const safeName = escapeHTML(fullName || 'Student');
  const html = getBaseTemplate(
    'Your email is verified',
    `Thanks for verifying your email, <strong>${safeName}</strong>. You now have full access to StudentHub Classrooms, Study Rooms, Communities, and Peer Connections.`,
    'Explore Classrooms & Communities',
    `${getFrontendUrl()}/dashboard`,
    preferencesLink()
  );
  return sendEmailBase(email, 'Email Verified — Welcome to StudentHub', html);
};

exports.sendResetPasswordEmail = async (email, resetToken) => {
  const resetLink = `${getFrontendUrl()}/reset-password?token=${encodeURIComponent(resetToken || '')}`;
  const html = getBaseTemplate(
    'Reset your password',
    'We received a request to reset your StudentHub password. This link expires in 1 hour. If you did not request this, you can safely ignore this message.',
    'Set a new password',
    resetLink
  );
  return sendEmailBase(email, 'Reset your StudentHub password', html);
};

exports.sendPasswordChangedEmail = async (email) => {
  const html = getBaseTemplate(
    'Password successfully changed',
    'Your StudentHub password has been updated. If you did not make this change, secure your account immediately.',
    'Log into your account',
    `${getFrontendUrl()}/auth`
  );
  return sendEmailBase(email, 'Your StudentHub password was changed', html);
};

exports.sendVerifyEmail = async (email, verifyToken) => {
  const verifyLink = `${getFrontendUrl()}/verify-email?token=${encodeURIComponent(verifyToken || '')}`;
  const html = getBaseTemplate(
    'Confirm your email',
    'Welcome to StudentHub. Please confirm your email address to verify your student account.',
    'Confirm email',
    verifyLink
  );
  return sendEmailBase(email, 'Confirm your StudentHub email', html);
};

exports.sendEmailChangeConfirmation = async (newEmail, oldEmail, changeToken) => {
  const confirmLink = `${getFrontendUrl()}/verify-email?token=${encodeURIComponent(changeToken || '')}&type=email-change`;
  const html = getBaseTemplate(
    'Confirm your new email',
    `You requested to update your account email from <strong>${escapeHTML(oldEmail)}</strong>. Click below to confirm this new address.`,
    'Confirm new email',
    confirmLink
  );
  return sendEmailBase(newEmail, 'Confirm your new StudentHub email', html);
};

exports.sendNewDeviceAlert = async (email, os, browser, region) => {
  const html = getBaseTemplate(
    'New sign-in to your account',
    `We noticed a new sign-in from <strong>${escapeHTML(browser || 'Browser')} on ${escapeHTML(os || 'Device')}</strong> near <strong>${escapeHTML(region || 'Unknown location')}</strong> at ${escapeHTML(new Date().toUTCString())}.`,
    'Review Account Settings',
    `${getFrontendUrl()}/settings/account`,
    preferencesLink()
  );
  return sendEmailBase(email, 'New sign-in to StudentHub', html);
};

// --- Community, Study Group & Virtual Classroom Emails ---

exports.sendInvitationEmail = async (email, { inviterName, type, targetTitle, inviteToken, note }) => {
  const safeInviter = escapeHTML(inviterName || 'A fellow student');
  const safeTarget = escapeHTML(targetTitle || '');
  const safeNote = note ? `<p style="margin-top: 12px; padding: 10px 14px; background:#f8fafc; border-left:3px solid #0ea5e9; text-align:left; font-style:italic;">"${escapeHTML(note)}"</p>` : '';

  let headline = 'You received a StudentHub invitation';
  let body = `<strong>${safeInviter}</strong> invited you to collaborate on StudentHub.`;
  let subject = `${safeInviter} invited you to StudentHub`;

  if (type === 'study_group') {
    headline = `Join ${safeTarget || 'Study Group'}`;
    body = `<strong>${safeInviter}</strong> invited you to join the <strong>${safeTarget || 'Study Group'}</strong> study group on StudentHub.`;
    subject = `Invitation to join study group: ${targetTitle || 'Study Group'}`;
  } else if (type === 'community') {
    headline = `Join ${safeTarget || 'Community'}`;
    body = `<strong>${safeInviter}</strong> invited you to join the <strong>${safeTarget || 'Student'}</strong> community and its learning spaces.`;
    subject = `Community Invitation: ${targetTitle || 'StudentHub Community'}`;
  } else if (type === 'classroom') {
    headline = safeTarget ? `Join "${safeTarget}"` : 'Session Invitation';
    body = `<strong>${safeInviter}</strong> invited you to join the live session <strong>${safeTarget || 'Virtual Classroom'}</strong>.`;
    subject = `Live Session Invite: ${targetTitle || 'StudentHub Classroom'}`;
  } else if (type === 'event') {
    headline = safeTarget ? `You're invited: ${safeTarget}` : 'Campus Event Invitation';
    body = `<strong>${safeInviter}</strong> invited you to attend <strong>${safeTarget || 'an event'}</strong> on StudentHub.`;
    subject = `Event Invitation: ${targetTitle || 'StudentHub Event'}`;
  }

  const inviteUrl = `${getFrontendUrl()}/invite/${encodeURIComponent(inviteToken || '')}`;
  const html = getBaseTemplate(headline, `${body}${safeNote}`, 'View & Accept Invitation', inviteUrl, preferencesLink());
  return sendEmailBase(email, subject, html);
};

exports.sendClassroomReminderEmail = async (email, { title, isStudyRoom, scheduledAt, classroomId }) => {
  const safeTitle = escapeHTML(title || 'Upcoming Session');
  const label = isStudyRoom ? 'Study Room' : 'Virtual Classroom';
  const whenText = scheduledAt ? escapeHTML(new Date(scheduledAt).toLocaleString()) : 'soon';
  const html = getBaseTemplate(
    `${label} Starting in 15 Minutes`,
    `Reminder: <strong>${safeTitle}</strong> is starting at <strong>${whenText}</strong>. Test your mic and camera in the Pre-Join Lobby before entering.`,
    `Open ${label}`,
    `${getFrontendUrl()}/classroom/${encodeURIComponent(String(classroomId || ''))}`,
    preferencesLink()
  );
  return sendEmailBase(email, `Starting Soon: ${title || label}`, html);
};

exports.sendClassroomAdmissionEmail = async (email, { title, admitted, classroomId }) => {
  const safeTitle = escapeHTML(title || 'Session');
  const html = getBaseTemplate(
    admitted ? 'Admitted to Live Room' : 'Session Entry Update',
    admitted
      ? `The host admitted you to <strong>${safeTitle}</strong>. You can enter the live room now.`
      : `Your request to enter <strong>${safeTitle}</strong> was declined by the host.`,
    admitted ? 'Enter Live Room' : 'Browse Open Sessions',
    admitted ? `${getFrontendUrl()}/classroom/${encodeURIComponent(String(classroomId || ''))}` : `${getFrontendUrl()}/classrooms`,
    preferencesLink()
  );
  return sendEmailBase(email, admitted ? `Admitted: ${title}` : `Admission Update: ${title}`, html);
};

exports.sendCommunityAnnouncementEmail = async (email, { communityName, communitySlug, authorName, title }) => {
  const html = getBaseTemplate(
    `Announcement in ${communityName}`,
    `<strong>${escapeHTML(authorName || 'Organizer')}</strong> posted an announcement in <strong>${escapeHTML(communityName)}</strong>: <strong>${escapeHTML(title)}</strong>.`,
    'View Announcement',
    `${getFrontendUrl()}/communities/${encodeURIComponent(String(communitySlug || ''))}`,
    preferencesLink()
  );
  return sendEmailBase(email, `[${communityName}] ${title || 'New Announcement'}`, html);
};

exports.sendGenericNotificationEmail = async (email, { title, message, actionUrl }) => {
  const safeMsg = escapeHTML(message || 'You have a new update on StudentHub.');
  const html = getBaseTemplate(
    title || 'New StudentHub Notification',
    safeMsg,
    actionUrl ? 'Open on StudentHub' : null,
    actionUrl ? safeMailUrl(actionUrl) : null,
    preferencesLink()
  );
  return sendEmailBase(email, title || 'New Notification from StudentHub', html);
};

// --- Job Board Phase 3 Emails ---

exports.sendApplicationSubmittedEmail = async (email, jobTitle, actionUrl) => {
  const safeTitle = escapeHTML(jobTitle);
  const html = getBaseTemplate(
    'Application Submitted',
    `Your application for <strong>${safeTitle}</strong> has been successfully submitted. We will notify you when the status changes.`,
    'View Application',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `Application Submitted: ${jobTitle}`, html);
};

exports.sendApplicationStatusEmail = async (email, jobTitle, newStatus, actionUrl) => {
  const safeTitle = escapeHTML(jobTitle);
  const safeStatus = escapeHTML(newStatus);
  const html = getBaseTemplate(
    'Application Status Updated',
    `The status of your application for <strong>${safeTitle}</strong> has been updated to: <strong>${safeStatus}</strong>.`,
    'View Application',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `Application Update: ${jobTitle}`, html);
};

exports.sendNewApplicantEmail = async (email, jobTitle, applicantName, actionUrl) => {
  const safeTitle = escapeHTML(jobTitle);
  const safeApplicant = escapeHTML(applicantName);
  const html = getBaseTemplate(
    'New Applicant',
    `<strong>${safeApplicant}</strong> has just applied to your job posting for <strong>${safeTitle}</strong>.`,
    'Review Application',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `New Applicant for ${jobTitle}`, html);
};

exports.sendRecruiterVerificationEmail = async (email, isApproved) => {
  const message = isApproved
    ? 'Your recruiter profile has been verified! You can now post jobs and connect with student talent.'
    : 'Your recruiter verification request was rejected. Please review your details and try again.';
  const html = getBaseTemplate(
    `Verification ${isApproved ? 'Approved' : 'Rejected'}`,
    message,
    'Go to Dashboard',
    `${getFrontendUrl()}/jobs`,
    preferencesLink()
  );
  return sendEmailBase(email, `Recruiter Verification ${isApproved ? 'Approved' : 'Rejected'}`, html);
};

exports.sendJobHiddenEmail = async (email, jobTitle) => {
  const html = getBaseTemplate(
    'Job Hidden',
    `Your job posting for <strong>${escapeHTML(jobTitle)}</strong> has received multiple reports and was automatically hidden pending review.`,
    'View Dashboard',
    `${getFrontendUrl()}/jobs`,
    preferencesLink()
  );
  return sendEmailBase(email, `Action Required: Job Hidden - ${jobTitle}`, html);
};

exports.sendJobDeletedEmail = async (email, jobTitle, adminNote) => {
  const html = getBaseTemplate(
    'Job Deleted',
    `Your job posting for <strong>${escapeHTML(jobTitle)}</strong> has been deleted by an administrator.${adminNote ? `<br/><br/>Reason: ${escapeHTML(adminNote)}` : ''}`,
    null,
    null,
    preferencesLink()
  );
  return sendEmailBase(email, `Job Deleted - ${jobTitle}`, html);
};

exports.sendRecruiterBannedEmail = async (email) => {
  const html = getBaseTemplate(
    'Account Suspended',
    'Your recruiter privileges have been suspended by an administrator due to policy violations.',
    null,
    null,
    preferencesLink()
  );
  return sendEmailBase(email, 'Important: Account Suspended', html);
};

exports.sendDeadlineApproachingEmail = async (email, jobTitle, actionUrl) => {
  const html = getBaseTemplate(
    'Application Deadline Approaching',
    `The application deadline for your job posting <strong>${escapeHTML(jobTitle)}</strong> is in less than 48 hours.`,
    'View Applicants',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `Deadline Approaching: ${jobTitle}`, html);
};

// --- Quiz & Live Session Emails ---

exports.sendLiveSessionReminderEmail = async (email, quizTitle, joinCode, actionUrl) => {
  const html = getBaseTemplate(
    'Live Session Starting Soon',
    `A live session for <strong>${escapeHTML(quizTitle)}</strong> is starting in about 10 minutes.<br/><br/>Join Code: <strong>${escapeHTML(joinCode)}</strong>`,
    'Join Session',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `Starting Soon: Live Quiz - ${quizTitle}`, html);
};

exports.sendLiveSessionInviteEmail = async (email, quizTitle, inviterName, joinCode, actionUrl) => {
  const html = getBaseTemplate(
    'You are invited to a Live Quiz',
    `<strong>${escapeHTML(inviterName)}</strong> has invited you to join a live session for <strong>${escapeHTML(quizTitle)}</strong>.<br/><br/>Join Code: <strong>${escapeHTML(joinCode)}</strong>`,
    'Join Session',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `Invite: Live Quiz - ${quizTitle}`, html);
};

exports.sendQuizReportedEmail = async (email, quizTitle) => {
  const html = getBaseTemplate(
    'Quiz Under Review',
    `Your quiz <strong>${escapeHTML(quizTitle)}</strong> has received multiple reports and has been temporarily hidden pending administrator review.`,
    'Go to Dashboard',
    `${getFrontendUrl()}/my-quizzes`,
    preferencesLink()
  );
  return sendEmailBase(email, `Notice: Quiz Under Review - ${quizTitle}`, html);
};

exports.sendQuizDeletedEmail = async (email, quizTitle, adminNote) => {
  const html = getBaseTemplate(
    'Quiz Deleted',
    `Your quiz <strong>${escapeHTML(quizTitle)}</strong> has been deleted by an administrator.${adminNote ? `<br/><br/>Reason: ${escapeHTML(adminNote)}` : ''}`,
    null,
    null,
    preferencesLink()
  );
  return sendEmailBase(email, `Quiz Deleted - ${quizTitle}`, html);
};

exports.sendLeaderboardOvertakenEmail = async (email, quizTitle, actionUrl) => {
  const html = getBaseTemplate(
    'Leaderboard Update',
    `Someone just beat your high score on <strong>${escapeHTML(quizTitle)}</strong>!`,
    'Reclaim your spot',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `You were overtaken on ${quizTitle}!`, html);
};

exports.sendLiveSessionResultsEmail = async (email, quizTitle, score, actionUrl) => {
  const html = getBaseTemplate(
    'Live Quiz Completed',
    `The live session for <strong>${escapeHTML(quizTitle)}</strong> has concluded. Your final score was <strong>${escapeHTML(score)}</strong>.`,
    'View Full Results',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `Results: Live Quiz - ${quizTitle}`, html);
};

// --- Connections Hub Emails ---

exports.sendConnectionRequestReceivedEmail = async (email, studentName, requestPurpose, requestQuestion, actionUrl) => {
  const safeName = escapeHTML(studentName);
  const safePurpose = escapeHTML(requestPurpose);
  const safeQuestion = escapeHTML(requestQuestion);
  const html = getBaseTemplate(
    'New Connection Request',
    `<strong>${safeName}</strong> wants to connect regarding <strong>${safePurpose}</strong>.<br/><br/>"${safeQuestion}"`,
    'Review Request',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `New Connection Request from ${safeName}`, html);
};

exports.sendConnectionRequestAcceptedEmail = async (email, alumniName, actionUrl) => {
  const safeName = escapeHTML(alumniName);
  const html = getBaseTemplate(
    'Connection Request Accepted',
    `Good news! <strong>${safeName}</strong> accepted your connection request.`,
    'View Conversation',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `${safeName} accepted your request`, html);
};

exports.sendConnectionRequestDeclinedEmail = async (email, alumniName, actionUrl) => {
  const safeName = escapeHTML(alumniName);
  const html = getBaseTemplate(
    'Connection Request Update',
    `<strong>${safeName}</strong> is unable to accept your connection request at this time.`,
    'View Alumni Directory',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `Update on your connection request to ${safeName}`, html);
};

exports.sendSessionBookedEmail = async (email, participantName, sessionDetails, actionUrl) => {
  const safeName = escapeHTML(participantName);
  const html = getBaseTemplate(
    'Session Confirmed',
    `A session has been booked with <strong>${safeName}</strong>.<br/><br/>Date: ${escapeHTML(sessionDetails?.date)}<br/>Time: ${escapeHTML(sessionDetails?.time)}`,
    'View Session Details',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `Session Confirmed with ${safeName}`, html);
};

exports.sendSessionReminderEmail = async (email, sessionDetails, actionUrl) => {
  const html = getBaseTemplate(
    'Upcoming Session Reminder',
    `You have a session scheduled soon.<br/><br/>Date: ${escapeHTML(sessionDetails?.date)}<br/>Time: ${escapeHTML(sessionDetails?.time)}`,
    'Go to Classroom',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, 'Reminder: Upcoming Session', html);
};

exports.sendSessionCancelledEmail = async (email, participantName, actionUrl) => {
  const safeName = escapeHTML(participantName);
  const html = getBaseTemplate(
    'Session Cancelled',
    `Your scheduled session with <strong>${safeName}</strong> has been cancelled.`,
    'View Details',
    safeMailUrl(actionUrl),
    preferencesLink()
  );
  return sendEmailBase(email, 'Session Cancelled', html);
};

exports.sendAlumniInvitation = async (email, claimUrl, collegeName, adminName) => {
  const safeCollege = escapeHTML(collegeName);
  const safeAdmin = escapeHTML(adminName);
  const html = getBaseTemplate(
    'Join Your Official Alumni Network',
    `You have been invited by <strong>${safeAdmin}</strong> to claim your official alumni profile for <strong>${safeCollege}</strong> on StudentHub.<br/><br/>Join your peers, mentor students, and stay connected with your alma mater.`,
    'Claim My Alumni Profile',
    safeMailUrl(claimUrl),
    preferencesLink()
  );
  return sendEmailBase(email, `Invitation: Join ${safeCollege} Alumni Network`, html);
};

exports.sendEmail = sendEmailBase;
