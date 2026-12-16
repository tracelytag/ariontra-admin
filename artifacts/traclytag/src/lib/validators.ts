/*
 * Field format checks for Indian business identifiers and contact details (owner, 16/12/2026).
 * One place for every rule, so every form (Company, Marketed by, Location, Users, Packages → Company details,
 * Sign-up) checks the same thing in the same way.
 *
 * Frontend only: the backend is not changed (no backend approval). Each check returns an error message, or
 * null when the value is fine. An empty value is always fine here: "required" is checked by each form itself.
 */

const up = (v: unknown) => String(v ?? "").trim().toUpperCase();
const clean = (v: unknown) => String(v ?? "").trim();

/* ---------- GSTIN: 15 characters, state code + PAN + entity no. + "Z" + check character ---------- */

const GST_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const GSTIN_RE = /^[0-9]{2}[A-Z]{3}[ABCFGHLJPTEK][A-Z][0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** GST state codes (01 to 38, 97 other territory, 99 centre jurisdiction). */
export const GST_STATES: Record<string, string> = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand",
  "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
  "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya",
  "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh",
  "24": "Gujarat", "25": "Daman and Diu", "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra",
  "28": "Andhra Pradesh (old)", "29": "Karnataka", "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu",
  "34": "Puducherry", "35": "Andaman and Nicobar Islands", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh",
  "97": "Other territory", "99": "Centre jurisdiction",
};

/** The 15th character of a GSTIN, worked out from the first 14 (GSTN mod-36 rule). */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = GST_CHARS.indexOf(first14[i]) * ((i % 2) + 1);
    sum += Math.floor(v / 36) + (v % 36);
  }
  return GST_CHARS[(36 - (sum % 36)) % 36];
}

export function gstinError(v: unknown): string | null {
  const g = up(v);
  if (!g) return null;
  if (g.length !== 15) return `GSTIN must be 15 characters (now ${g.length}). Example: 27AAACA1234F1ZA`;
  if (!GSTIN_RE.test(g)) return "GSTIN format is wrong. It is: 2-digit state code, 10-character PAN, 1 entity number, Z, 1 check character (e.g. 27AAACA1234F1ZA)";
  if (!GST_STATES[g.slice(0, 2)]) return `GSTIN state code ${g.slice(0, 2)} does not exist. The first 2 digits must be a state code (01 to 38)`;
  if (gstinCheckChar(g) !== g[14]) return "This GSTIN is not valid: the last character does not match. Check the number for a typo";
  return null;
}

/** The PAN inside a valid-looking GSTIN (characters 3 to 12), or "" when the GSTIN is not usable. */
export const panFromGstin = (v: unknown) => {
  const g = up(v);
  return g.length === 15 && GSTIN_RE.test(g) ? g.slice(2, 12) : "";
};

/** State name from the GSTIN's first two digits, or "". */
export const stateFromGstin = (v: unknown) => GST_STATES[up(v).slice(0, 2)] ?? "";

/* ---------- PAN: 10 characters, AAAAA9999A; 4th letter is the holder type ---------- */

export const PAN_RE = /^[A-Z]{3}[ABCFGHLJPTEK][A-Z][0-9]{4}[A-Z]$/;

export function panError(v: unknown): string | null {
  const p = up(v);
  if (!p) return null;
  if (p.length !== 10) return `PAN must be 10 characters (now ${p.length}). Example: AAACA1234F`;
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(p)) return "PAN format is wrong: 5 letters, 4 digits, 1 letter (e.g. AAACA1234F)";
  if (!PAN_RE.test(p)) return "PAN is not valid: the 4th letter must be a holder type (C company, P person, F firm, H HUF, A, B, G, J, L, T, E)";
  return null;
}

/** GSTIN and PAN must belong to the same holder (characters 3 to 12 of the GSTIN are the PAN). */
export function gstinPanMismatch(gstin: unknown, pan: unknown): string | null {
  const fromG = panFromGstin(gstin);
  const p = up(pan);
  if (!fromG || !p || PAN_RE.test(p) === false) return null;
  return fromG === p ? null : `PAN does not match the GSTIN. The PAN in this GSTIN is ${fromG}`;
}

/* ---------- CIN: 21 characters, L/U + industry code + state + year + type + reg. no. ---------- */

