/**
 * Packages: emails (Approved, Not approved; later the monthly ones). Uses the SAME SMTP settings as lib/mail.ts
 * (SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS; without them it tries the local Mailpit on port 1025).
 * lib/mail.ts is not changed.
 *
 * Sending never blocks or undoes the action that caused it: it runs after the change is saved, and the result
 * (sent / failed / skipped) is written to pkg_email_log. PKG_EMAILS=off turns sending off (logged as skipped).
 */
import nodemailer from "nodemailer";
import { db, pkgEmailLogTable } from "@workspace/db";
import { logger } from "./logger.js";

function transporter() {
  const host = process.env.SMTP_HOST || (process.env.NODE_ENV === "production" ? "mailpit" : "localhost");
  const port = parseInt(process.env.SMTP_PORT || "1025", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const hasAuth = !!user && !!pass && !user.startsWith("your-") && !pass.startsWith("your-");
  return {
    t: nodemailer.createTransport({
      host, port, secure: process.env.SMTP_SECURE === "true",
      connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000,
      ...(hasAuth ? { auth: { user, pass } } : {}),
    }),
    from: hasAuth ? `"ARIONTRA" <${user}>` : `"ARIONTRA" <noreply@ariontra.local>`,
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const dmy = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");
const FOOT = "ARIONTRA · WhatsApp +91 83208 06645";

function page(lines: string[]) {
  return `<div style="font-family:Arial,sans-serif;font-size:14px;color:#17233C;line-height:1.55">${lines.map((l) => `<p>${l}</p>`).join("")}<p style="color:#646E84;font-size:12px">${FOOT}</p></div>`;
}

export type PkgMail = { companyId: number; kind: string; to: string; subject: string; html: string; text: string; month?: string | null };

export function approvedMail(o: { companyId: number; to: string; name: string; company: string; pkg: string; from: string | null; to2: string | null; login: string }): PkgMail {
  const valid = o.from && o.to2 ? `, valid from ${dmy(o.from)} to ${dmy(o.to2)}` : "";
  return {
    companyId: o.companyId, kind: "approved", to: o.to, subject: "Your ARIONTRA account is ready",
    html: page([`Hello ${esc(o.name)},`, `${esc(o.company)} is approved on the <b>${esc(o.pkg)}</b> package${valid}.`, `Sign in with ${esc(o.login)}. You can see your package any time in Settings → Your package.`]),
    text: `Hello ${o.name},\n\n${o.company} is approved on the ${o.pkg} package${valid}.\nSign in with ${o.login}. You can see your package any time in Settings → Your package.\n\n${FOOT}`,
  };
}

export function rejectedMail(o: { companyId: number; to: string; name: string; company: string; reason: string }): PkgMail {
  return {
    companyId: o.companyId, kind: "rejected", to: o.to, subject: "Your ARIONTRA request was not approved",
    html: page([`Hello ${esc(o.name)},`, `Thank you for signing up ${esc(o.company)}. We could not approve the request this time.`, `<b>Reason:</b> ${esc(o.reason)}`, "Questions? WhatsApp +91 83208 06645 or reply to this email."]),
    text: `Hello ${o.name},\n\nThank you for signing up ${o.company}. We could not approve the request this time.\nReason: ${o.reason}\n\nQuestions? WhatsApp +91 83208 06645 or reply to this email.\n\n${FOOT}`,
  };
}

/** Sends in the background and logs the result. Never throws. */
export function sendPkgMail(m: PkgMail): void {
  void (async () => {
    let status = "sent";
    let error: string | null = null;
    if (process.env.PKG_EMAILS === "off") {
      status = "skipped";
      error = "Emails are turned off on this server (PKG_EMAILS=off)";
    } else {
      try {
        const { t, from } = transporter();
        await t.sendMail({ from, to: m.to, subject: m.subject, html: m.html, text: m.text });
      } catch (err: any) {
        status = "failed";
        error = String(err?.message ?? err).slice(0, 300);
        logger.warn({ err, kind: m.kind, companyId: m.companyId }, "pkg: email not sent");
      }
    }
    try {
      await db.insert(pkgEmailLogTable).values({
        companyId: m.companyId, kind: m.kind, toEmail: m.to, subject: m.subject, status, error, relatedMonth: m.month ?? null,
      });
    } catch (err) {
      logger.warn({ err }, "pkg: could not write the email log");
    }
  })();
}
