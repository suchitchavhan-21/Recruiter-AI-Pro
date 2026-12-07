import crypto from "crypto";
import nodemailer, { type Transporter } from "nodemailer";
import { ENV } from "../config/env";

export interface EmailMessagePayload {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailProviderResult {
  provider: string;
  messageId: string;
}

export interface EmailProviderAdapter {
  name: string;
  send(message: EmailMessagePayload): Promise<EmailProviderResult>;
}

let smtpTransporter: Transporter | null = null;
let smtpTransportSignature = "";
let providerOverride: EmailProviderAdapter | null = null;
let gmailCachedAccessToken: { token: string; expiresAtMs: number; refreshTokenHash: string } | null = null;
const testCapturedOutbox: Array<EmailMessagePayload & { timestamp: string }> = [];

function getGmailSmtpUser(): string {
  const user = (ENV.SMTP_USER || "").trim();
  if (user) return user;
  const from = (ENV.EMAIL_FROM || "").trim();
  if (from && !from.endsWith(".local")) return from;
  return "";
}

export function isGmailHttpConfigured(): boolean {
  const provider = (ENV.EMAIL_PROVIDER || "").toLowerCase();
  if (provider !== "gmail_api" && provider !== "gmail") return false;
  return Boolean(ENV.GMAIL_CLIENT_ID && ENV.GMAIL_CLIENT_SECRET && ENV.GMAIL_REFRESH_TOKEN);
}

export function isGmailSmtpConfigured(): boolean {
  const provider = (ENV.EMAIL_PROVIDER || "").toLowerCase();
  if (provider !== "gmail_smtp" && provider !== "gmail") return false;
  const pass = (ENV.GMAIL_APP_PASSWORD || ENV.SMTP_PASS || "").trim();
  return Boolean(pass && getGmailSmtpUser());
}

export function isResendConfigured(): boolean {
  return Boolean(
    ENV.EMAIL_PROVIDER === "resend" &&
      ENV.EMAIL_API_KEY &&
      ENV.EMAIL_API_KEY.length >= 8 &&
      ENV.EMAIL_FROM
  );
}

export function isSmtpConfigured(): boolean {
  return isGmailSmtpConfigured() || Boolean(ENV.SMTP_HOST && ENV.SMTP_USER && ENV.SMTP_PASS);
}

export function isHttpEmailConfigured(): boolean {
  return isGmailHttpConfigured() || isResendConfigured();
}

export function isEmailDeliveryConfigured(): boolean {
  if (providerOverride) return true;
  if (ENV.EMAIL_PROVIDER === "gmail_api") {
    return isGmailHttpConfigured();
  }
  if (ENV.EMAIL_PROVIDER === "gmail_smtp") {
    return isGmailSmtpConfigured();
  }
  if (ENV.EMAIL_PROVIDER === "gmail") {
    return isGmailHttpConfigured() || isGmailSmtpConfigured();
  }
  if (ENV.EMAIL_PROVIDER === "resend") {
    return isResendConfigured();
  }
  if (ENV.EMAIL_PROVIDER === "smtp") {
    return Boolean(ENV.SMTP_HOST && ENV.SMTP_USER && ENV.SMTP_PASS);
  }
  return isHttpEmailConfigured() || isSmtpConfigured();
}

export function getEmailProviderStatus(): {
  provider: string;
  configured: boolean;
  mode: "http_api" | "smtp" | "console_dev" | "custom_test";
} {
  if (providerOverride) {
    return { provider: providerOverride.name, configured: true, mode: "custom_test" };
  }
  if (isGmailHttpConfigured()) {
    return { provider: "gmail_api", configured: true, mode: "http_api" };
  }
  if (isResendConfigured()) {
    return { provider: "resend", configured: true, mode: "http_api" };
  }
  if (isGmailSmtpConfigured()) {
    return { provider: "gmail_smtp", configured: true, mode: "smtp" };
  }
  if (Boolean(ENV.SMTP_HOST && ENV.SMTP_USER && ENV.SMTP_PASS)) {
    return { provider: "smtp", configured: true, mode: "smtp" };
  }
  return {
    provider: ENV.EMAIL_PROVIDER || "console",
    configured: false,
    mode: "console_dev"
  };
}

export function setEmailProviderForTesting(adapter: EmailProviderAdapter | null): void {
  providerOverride = adapter;
}

export function getCapturedTestEmails(): Array<EmailMessagePayload & { timestamp: string }> {
  return [...testCapturedOutbox];
}

export function clearCapturedTestEmails(): void {
  testCapturedOutbox.length = 0;
}

function formatFromHeader(): string {
  const safeName = (ENV.EMAIL_FROM_NAME || "Recruiter AI Pro").replace(/[\r\n"]/g, "").trim();
  const safeAddr = (ENV.EMAIL_FROM || "noreply@recruiter-ai-pro.local").replace(/[\r\n<>]/g, "").trim();
  return `${safeName} <${safeAddr}>`;
}

async function sendViaResendHttpApi(message: EmailMessagePayload): Promise<EmailProviderResult> {
  if (!ENV.EMAIL_API_KEY || !ENV.EMAIL_FROM) {
    throw new Error("Resend HTTP email provider is missing EMAIL_API_KEY or EMAIL_FROM.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ENV.EMAIL_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: formatFromHeader(),
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text
      }),
      signal: controller.signal
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      throw new Error(data?.message || `Email provider API returned HTTP ${res.status}.`);
    }

    return {
      provider: "resend",
      messageId: data?.id || `resend-${Date.now()}`
    };
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeHeaderValue(value: string): string {
  return String(value || "").replace(/[\r\n]+/g, " ").trim();
}

function encodeMimeSubject(subject: string): string {
  const safe = sanitizeHeaderValue(subject);
  if (/^[\x20-\x7e]*$/.test(safe)) return safe;
  return `=?UTF-8?B?${Buffer.from(safe, "utf8").toString("base64")}?=`;
}

function buildRawMimeMessage(message: EmailMessagePayload): string {
  const boundary = `=_NeuralMime_${crypto.randomBytes(12).toString("hex")}`;
  const fromHeader = formatFromHeader();
  const toHeader = sanitizeHeaderValue(message.to).replace(/[<>]/g, "");
  const subjectHeader = encodeMimeSubject(message.subject);

  return [
    `From: ${fromHeader}`,
    `To: ${toHeader}`,
    `Subject: ${subjectHeader}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(message.text || "", "utf8").toString("base64"),
    "",
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(message.html || "", "utf8").toString("base64"),
    "",
    `--${boundary}--`
  ].join("\r\n");
}

async function getGmailOAuthAccessToken(): Promise<string> {
  if (!ENV.GMAIL_CLIENT_ID || !ENV.GMAIL_CLIENT_SECRET || !ENV.GMAIL_REFRESH_TOKEN) {
    throw new Error("Gmail HTTP API is missing GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, or GMAIL_REFRESH_TOKEN.");
  }

  const refreshHash = crypto.createHash("sha256").update(ENV.GMAIL_REFRESH_TOKEN).digest("hex");
  if (
    gmailCachedAccessToken &&
    gmailCachedAccessToken.refreshTokenHash === refreshHash &&
    gmailCachedAccessToken.expiresAtMs - 60_000 > Date.now()
  ) {
    return gmailCachedAccessToken.token;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const body = new URLSearchParams({
      client_id: ENV.GMAIL_CLIENT_ID,
      client_secret: ENV.GMAIL_CLIENT_SECRET,
      refresh_token: ENV.GMAIL_REFRESH_TOKEN,
      grant_type: "refresh_token"
    });
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: controller.signal
    });
    const tokenData = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error_description?: string;
      error?: string;
    };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || `Gmail OAuth failed (${tokenRes.status}).`);
    }

    const expiresInSec = Number(tokenData.expires_in) > 0 ? Number(tokenData.expires_in) : 3600;
    gmailCachedAccessToken = {
      token: tokenData.access_token,
      expiresAtMs: Date.now() + expiresInSec * 1000,
      refreshTokenHash: refreshHash
    };
    return tokenData.access_token;
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaGmailHttpApi(message: EmailMessagePayload): Promise<EmailProviderResult> {
  const accessToken = await getGmailOAuthAccessToken();
  const raw = Buffer.from(buildRawMimeMessage(message), "utf8").toString("base64url");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ raw }),
      signal: controller.signal
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
    if (!res.ok) {
      if (res.status === 401) {
        gmailCachedAccessToken = null;
      }
      throw new Error(data?.error?.message || `Gmail API returned HTTP ${res.status}.`);
    }

    return {
      provider: "gmail_api",
      messageId: data?.id || `gmail-${Date.now()}`
    };
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaSmtp(message: EmailMessagePayload): Promise<EmailProviderResult> {
  const useGmailSmtp = isGmailSmtpConfigured();
  const host = useGmailSmtp ? "smtp.gmail.com" : ENV.SMTP_HOST;
  const port = useGmailSmtp ? 465 : ENV.SMTP_PORT;
  const user = useGmailSmtp ? getGmailSmtpUser() : ENV.SMTP_USER;
  const pass = useGmailSmtp ? (ENV.GMAIL_APP_PASSWORD || ENV.SMTP_PASS || "").trim() : ENV.SMTP_PASS;
  const secure = port === 465;
  const signature = `${host}:${port}:${user}:${pass.length}`;

  if (!smtpTransporter || smtpTransportSignature !== signature) {
    smtpTransporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass }
    });
    smtpTransportSignature = signature;
  }
  const info = await smtpTransporter.sendMail({
    from: formatFromHeader(),
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html
  });
  return {
    provider: useGmailSmtp ? "gmail_smtp" : "smtp",
    messageId: info?.messageId || `${useGmailSmtp ? "gmail-smtp" : "smtp"}-${Date.now()}`
  };
}

function getActiveEmailAdapter(): EmailProviderAdapter {
  if (providerOverride) {
    return providerOverride;
  }

  if (isGmailHttpConfigured()) {
    return {
      name: "gmail_api",
      send: sendViaGmailHttpApi
    };
  }

  if (isResendConfigured()) {
    return {
      name: "resend",
      send: sendViaResendHttpApi
    };
  }

  if (isSmtpConfigured()) {
    return {
      name: isGmailSmtpConfigured() ? "gmail_smtp" : "smtp",
      send: sendViaSmtp
    };
  }

  return {
    name: "console_dev",
    send: async (message: EmailMessagePayload) => {
      if (ENV.NODE_ENV === "production") {
        throw new Error("Transactional email delivery provider is not configured in production.");
      }
      if (ENV.NODE_ENV === "test") {
        testCapturedOutbox.push({ ...message, timestamp: new Date().toISOString() });
        if (testCapturedOutbox.length > 50) {
          testCapturedOutbox.shift();
        }
      }
      const isOtpEmail = /verification code/i.test(message.subject);
      console.log("\n==============================================");
      console.log("📨 [SECURE EMAIL DISPATCH OUTBOX]");
      console.log(`FROM: ${formatFromHeader()}`);
      console.log(`TO: ${message.to}`);
      console.log(`SUBJECT: ${message.subject}`);
      if (!isOtpEmail) {
        console.log("CONTENT LINK:");
        console.log(message.text);
      } else {
        console.log("[OTP delivery masked from stdout logs for security]");
      }
      console.log("==============================================\n");
      return {
        provider: "console_dev",
        messageId: `console-dispatch-${Date.now()}`
      };
    }
  };
}

function escapeHtml(text: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildBrandedEmailHtml(title: string, bodyHtml: string): string {
  return `
    <div style="font-family: 'Instrument Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 28px; border: 1px solid #1e293b; border-radius: 16px; background-color: #040711; color: #f3f6fb;">
      <div style="font-size: 13px; letter-spacing: 0.04em; color: #dfb95b; font-weight: 600; margin-bottom: 12px;">RECRUITER AI PRO</div>
      <h2 style="color: #f3f6fb; margin: 0 0 14px 0; font-size: 20px;">${escapeHtml(title)}</h2>
      ${bodyHtml}
      <hr style="border: 0; border-top: 1px solid rgba(186, 206, 240, 0.12); margin: 24px 0;" />
      <p style="font-size: 12px; color: #65748e; margin: 0;">If you did not initiate this request, you can disregard this message safely.</p>
    </div>
  `;
}

export async function dispatchEmail(message: EmailMessagePayload): Promise<EmailProviderResult> {
  const adapter = getActiveEmailAdapter();
  return adapter.send(message);
}

export async function sendVerificationEmail(email: string, token: string, appUrl: string): Promise<void> {
  const verifyLink = `${appUrl}/api/auth/verify-email?token=${encodeURIComponent(token)}`;
  await dispatchEmail({
    to: email,
    subject: "Verify Your Email Address - Recruiter AI Pro",
    text: `Welcome to Recruiter AI Pro!\n\nPlease click the following link to verify your email address:\n${verifyLink}\n\nThis verification link will expire in 24 hours.`,
    html: buildBrandedEmailHtml(
      "Verify Your Email Address",
      `
        <p style="color: #98a6bd; font-size: 14px; line-height: 1.6;">Confirm your email address to activate access to Recruiter AI Pro:</p>
        <div style="margin: 22px 0;">
          <a href="${verifyLink}" style="background-color: #f3f6fb; color: #040711; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 600; display: inline-block;">Verify Email Address</a>
        </div>
      `
    )
  });
}

export async function sendPasswordOtpEmail(email: string, otp: string, _appUrl: string): Promise<void> {
  await dispatchEmail({
    to: email,
    subject: "Password Recovery Verification Code - Recruiter AI Pro",
    text: `Your Recruiter AI Pro password reset verification code is: ${otp}\n\nThis 8-digit code expires in 8 minutes. Never share this code with anyone.`,
    html: buildBrandedEmailHtml(
      "Password Recovery Verification Code",
      `
        <p style="color: #98a6bd; font-size: 14px; line-height: 1.6;">Enter this 8-digit verification code to continue resetting your password. It expires in <strong>8 minutes</strong>:</p>
        <div style="margin: 22px 0; padding: 16px 20px; border-radius: 12px; background-color: #0a1020; border: 1px solid rgba(186, 206, 240, 0.2); text-align: center; font-family: 'IBM Plex Mono', monospace; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #dfb95b;">
          ${escapeHtml(otp)}
        </div>
        <p style="color: #98a6bd; font-size: 12px; line-height: 1.5;">Never share this code. Support will never ask you for it.</p>
      `
    )
  });
}

export async function sendPasswordChangedNotificationEmail(email: string, appUrl: string): Promise<void> {
  await dispatchEmail({
    to: email,
    subject: "Security Alert: Your Password Was Changed - Recruiter AI Pro",
    text: `Your Recruiter AI Pro account password was recently changed and all prior sessions were revoked.\n\nSign in at: ${appUrl}`,
    html: buildBrandedEmailHtml(
      "Your Password Was Changed",
      `
        <p style="color: #98a6bd; font-size: 14px; line-height: 1.6;">Your Recruiter AI Pro password was updated and all prior active sessions have been revoked.</p>
        <p style="color: #98a6bd; font-size: 13px; line-height: 1.6;">If this wasn't you, contact security administrators immediately.</p>
      `
    )
  });
}

export async function sendPasswordResetEmail(email: string, token: string, appUrl: string): Promise<void> {
  const resetLink = `${appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  await dispatchEmail({
    to: email,
    subject: "Password Reset Request - Recruiter AI Pro",
    text: `You requested a password reset.\n\nPlease click the following link to choose a new password:\n${resetLink}\n\nThis reset link will expire in 1 hour.`,
    html: buildBrandedEmailHtml(
      "Reset Your Password",
      `
        <p style="color: #98a6bd; font-size: 14px; line-height: 1.6;">Click below to establish new account credentials:</p>
        <div style="margin: 22px 0;">
          <a href="${resetLink}" style="background-color: #f3f6fb; color: #040711; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 600; display: inline-block;">Reset Password</a>
        </div>
      `
    )
  });
}

export async function sendAdminInvitationEmail(
  email: string,
  roleName: string,
  token: string,
  appUrl: string
): Promise<void> {
  const inviteLink = `${appUrl}/?invite=${encodeURIComponent(token)}`;
  await dispatchEmail({
    to: email,
    subject: `Administrator Invitation (${roleName}) - Recruiter AI Pro`,
    text: `You have been invited as ${roleName} on Recruiter AI Pro.\n\nAccept your invitation within 24 hours:\n${inviteLink}\n\nIf you did not expect this invitation, please ignore this email.`,
    html: buildBrandedEmailHtml(
      "Administrator Invitation",
      `
        <p style="color: #98a6bd; font-size: 14px; line-height: 1.6;">You have been invited to join Recruiter AI Pro as <strong>${escapeHtml(roleName)}</strong>. This single-use invitation expires in 24 hours.</p>
        <div style="margin: 22px 0;">
          <a href="${inviteLink}" style="background-color: #f3f6fb; color: #040711; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 600; display: inline-block;">Accept Invitation</a>
        </div>
      `
    )
  });
}