export const CIN_RE = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;

export function cinError(v: unknown): string | null {
  const c = up(v);
  if (!c) return null;
  if (c.length !== 21) return `CIN must be 21 characters (now ${c.length}). Example: U21010MH2020PTC123456`;
  if (!CIN_RE.test(c)) return "CIN format is wrong: L or U, 5 digits, 2-letter state, 4-digit year, 3 letters, 6 digits (e.g. U21010MH2020PTC123456)";
  const y = Number(c.slice(8, 12));
  if (y < 1850 || y > new Date().getFullYear()) return `CIN year ${y} is not possible`;
  return null;
}

/* ---------- MSME: Udyam number (UDYAM-XX-00-0000000) or the old Udyog Aadhaar (XX00X0000000) ---------- */

export const UDYAM_RE = /^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/;
export const UAM_RE = /^[A-Z]{2}[0-9]{2}[A-Z][0-9]{7}$/;

/** Accepts spaces or missing dashes ("udyam gj 01 1234567") and returns the standard form. */
export function normalizeUdyam(v: unknown): string {
  const s = up(v).replace(/[\s_]+/g, "-").replace(/-+/g, "-");
  const m = s.replace(/-/g, "").match(/^UDYAM([A-Z]{2})([0-9]{2})([0-9]{7})$/);
  return m ? `UDYAM-${m[1]}-${m[2]}-${m[3]}` : s;
}

export function msmeError(v: unknown): string | null {
  const m = normalizeUdyam(v);
  if (!m) return null;
  if (UDYAM_RE.test(m) || UAM_RE.test(m)) return null;
  return "MSME number format is wrong. Udyam number: UDYAM-GJ-01-1234567 (19 characters)";
}

/* ---------- Licences and codes ---------- */

export function fssaiError(v: unknown): string | null {
  const f = clean(v).replace(/\s/g, "");
  if (!f) return null;
  if (!/^[0-9]+$/.test(f)) return "FSSAI licence has digits only";
  if (f.length !== 14) return `FSSAI licence must be 14 digits (now ${f.length})`;
  if (!/^[12]/.test(f)) return "FSSAI licence starts with 1 (licence) or 2 (registration)";
  return null;
}

/** Drug licence numbers differ by state (e.g. G-28/1234-A, 20B/MH/123, KA-B12-123456), so only the characters and length are checked. */
export function drugLicenceError(v: unknown): string | null {
  const d = up(v);
  if (!d) return null;
  if (d.length < 4 || d.length > 60) return "Drug licence must be 4 to 60 characters";
  if (!/^[A-Z0-9][A-Z0-9 /\-.,()&]*$/.test(d)) return "Drug licence can have letters, digits, spaces and / - . , ( ) & only";
  return null;
}

/** IEC: 10 characters. Since 2019 the IEC is the PAN, so letters are allowed (old IECs were 10 digits). */
export function iecError(v: unknown): string | null {
  const i = up(v);
  if (!i) return null;
  if (i.length !== 10) return `IEC must be 10 characters (now ${i.length})`;
  if (!/^[0-9]{10}$/.test(i) && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(i)) return "IEC is 10 digits (old) or the company PAN (e.g. AAACA1234F)";
  return null;
}

