import nodemailer from "nodemailer";

export function getTransporter() {
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  const defaultHost = user && pass ? "smtp.gmail.com" : (process.env.NODE_ENV === "production" ? "mailpit" : "localhost");
  const host = (process.env.SMTP_HOST || defaultHost).trim();
  const defaultPort = host === "smtp.gmail.com" ? "587" : "1025";
  const port = parseInt(process.env.SMTP_PORT || defaultPort, 10);
  const secure = process.env.SMTP_SECURE !== undefined
    ? process.env.SMTP_SECURE === "true"
    : port === 465;

  const hasValidAuth = !!user && !!pass && !user.startsWith("your-") && !pass.startsWith("your-");

  const config: any = {
    host,
    port,
    secure,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  };

  if (hasValidAuth) {
    config.auth = { user, pass };
  }

  const fromAddress = hasValidAuth ? user : `"TracelyTag Security" <noreply@tracelytag.local>`;

  return {
    transporter: nodemailer.createTransport(config),
    fromAddress,
    hasValidAuth,
    host,
    port,
    secure,
    user,
  };
}

export async function verifySmtpStartup(): Promise<void> {
  const { transporter, hasValidAuth, host, port, secure, user } = getTransporter();
  if (!hasValidAuth) {
    console.warn(`[SMTP Startup] SMTP_USER/GMAIL_USER or SMTP_PASS/GMAIL_APP_PASSWORD is missing (host=${host}:${port}). Real email delivery will be disabled until configured.`);
    return;
  }
  try {
    await transporter.verify();
    console.log(`[SMTP Startup] Verified SMTP connection to ${host}:${port} (secure=${secure}, user=${user}).`);
  } catch (err: any) {
    console.warn(`[SMTP Startup] SMTP verification failed for ${host}:${port} (secure=${secure}, user=${user}, code=${err.code || "ERR"}): ${err.message}`);
  }
}

export interface SendOtpOptions {
  purpose?: "login" | "supermaster_login" | "customer_scan";
  requestedByEmail?: string;
  throwOnError?: boolean;
}

export async function sendOtpEmail(to: string, otpCode: string, options: SendOtpOptions = {}): Promise<void> {
  const { transporter, fromAddress, host, port } = getTransporter();
  const isSupermasterLogin = options.purpose === "supermaster_login";
  const isCustomerScan = options.purpose === "customer_scan";

  const subject = isCustomerScan
    ? "Your Product Verification Code (OTP)"
    : isSupermasterLogin
      ? `Super Master Login OTP${options.requestedByEmail ? ` (${options.requestedByEmail})` : ""}`
      : "Your TracelyTag One-Time Password (OTP)";
  const intro = isCustomerScan
    ? "Enter the 6-digit verification code below to confirm your email for product authenticity verification:"
    : isSupermasterLogin
      ? `A Super Master sign-in request was initiated${options.requestedByEmail ? ` by <strong>${options.requestedByEmail}</strong>` : ""}. Enter the 6-digit OTP below to authorize Super Master access:`
      : "A sign-in request was received for your TracelyTag account. Enter the one-time verification code below to authorize your session:";
  const headerLabel = isCustomerScan
    ? "Verification"
    : isSupermasterLogin
      ? "Super Master Auth"
      : "Authentication";

  const mailOptions = {
    from: fromAddress,
    to,
    subject,
    text: `Your One-Time Password (OTP) is: ${otpCode}. It is valid for 5 minutes.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; max-width: 500px; margin: 0 auto; color: #1e293b; background: #ffffff;">
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 16px;">
          <h2 style="color: #2563eb; margin: 0; font-size: 20px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">TracelyTag ${headerLabel}</h2>
        </div>
        <p style="font-size: 14px; line-height: 1.5; color: #475569; margin: 12px 0;">Dear User,</p>
        <p style="font-size: 14px; line-height: 1.5; color: #475569; margin: 12px 0;">${intro}</p>
        <div style="background-color: #f1f5f9; border: 1px dashed #cbd5e1; padding: 18px; text-align: center; border-radius: 8px; margin: 24px 0;">
          <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #0f172a; font-family: monospace;">${otpCode}</span>
        </div>
        <p style="font-size: 12px; color: #64748b; margin-top: 16px;">This OTP is valid for <strong>5 minutes</strong>. If you did not initiate this login attempt, please protect your credentials immediately.</p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0 16px;" />
        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">TracelyTag Industrial Security Panel • Automated System Notification</p>
      </div>
    `,
  };

  try {
    await transporter.verify();
    await transporter.sendMail(mailOptions);
    console.log(`[SMTP Mail] OTP email successfully sent to ${to} via ${host}:${port}`);
  } catch (err: any) {
    console.warn(`[SMTP Mail Warning] Could not deliver email to ${to} via ${host}:${port} (code=${err.code || "ERR"}): ${err.message}`);
    if (options.throwOnError) {
      throw err;
    }
    console.log(`[SECURITY NOTICE] OTP Code for ${to}: >>> ${otpCode} <<<`);
  }
}

