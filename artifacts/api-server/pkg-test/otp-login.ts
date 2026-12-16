/**
 * Sign-in for the test suites now that EVERY sign-in needs the email OTP (owner, 16/12/2026).
 *
 * POST /auth/login → { otpRequired, email } → the OTP is read from the API server's log (API_LOG=<server log
 * file>; with no mail server the server prints "OTP Code for <email>: >>> 123456 <<<") → POST /auth/verify-otp.
 * Returns the final answer (the verify-otp one when an OTP was needed), with all cookies of both steps.
 * Without API_LOG an OTP sign-in cannot finish and the login answer is returned as it is.
 */
import fs from "node:fs";

type Answer = { status: number; json: any; text: string; cookies: string[] };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function otpLines(): { email: string; otp: string }[] {
  const file = process.env.API_LOG;
  if (!file || !fs.existsSync(file)) return [];
  return [...fs.readFileSync(file, "utf8").matchAll(/OTP Code for ([^:\s]+): >>> (\d{6}) <<</g)].map((m) => ({ email: m[1]!, otp: m[2]! }));
}

async function post(api: string, url: string, body: unknown, cookie?: string): Promise<Answer> {
  const res = await fetch(api + url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = text;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json, text, cookies: res.headers.getSetCookie?.() ?? [] };
}

const pairs = (c: string[]) => c.map((x) => x.split(";")[0]!).join("; ");

/** Waits (up to 5 s) for a new OTP line for this email after the first `seenBefore` lines of the log. */
export async function waitForOtp(email: string, seenBefore: number): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const hit = otpLines().slice(seenBefore).filter((l) => l.email === email).pop();
    if (hit) return hit.otp;
    await sleep(100);
  }
  return "";
}

/** Full sign-in (password + OTP). `api` ends with /api. */
export async function loginWithOtp(api: string, username: string, password: string): Promise<Answer> {
  const seen = otpLines().length; // only an OTP printed after this point counts
  const first = await post(api, "/auth/login", { username, password });
  if (!(first.status === 200 && first.json?.otpRequired)) return first;
  const otp = await waitForOtp(String(first.json.email || ""), seen);
  if (!otp) return first;
  const second = await post(api, "/auth/verify-otp", { otp }, pairs(first.cookies));
  return { ...second, cookies: [...first.cookies, ...second.cookies] };
}