/** GS1 check digit (mod 10, weights 3 and 1 from the right) for GTIN / GLN. */
export function gs1CheckDigitOk(digits: string): boolean {
  let sum = 0;
  for (let i = digits.length - 2, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += Number(digits[i]) * w;
  return (10 - (sum % 10)) % 10 === Number(digits[digits.length - 1]);
}

export function glnError(v: unknown): string | null {
  const g = clean(v);
  if (!g) return null;
  if (!/^[0-9]+$/.test(g)) return "GLN has digits only";
  if (g.length !== 13) return `GLN must be 13 digits (now ${g.length})`;
  if (!gs1CheckDigitOk(g)) return "This GLN is not valid: the last (check) digit does not match. Check the number for a typo";
  return null;
}

export function gs1PrefixError(v: unknown): string | null {
  const p = clean(v);
  if (!p) return null;
  if (!/^[0-9]+$/.test(p)) return "GS1 company prefix has digits only";
  if (p.length < 7 || p.length > 11) return `GS1 company prefix must be 7 to 11 digits (now ${p.length})`;
  return null;
}

/* ---------- Contact ---------- */

export const EMAIL_RE = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export function emailError(v: unknown): string | null {
  const e = clean(v);
  if (!e) return null;
  if (/\s/.test(e)) return "Email cannot have spaces";
  if (!EMAIL_RE.test(e) || e.includes("..")) return "Enter a valid email address (e.g. name@company.com)";
  return null;
}

/** Digits of a phone number without spaces, dashes, brackets or the +91 / 91 / 0 country prefix of a mobile. */
export function phoneDigits(v: unknown): string {
  let d = clean(v).replace(/[\s\-().]/g, "");
  if (d.startsWith("+91")) d = d.slice(3);
  else if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  return d;
}

/** Indian mobile: 10 digits starting 6 to 9 (+91 or spaces allowed). */
export function mobileError(v: unknown): string | null {
  const raw = clean(v);
  if (!raw) return null;
  let d = phoneDigits(raw);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (!/^[0-9]+$/.test(d)) return "Mobile number has digits only (+91 and spaces are fine)";
  if (d.length !== 10) return `Mobile number must be 10 digits (now ${d.length})`;
  if (!/^[6-9]/.test(d)) return "Indian mobile numbers start with 6, 7, 8 or 9";
  return null;
}

/** Mobile, or a landline with its STD code (0 + 10 digits, e.g. 020 2612 3456). */
export function phoneError(v: unknown): string | null {
  const raw = clean(v);
  if (!raw) return null;
  const d = phoneDigits(raw);
  if (!/^[0-9]+$/.test(d)) return "Phone number has digits only (+91, spaces and - are fine)";
  if (/^0[1-9][0-9]{9}$/.test(d)) return null; // landline with STD code
  if (/^0?[6-9][0-9]{9}$/.test(d)) return null; // mobile
  if (d.length < 10) return `Phone number is too short (${d.length} digits). Mobile: 10 digits; landline: STD code + number`;
  if (d.length > 11) return `Phone number is too long (${d.length} digits)`;
  return "Enter a valid phone number: a 10-digit mobile (starts 6 to 9) or a landline with STD code (e.g. 020 2612 3456)";
}

export const PINCODE_RE = /^[1-9][0-9]{5}$/;
export function pincodeError(v: unknown): string | null {
  const p = clean(v);
  if (!p) return null;
  return PINCODE_RE.test(p) ? null : "Pincode must be 6 digits and cannot start with 0";
}

export function websiteError(v: unknown): string | null {
  const w = clean(v);
  if (!w) return null;
  const host = w.replace(/^https?:\/\//i, "").split(/[/?#]/)[0];
  if (/\s/.test(w) || !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(host)) return "Enter a valid website (e.g. www.company.com)";
  return null;
}

/* ---------- Helpers for forms ---------- */

/** Runs a check only when the value was changed from the saved one, so old records with an old-format value
 *  can still be edited and saved (owner rule: no data is changed by surprise). */
export const ifChanged = (check: (v: unknown) => string | null, saved: unknown) => (v: unknown) =>
  clean(v).toUpperCase() === clean(saved).toUpperCase() ? null : check(v);

/** Field name → check, for the identifier fields that share a name across the app's forms. */
export const FIELD_CHECKS: Record<string, (v: unknown) => string | null> = {
  gstin: gstinError,
  pan: panError,
  cin: cinError,
  msmeRegistrationNo: msmeError,
  fssaiLicenseNo: fssaiError,
  drugLicenseNo: drugLicenceError,
  iecCode: iecError,
  companyPrefix: gs1PrefixError,
  gln: glnError,
  email: emailError,
  phone: phoneError,
  contactNo: phoneError,
};

/** Value cleaned the way it is saved: identifiers in capitals without outer spaces; MSME in the standard Udyam form. */
export function tidy(key: string, v: unknown): string {
  const s = clean(v);
  if (["gstin", "pan", "cin", "iecCode", "drugLicenseNo"].includes(key)) return s.toUpperCase();
  if (key === "msmeRegistrationNo") return normalizeUdyam(s);
  if (key === "fssaiLicenseNo") return s.replace(/\s/g, "");
  if (key === "companyUrl") return s.toLowerCase();
  if (key === "email") return s;
  return s;
}