export async function sendPasswordResetEmail(
  to: string,
  resetUrl: string,
  otpCode: string,
  options: { throwOnError?: boolean } = {}
): Promise<void> {
  const { transporter, fromAddress, host, port } = getTransporter();

  const mailOptions = {
    from: fromAddress,
    to,
    subject: "Reset Your TracelyTag Account Password",
    text: `You requested to reset your TracelyTag account password.\n\nClick the link below or enter the 6-digit verification code:\nVerification Code: ${otpCode}\nReset Link: ${resetUrl}\n\nThis link and code will expire in 15 minutes.\nIf you did not make this request, you can safely ignore this email.`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 28px; border: 1px solid #e2e8f0; border-radius: 12px; max-width: 520px; margin: 0 auto; color: #1e293b; background: #ffffff;">
        <div style="border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 20px;">
          <h2 style="color: #2563eb; margin: 0; font-size: 20px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">TracelyTag Security</h2>
          <span style="font-size: 12px; color: #64748b;">Password Recovery Protocol</span>
        </div>
        <p style="font-size: 14px; line-height: 1.5; color: #334155;">Hello,</p>
        <p style="font-size: 14px; line-height: 1.5; color: #334155;">A password reset request was initiated for your TracelyTag account. Click the button below to establish a new password:</p>
        
        <div style="text-align: center; margin: 28px 0;">
          <a href="${resetUrl}" style="background-color: #2563eb; color: #ffffff; padding: 12px 28px; border-radius: 8px; font-weight: 600; text-decoration: none; font-size: 14px; display: inline-block; box-shadow: 0 2px 4px rgba(37,99,235,0.2);">
            Reset Password
          </a>
        </div>

        <p style="font-size: 13px; color: #64748b; margin-top: 20px; text-align: center;">Or enter this 6-digit confirmation code directly on the reset screen:</p>
        <div style="background-color: #f8fafc; border: 1px dashed #cbd5e1; padding: 12px; text-align: center; border-radius: 8px; margin: 12px 0;">
          <span style="font-size: 24px; font-weight: 700; letter-spacing: 6px; color: #0f172a; font-family: monospace;">${otpCode}</span>
        </div>

        <p style="font-size: 12px; color: #64748b; line-height: 1.4; word-break: break-all;">
          If the button above does not work, copy and paste this link into your browser:<br/>
          <a href="${resetUrl}" style="color: #2563eb; text-decoration: underline;">${resetUrl}</a>
        </p>

        <p style="font-size: 12px; color: #94a3b8; margin-top: 20px;">This request expires in <strong>15 minutes</strong>. If you did not request a password change, please disregard this email.</p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0 16px;" />
        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">TracelyTag Industrial Security Panel • Automated Security Notice</p>
      </div>
    `,
  };

  try {
    await transporter.verify();
    await transporter.sendMail(mailOptions);
    console.log(`[SMTP Mail] Password reset email successfully sent to ${to} via ${host}:${port}`);
  } catch (err: any) {
    console.warn(`[SMTP Mail Warning] Could not deliver reset email to ${to} via ${host}:${port} (code=${err.code || "ERR"}): ${err.message}`);
    if (options.throwOnError) {
      throw err;
    }
    console.log(`[SECURITY NOTICE] Password Reset Link for ${to}: >>> ${resetUrl} <<< (Code: ${otpCode})`);
  }
}

export interface UserLoginNotificationDetails {
  username: string;
  email: string;
  role: string;
  companyName?: string | null;
}

export async function sendUserLoginNotificationEmail(details: UserLoginNotificationDetails): Promise<void> {
  const { transporter, fromAddress, host, port } = getTransporter();
  // Owner 16/12/2026: the inbox comes from the ADMIN_NOTIFICATION_EMAIL setting only (was a fixed team address here).
  const adminRecipient = (process.env.ADMIN_NOTIFICATION_EMAIL || "").trim();
  if (!adminRecipient) return;
  const timestamp = new Date().toISOString();

  const mailOptions = {
    from: fromAddress,
    to: adminRecipient,
    subject: `User Login Alert: ${details.username}`,
    text: [
      "A user has logged in to TracelyTag.",
      "",
      `Username: ${details.username}`,
      `Email: ${details.email}`,
      `Role: ${details.role}`,
      `Company: ${details.companyName || "N/A"}`,
      `Time (UTC): ${timestamp}`,
    ].join("\n"),
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; max-width: 520px; margin: 0 auto; color: #1e293b; background: #ffffff;">
        <div style="border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 18px;">
          <h2 style="color: #2563eb; margin: 0; font-size: 18px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">TracelyTag Login Alert</h2>
          <span style="font-size: 12px; color: #64748b;">A user has verified OTP and signed in</span>
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr><td style="padding: 6px 0; color: #64748b; width: 120px;">Username</td><td style="padding: 6px 0; font-weight: 600;">${details.username}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Email</td><td style="padding: 6px 0;">${details.email}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Role</td><td style="padding: 6px 0;">${details.role}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Company</td><td style="padding: 6px 0;">${details.companyName || "N/A"}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Time (UTC)</td><td style="padding: 6px 0;">${timestamp}</td></tr>
        </table>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0 12px;" />
        <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">TracelyTag Automated Security Notification</p>
      </div>
    `,
  };

  try {
    await transporter.verify();
    await transporter.sendMail(mailOptions);
    console.log(`[SMTP Mail] Login notification sent to ${adminRecipient} via ${host}:${port}`);
  } catch (err: any) {
    console.warn(`[SMTP Mail Warning] Could not send login notification to ${adminRecipient} via ${host}:${port} (${err.message}).`);
  }
}
