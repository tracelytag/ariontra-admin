/**
 * Packages: emails (Approved, Not approved; later the monthly ones). Uses the SAME SMTP settings as lib/mail.ts
 * (SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS; without them it tries the local Mailpit on port 1025).
 * lib/mail.ts is not changed.
 *
 * Sending never blocks or undoes the action that caused it: it runs after the change is saved, and the result
 * (sent / failed / skipped) is written to pkg_email_log. PKG_EMAILS=off turns sending off (logged as skipped).
 */
import nodemailer from "nodemailer";
import { sql } from "drizzle-orm";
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

export type PkgMail = { companyId: number; kind: string; to: string; subject: string; html: string; text: string; month?: string | null;
  /** A "queued" log row was written first (see pkg-billing-jobs.ts); update it instead of adding one. */
  replaceQueued?: boolean };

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
      if (m.replaceQueued) {
        await db.execute(sql`update pkg_email_log set status = ${status}, error = ${error} where id = (
          select id from pkg_email_log where company_id = ${m.companyId} and kind = ${m.kind} and to_email = ${m.to}
            and subject = ${m.subject} and status = 'queued' order by id desc limit 1)`);
        return;
      }
      await db.insert(pkgEmailLogTable).values({
        companyId: m.companyId, kind: m.kind, toEmail: m.to, subject: m.subject, status, error, relatedMonth: m.month ?? null,
      });
    } catch (err) {
      logger.warn({ err }, "pkg: could not write the email log");
    }
  })();
}

const inr = (n: number) => `₹${new Intl.NumberFormat("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n)}`;
const monthName = (m: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1));

/** Monthly statement (1st of the month, company Admin only). */
export function statementMail(o: { companyId: number; to: string; name: string; month: string; lines: { label: string; amount: number }[]; subtotal: number; gst: number; total: number; balance: number }): PkgMail {
  const rowsHtml = o.lines.map((l) => `<tr><td style="padding:3px 16px 3px 0">${esc(l.label)}</td><td style="text-align:right">${inr(l.amount)}</td></tr>`).join("");
  const sum = (k: string, v: number, b = false) => `<tr><td style="padding:3px 16px 3px 0">${b ? `<b>${k}</b>` : k}</td><td style="text-align:right">${b ? `<b>${inr(v)}</b>` : inr(v)}</td></tr>`;
  return {
    companyId: o.companyId, kind: "statement", to: o.to, month: `${o.month}-01`,
    subject: `ARIONTRA statement · ${monthName(o.month)} · ${inr(o.total)}`,
    html: page([`Hello ${esc(o.name)},`, `Your statement for ${monthName(o.month)} is ready.`,
      `<table style="border-collapse:collapse;font-size:14px">${rowsHtml}${sum("Total before GST", o.subtotal)}${sum("GST 18% (approx)", o.gst)}${sum("Total with GST (approx)", o.total, true)}${sum("Balance due today", o.balance, true)}</table>`,
      "The GST invoice comes separately from Unique Techno Mech. You can see every statement in Settings → Billing."]),
    text: `Hello ${o.name},\n\nYour statement for ${monthName(o.month)} is ready.\n${o.lines.map((l) => `${l.label}: ${inr(l.amount)}`).join("\n")}\nTotal before GST: ${inr(o.subtotal)}\nGST 18% (approx): ${inr(o.gst)}\nTotal with GST (approx): ${inr(o.total)}\nBalance due today: ${inr(o.balance)}\n\nThe GST invoice comes separately from Unique Techno Mech.\n\n${FOOT}`,
  };
}

/** Package ends soon (30, 7 and 1 day before; company Admin). The subject carries the day count (used to send each once). */
export function endingSoonMail(o: { companyId: number; to: string; name: string; pkg: string; validTo: string; days: number }): PkgMail {
  const when = o.days <= 1 ? "tomorrow" : `in ${o.days} days`;
  return {
    companyId: o.companyId, kind: "ending_soon", to: o.to,
    subject: `Your ARIONTRA package ends on ${dmy(o.validTo)} (${o.days} day${o.days === 1 ? "" : "s"})`,
    html: page([`Hello ${esc(o.name)},`, `Your ${esc(o.pkg)} package ends on <b>${dmy(o.validTo)}</b>, ${when}. After that you can still sign in and see your data, but new codes stop until it is renewed.`, "To renew, call or WhatsApp +91 83208 06645."]),
    text: `Hello ${o.name},\n\nYour ${o.pkg} package ends on ${dmy(o.validTo)}, ${when}. After that you can still sign in and see your data, but new codes stop until it is renewed.\nTo renew, call or WhatsApp +91 83208 06645.\n\n${FOOT}`,
  };
}

/** 80% of the monthly QR pack used (once a month; company Admin and Super Master). */
export function pack80Mail(o: { companyId: number; to: string; name: string; company: string; month: string; codes: number; packSize: number; pct: number }): PkgMail {
  const n = (x: number) => x.toLocaleString("en-IN");
  return {
    companyId: o.companyId, kind: "pack_80", to: o.to, month: `${o.month}-01`,
    subject: `${o.company}: ${o.pct}% of the ${monthName(o.month)} QR pack used`,
    html: page([`Hello ${esc(o.name)},`, `${esc(o.company)} has made <b>${n(o.codes)}</b> of the <b>${n(o.packSize)}</b> QR codes in this month's pack (${o.pct}%). Codes above the pack are billed at the extra code rate.`]),
    text: `Hello ${o.name},\n\n${o.company} has made ${n(o.codes)} of the ${n(o.packSize)} QR codes in this month's pack (${o.pct}%). Codes above the pack are billed at the extra code rate.\n\n${FOOT}`,
  };
}

/** A new sign-up asked for a package (to the Super Master). */
export function newRequestMail(o: { companyId: number; to: string; company: string; person: string; pkg: string }): PkgMail {
  return {
    companyId: o.companyId, kind: "new_request", to: o.to, subject: `New request: ${o.company} asked for ${o.pkg}`,
    html: page([`${esc(o.person)} signed up <b>${esc(o.company)}</b> and asked for the <b>${esc(o.pkg)}</b> package.`, "Review it in Companies → Requests."]),
    text: `${o.person} signed up ${o.company} and asked for the ${o.pkg} package.\nReview it in Companies → Requests.\n\n${FOOT}`,
  };
}
