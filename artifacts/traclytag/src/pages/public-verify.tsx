import { useState, useEffect, useRef, Fragment, type ReactNode } from "react";
import { useParams, useLocation } from "wouter";
import { format } from "date-fns";
import { toast } from "sonner";
import "./public-verify.css";

/*
 * Customer Verify page — UI redesign (see UI-REDESIGN.md, "Customer Verify page").
 * Public, mobile-only page opened from the QR code: /code/:serial.
 *
 * Same APIs as before:
 *   GET  /api/codes/check/:serial              (earlier scans, on open)
 *   GET  /api/system-config                    (enableCustomerScanOtp)
 *   POST /api/auth/send-otp, /api/auth/verify-otp
 *   GET  /api/codes/public/:serial?customerName&mobileNumber&email&zipCode
 *   GET  /api/companies/public/by-domain?domain=<hostname>   (existing; used for the "official website" strip)
 *
 * Owner decisions (2026-11-23): white-label (brand first, ARIONTRA as service); website check step;
 * email optional (OTP only when an email is typed); mobile +91 / 10 digits / 6–9; City + Pincode sent
 * together as zipCode "City, Pincode"; English / Hindi labels; no "expired" screen;
 * admin links and "Verify another package" hidden (flags below, code kept).
 */

// Final QC (14/12/2026): readable scan date ("2 Dec 2026"); anything that is not YYYY-MM-DD is shown as it is.
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayLabel = (d?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || "");
  return m ? `${Number(m[3])} ${MON[Number(m[2]) - 1]} ${m[1]}` : d || "";
};
const SHOW_ADMIN_LINKS = false;
const SHOW_VERIFY_ANOTHER = false;
const MIN_CHECK_MS = 1500;
const LANG_KEY = "ariontra_verify_lang";

interface VerificationDetails {
  id: number;
  productId: number;
  productName: string;
  batchId: number | null;
  batchNumber: string | null;
  level: string;
  rawString: string;
  serialNumber: string | null;
  ssccCode: string | null;
  mapped: boolean;
  mappedAt: string | null;
  mappedByUserId: number | null;
  mappedByUsername: string | null;
  locationId: number | null;
  locationName: string | null;
  createdAt: string;
  mfgDate: string | null;
  expiryDate: string | null;
  marketedBy: string | null;
  registrationNo: string | null;
  mrp: number | null;
  companyName: string | null;
  companyAddress: string | null;
  companyGstin: string | null;
  companyFssai: string | null;
  factoryLocationName: string | null;
  factoryAddress: string | null;
  factoryCity: string | null;
  factoryState: string | null;
  productLogoUrl: string | null;
  sapDescription: string | null;
  alreadyScanned?: boolean;
  scanCount?: number;
  firstScannedAt?: string | null;
  previousScan?: {
    customerName?: string;
    city?: string;
    scanDate?: string;
    scanTime?: string;
    createdAt?: string;
  } | null;
  // Not sent by the API yet (see UI-REDESIGN.md §4). Shown automatically once the API adds them.
  skuId?: string | null;
  unit?: string | null;
  weightValue?: number | null;
  weightUnit?: string | null;
  hsnCode?: string | null;
  cautionLogoUrl?: string | null;
  labelPdfUrl?: string | null;
  leafletPdfUrl?: string | null;
  antidote?: string | null;
  companyUrl?: string | null;
}

type Lang = "en" | "hi";
type Step = "boot" | "url" | "bad" | "form" | "result" | "notfound" | "failed";

/* ---------- labels (product data is never translated) ---------- */
const T: Record<Lang, Record<string, string>> = {
  en: {
    off: "Official product check", check: "Product check",
    onDom: "You are on **{DOM}**, the official website of {CO}", noDom: "Product check for **{CO}**, run by ARIONTRA", noDom0: "Product check run by ARIONTRA",
    s1: "Check site", s2: "Your details", s3: "Result", svc: "Verification service by",
    uH: "First, check the website", uP: "Look at your browser’s address bar (top or bottom of the screen). It should show",
    uM: "**Match it with the website printed on your pack.** A fake site can copy this page, but it cannot use this address.",
    uY: "Yes, it shows {DOM}", uN: "No, it shows something else",
    bH: "Don’t enter your details here", bP: "This page may not belong to {CO}. Close this tab and open **{DOM}** yourself by typing it, or scan the code again.",
    bB: "Go back", bN: "The real page always opens on **{DOM}** with a lock sign before it.",
    fH: "Verify your {CS} product", fH0: "Verify your product", fP: "Takes less than a minute. Code",
    fW: "**This code was scanned {N} {TIMES} before.**", fWLast: " Last scan: {DATE} in {CITY}.", fWEnd: " If you just bought it sealed, it may be a copy.",
    nm: "Full name", nmP: "Your name", nmE: "Please enter your name",
    mb: "Mobile number", mbP: "10-digit number", mbE: "Enter a valid 10-digit mobile number",
    em: "Email", opt: "Optional", emE: "Enter a valid email or leave it empty", snd: "Send code", rsn: "Resend",
    sent: "✓ Code sent to {X}. Check inbox or spam.", willSend: "We’ll email you a 6-digit code to confirm.", ec: "Email code", ecE: "Enter the 6-digit code from your email",
    loc: "Your location", gps: "Use my current location", gpsOk: "Location added", gpsWait: "Finding your location…",
    city: "City", pin: "Pincode", locE: "Enter your city and a 6-digit pincode", locH: "Or type your city and pincode.",
    priv: "Your details go only to **{CO}** to check this product and protect you from fakes.", priv0: "Your details are used only to check this product and protect you from fakes.",
    go: "Verify product",
    lH: "Checking your product", lP: "Meanwhile, look at the address bar: it should be", lP0: "This takes a few seconds.",
    l1: "Website is {DOM}", l1b: "Secure connection", l2: "Code found in the maker’s records", l3: "Batch and maker match", l4: "Checking earlier scans",
    okH: "Genuine product", okP: "This pack is registered by **{CO}**. This is its first scan.", okP0: "This pack is registered by its maker. This is its first scan.",
    rpH: "Scanned before", rpP: "This code is real, but it has been scanned **{N} {TIMES}**.", rpLast: " Last scan before yours: {DATE} in {CITY}.",
    rpA: "**Bought it new and sealed?** Then it may be a copy. Check the seal and buy from a trusted shop.",
    mrp: "MRP", tax: "Incl. of all taxes", code: "Your pack’s code", batch: "Batch no.", mfg: "Mfg", bb: "Expiry",
    pd: "Product details", sku: "SKU ID", hsn: "HSN code", reg: "Registration no.", nw: "Net weight", pt: "Packaging type",
    who: "Who makes it", man: "Manufacturer", same: "{DOM} · same as this page", mkt: "Marketed by", fac: "Factory", gst: "GSTIN", fssai: "FSSAI licence",
    otp: "On the pack", cau: "Caution / food mark", safe: "Safety note", lbl: "Product label", lblS: "As printed on the pack", lf: "Product leaflet", lfS: "Usage and storage",
    ys: "Your scan", sn: "Scan no.", tm: "Time",
    eH: "We couldn’t verify this code", eP: "This code is not in the maker’s records. The product may not be genuine.", eC: "Code", eB: "Try again",
    eN: "Scanned a damaged or blurry code? Try again in good light. If it still fails, don’t use the product and contact the seller.",
    fH2: "Something went wrong", fP2: "We couldn’t finish the check right now. Please try again in a moment.",
    another: "Verify another package", admin: "Admin sign in",
    geoNo: "Your browser can’t share location. Please type your city and pincode.", geoDenied: "Location permission denied. Please type your city and pincode.", geoFail: "Couldn’t find your location. Please type your city and pincode.",
    otpFail: "Invalid or expired code.",
  },
  hi: {
    off: "आधिकारिक प्रोडक्ट जाँच", check: "प्रोडक्ट जाँच",
    onDom: "आप **{DOM}** पर हैं, जो {CO} की आधिकारिक वेबसाइट है", noDom: "**{CO}** के लिए प्रोडक्ट जाँच, ARIONTRA द्वारा", noDom0: "प्रोडक्ट जाँच, ARIONTRA द्वारा",
    s1: "वेबसाइट जाँचें", s2: "आपकी जानकारी", s3: "नतीजा", svc: "जाँच सेवा",
    uH: "पहले वेबसाइट जाँचें", uP: "अपने ब्राउज़र का एड्रेस बार देखें (स्क्रीन के ऊपर या नीचे)। उसमें यह लिखा होना चाहिए",
    uM: "**इसे अपने पैक पर छपी वेबसाइट से मिलाएँ।** नकली साइट यह पेज कॉपी कर सकती है, पर यह पता इस्तेमाल नहीं कर सकती।",
    uY: "हाँ, {DOM} दिख रहा है", uN: "नहीं, कुछ और दिख रहा है",
    bH: "यहाँ अपनी जानकारी न भरें", bP: "हो सकता है यह पेज {CO} का न हो। यह टैब बंद करें और **{DOM}** खुद टाइप करके खोलें, या कोड दोबारा स्कैन करें।",
    bB: "वापस जाएँ", bN: "असली पेज हमेशा **{DOM}** पर खुलता है, और उसके आगे ताले का निशान होता है।",
    fH: "अपने {CS} प्रोडक्ट की जाँच करें", fH0: "अपने प्रोडक्ट की जाँच करें", fP: "एक मिनट से भी कम समय लगेगा। कोड",
    fW: "**यह कोड पहले {N} बार स्कैन हो चुका है।**", fWLast: " पिछला स्कैन: {DATE}, {CITY} में।", fWEnd: " अगर आपने इसे अभी सील-बंद खरीदा है, तो यह नकली हो सकता है।",
    nm: "पूरा नाम", nmP: "आपका नाम", nmE: "कृपया अपना नाम लिखें",
    mb: "मोबाइल नंबर", mbP: "10 अंकों का नंबर", mbE: "सही 10 अंकों का मोबाइल नंबर लिखें",
    em: "ईमेल", opt: "ज़रूरी नहीं", emE: "सही ईमेल लिखें या इसे खाली छोड़ दें", snd: "कोड भेजें", rsn: "दोबारा भेजें",
    sent: "✓ कोड {X} पर भेज दिया गया है। इनबॉक्स या स्पैम देखें।", willSend: "पुष्टि के लिए हम आपको 6 अंकों का कोड ईमेल करेंगे।", ec: "ईमेल कोड", ecE: "ईमेल में आया 6 अंकों का कोड लिखें",
    loc: "आपकी लोकेशन", gps: "मेरी अभी की लोकेशन लें", gpsOk: "लोकेशन जुड़ गई", gpsWait: "लोकेशन ढूँढ रहे हैं…",
    city: "शहर", pin: "पिनकोड", locE: "अपना शहर और 6 अंकों का पिनकोड लिखें", locH: "या अपना शहर और पिनकोड खुद लिखें।",
    priv: "आपकी जानकारी सिर्फ़ **{CO}** को जाती है, ताकि इस प्रोडक्ट की जाँच हो सके और आप नकली सामान से बचें।", priv0: "आपकी जानकारी सिर्फ़ इस प्रोडक्ट की जाँच और नकली सामान से बचाने के लिए है।",
    go: "प्रोडक्ट जाँचें",
    lH: "आपके प्रोडक्ट की जाँच हो रही है", lP: "तब तक एड्रेस बार देखें: पता यह होना चाहिए", lP0: "इसमें कुछ सेकंड लगेंगे।",
    l1: "वेबसाइट {DOM} है", l1b: "सुरक्षित कनेक्शन", l2: "कोड निर्माता के रिकॉर्ड में मिला", l3: "बैच और निर्माता मेल खाते हैं", l4: "पिछले स्कैन जाँच रहे हैं",
    okH: "असली प्रोडक्ट", okP: "यह पैक **{CO}** द्वारा रजिस्टर्ड है। यह इसका पहला स्कैन है।", okP0: "यह पैक इसके निर्माता द्वारा रजिस्टर्ड है। यह इसका पहला स्कैन है।",
    rpH: "पहले स्कैन हो चुका है", rpP: "यह कोड असली है, पर यह **{N} बार** स्कैन हो चुका है।", rpLast: " आपसे पहले का स्कैन: {DATE}, {CITY} में।",
    rpA: "**नया और सील-बंद खरीदा है?** तो यह नकली हो सकता है। सील जाँचें और भरोसेमंद दुकान से ही खरीदें।",
    mrp: "एमआरपी", tax: "सभी टैक्स सहित", code: "आपके पैक का कोड", batch: "बैच नं.", mfg: "निर्माण", bb: "एक्सपायरी",
    pd: "प्रोडक्ट की जानकारी", sku: "SKU ID", hsn: "HSN कोड", reg: "रजिस्ट्रेशन नं.", nw: "शुद्ध वज़न", pt: "पैकिंग का प्रकार",
    who: "कौन बनाता है", man: "निर्माता", same: "{DOM} · यही वेबसाइट", mkt: "विपणनकर्ता", fac: "फ़ैक्ट्री", gst: "GSTIN", fssai: "FSSAI लाइसेंस",
    otp: "पैक पर", cau: "चेतावनी / फ़ूड मार्क", safe: "सुरक्षा सूचना", lbl: "प्रोडक्ट लेबल", lblS: "जैसा पैक पर छपा है", lf: "प्रोडक्ट लीफ़लेट", lfS: "उपयोग और रखरखाव",
    ys: "आपका स्कैन", sn: "स्कैन नं.", tm: "समय",
    eH: "हम इस कोड की जाँच नहीं कर सके", eP: "यह कोड निर्माता के रिकॉर्ड में नहीं है। हो सकता है प्रोडक्ट असली न हो।", eC: "कोड", eB: "फिर से कोशिश करें",
    eN: "कोड खराब या धुंधला था? अच्छी रोशनी में फिर से स्कैन करें। फिर भी न हो, तो प्रोडक्ट इस्तेमाल न करें और विक्रेता से संपर्क करें।",
    fH2: "कुछ गड़बड़ हो गई", fP2: "अभी जाँच पूरी नहीं हो सकी। कृपया थोड़ी देर में फिर से कोशिश करें।",
    another: "दूसरा पैक जाँचें", admin: "एडमिन साइन इन",
    geoNo: "आपका ब्राउज़र लोकेशन नहीं दे सकता। कृपया शहर और पिनकोड लिखें।", geoDenied: "लोकेशन की अनुमति नहीं मिली। कृपया शहर और पिनकोड लिखें।", geoFail: "लोकेशन नहीं मिली। कृपया शहर और पिनकोड लिखें।",
    otpFail: "कोड गलत है या उसकी समय-सीमा खत्म हो गई।",
  },
};

/** Fills {VARS} (as plain text, never HTML) and turns **text** into bold. */
function rich(s: string, vars: Record<string, string | number | null | undefined> = {}): ReactNode {
  const parts = s.split(/(\*\*[^*]+\*\*)/g);
  const fill = (x: string) => x.replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? "" : String(vars[k])));
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? <b key={i}>{fill(p.slice(2, -2))}</b> : <Fragment key={i}>{fill(p)}</Fragment>,
  );
}
const plain = (s: string, vars: Record<string, string | number | null | undefined> = {}) =>
  s.replace(/\*\*/g, "").replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? "" : String(vars[k])));

/* ---------- icons ---------- */
const P = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, viewBox: "0 0 24 24" };
const I = {
  up: <svg {...P}><path d="m18 15-6-6-6 6" /></svg>,
  lock: <svg {...P}><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>,
  shield: <svg {...P}><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></svg>,
  user: <svg {...P}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>,
  mail: <svg {...P}><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg>,
  pin: <svg {...P}><path d="M20 10c0 4.99-5.54 10.19-7.4 11.8a1 1 0 0 1-1.2 0C9.54 20.19 4 14.99 4 10a8 8 0 0 1 16 0" /><circle cx="12" cy="10" r="3" /></svg>,
  nav: <svg {...P}><polygon points="3 11 22 2 13 21 11 13 3 11" /></svg>,
  hash: <svg {...P}><path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" /></svg>,
  check: <svg {...P}><path d="M20 6 9 17l-5-5" /></svg>,
  cc: <svg {...P}><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></svg>,
  warn: <svg {...P}><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4M12 17h.01" /></svg>,
  x: <svg {...P}><path d="M18 6 6 18M6 6l12 12" /></svg>,
  info: <svg {...P}><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></svg>,
  bld: <svg {...P}><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" /></svg>,
  fac: <svg {...P}><path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" /></svg>,
  tag: <svg {...P}><path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z" /></svg>,
  qr: <svg {...P}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></svg>,
  dl: <svg {...P}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>,
  globe: <svg {...P}><circle cx="12" cy="12" r="10" /><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20" /></svg>,
  clock: <svg {...P}><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>,
};

const initials = (name?: string | null) =>
  (name || "")
    .replace(/\b(pvt|private|ltd|limited|llp|inc|co)\b\.?/gi, "")
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || "")
    .join("")
    .slice(0, 2)
    .toUpperCase() || "✓";
const shortName = (name?: string | null) =>
  (name || "").replace(/\s+(pvt\.?|private)?\s*(ltd\.?|limited|llp|inc\.?)\s*$/i, "").trim() || name || "";
const sameCompany = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
const isIphone = typeof navigator !== "undefined" && /iPhone|iPod/.test(navigator.userAgent);

function OtpBoxes({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || "");
  const setAt = (i: number, d: string) => {
    const arr = digits.slice();
    arr[i] = d;
    onChange(arr.join("").slice(0, 6));
  };
  return (
    <div className="otp">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          className={invalid ? "er" : undefined}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          // Mobile QC (14/12/2026): was maxLength={1}, which cut a code filled in by the phone's keyboard / autofill to its first digit.
          maxLength={i === 0 ? 6 : 1}
          value={d}
          aria-label={`Digit ${i + 1}`}
          onChange={(e) => {
            let v = e.target.value.replace(/\D/g, "");
            // Typing over a filled first box: keep only the new digit.
            if (v.length === 2 && d && (v[0] === d || v[1] === d)) v = v[0] === d ? v[1] : v[0];
            if (v.length > 1) {
              onChange(v.slice(0, 6));
              refs.current[Math.min(v.length, 5)]?.focus();
              return;
            }
            setAt(i, v);
            if (v && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
          }}
          onPaste={(e) => {
            const v = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (v) {
              e.preventDefault();
              onChange(v);
              refs.current[Math.min(v.length, 5)]?.focus();
            }
          }}
        />
      ))}
    </div>
  );
}

export default function PublicVerify() {
  const { serial } = useParams<{ serial: string }>();
  const [, setLocation] = useLocation();

  const [lang, setLang] = useState<Lang>(() => {
    try { return localStorage.getItem(LANG_KEY) === "hi" ? "hi" : "en"; } catch { return "en"; }
  });
  const t = (k: string) => T[lang][k] ?? T.en[k] ?? k;
  const changeLang = (l: Lang) => {
    setLang(l);
    try { localStorage.setItem(LANG_KEY, l); } catch { /* private mode */ }
  };

  const [data, setData] = useState<VerificationDetails | null>(null);
  const [initialCheck, setInitialCheck] = useState<{ alreadyScanned?: boolean; scanCount?: number; previousScan?: any } | null>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<Step>("boot");
  const [portal, setPortal] = useState<{ name: string; companyUrl?: string | null } | null>(null);

  // Form
  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);
  const [gpsDone, setGpsDone] = useState(false);
  const [enableCustomerScanOtp, setEnableCustomerScanOtp] = useState(true);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);

  const host = typeof window !== "undefined" ? window.location.hostname.replace(/^www\./, "") : "";

  // Check prior scan count on page open (unchanged)
  useEffect(() => {
    if (!serial) return;
    fetch(`/api/codes/check/${encodeURIComponent(serial)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) setInitialCheck(json);
      })
      .catch((err) => console.error("Initial check scan error:", err));
  }, [serial]);

  // OTP setting (unchanged)
  useEffect(() => {
    fetch("/api/system-config")
      .then((res) => (res.ok ? res.json() : null))
      .then((config) => {
        if (config && typeof config.enableCustomerScanOtp === "boolean") {
          setEnableCustomerScanOtp(config.enableCustomerScanOtp);
        }
      })
      .catch(() => {});
  }, []);

  // Is this page on a company's own domain? (existing public endpoint)
  useEffect(() => {
    let done = false;
    const finish = (p: { name: string; companyUrl?: string | null } | null) => {
      if (done) return;
      done = true;
      setPortal(p);
      setStep(p ? "url" : "form");
    };
    const timer = setTimeout(() => finish(null), 2500);
    fetch(`/api/companies/public/by-domain?domain=${encodeURIComponent(window.location.hostname)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((c) => finish(c && c.name ? { name: c.name, companyUrl: c.companyUrl } : null))
      .catch(() => finish(null))
      .finally(() => clearTimeout(timer));
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const brand = portal?.name || data?.companyName || null;
  const brandShort = brand ? shortName(brand) : "";
  const codeTail = (data?.serialNumber || data?.ssccCode || serial || "").slice(-6).toUpperCase();
  const onBrandDomain = !!portal && (!data?.companyName || sameCompany(portal.name, data.companyName));

  const handleSendOtp = async () => {
    if (!email.trim() || !/\S+@\S+\.\S+/.test(email.trim())) {
      setErrs((e) => ({ ...e, email: t("emE") }));
      return;
    }
    setIsSendingOtp(true);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to send OTP email.");
      }
      setOtpSent(true);
      setErrs((e) => ({ ...e, email: "" }));
    } catch (err: any) {
      toast.error(err.message || "Failed to send OTP email");
    } finally {
      setIsSendingOtp(false);
    }
  };

  // GPS → city + pincode (same browser + OpenStreetMap lookup as before)
  const fetchLocationAutomatically = () => {
    if (!navigator.geolocation) {
      toast.error(t("geoNo"));
      return;
    }
    setIsFetchingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 6000);
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`,
            { signal: controller.signal, headers: { "User-Agent": "TraclyTag-App" } },
          );
          clearTimeout(timeoutId);
          if (!response.ok) throw new Error("Geocoding failed");
          const geo = await response.json();
          const a = geo.address || {};
          const c = a.city || a.town || a.village || a.municipality || a.county || a.state_district || "";
          const pc = String(a.postcode || "").replace(/\D/g, "").slice(0, 6);
          if (c) setCity(c);
          if (pc) setPincode(pc);
          if (c || pc) {
            setGpsDone(true);
            setErrs((e) => ({ ...e, loc: "" }));
          } else {
            toast.error(t("geoFail"));
          }
        } catch {
          toast.error(t("geoFail"));
        } finally {
          setIsFetchingLocation(false);
        }
      },
      (error) => {
        setIsFetchingLocation(false);
        toast.error(error.code === error.PERMISSION_DENIED ? t("geoDenied") : t("geoFail"));
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleVerify = async () => {
    if (!serial || loading) return;

    const cleanMobile = mobileNumber.replace(/\D/g, "");
    const emailTrim = email.trim();
    const needOtp = enableCustomerScanOtp && !!emailTrim;
    const e: Record<string, string> = {};
    if (!fullName.trim()) e.name = t("nmE");
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) e.mobile = t("mbE");
    if (emailTrim && !/\S+@\S+\.\S+/.test(emailTrim)) e.email = t("emE");
    if (needOtp && !/^\d{6}$/.test(otp)) e.otp = t("ecE");
    if (!city.trim() || !/^\d{6}$/.test(pincode)) e.loc = t("locE");
    setErrs(e);
    if (Object.keys(e).length) return;

    setLoading(true);

    // Verify OTP only when an email was given (owner: email optional)
    if (needOtp) {
      try {
        const otpRes = await fetch("/api/auth/verify-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: emailTrim, otp: otp.trim() }),
        });
        const otpData = await otpRes.json();
        if (!otpRes.ok) {
          throw new Error(otpData.error || t("otpFail"));
        }
      } catch (err: any) {
        setErrs({ otp: err.message || t("otpFail") });
        setLoading(false);
        return;
      }
    }

    const params = new URLSearchParams({
      customerName: fullName.trim(),
      mobileNumber: cleanMobile,
      // City first, then pincode: the server reads the city from this text (see UI-REDESIGN.md §4)
      zipCode: `${city.trim()}, ${pincode}`,
    });
    if (emailTrim) params.set("email", emailTrim);

    const started = Date.now();
    const wait = () => new Promise((r) => setTimeout(r, Math.max(0, MIN_CHECK_MS - (Date.now() - started))));
    try {
      const res = await fetch(`/api/codes/public/${encodeURIComponent(serial)}?${params.toString()}`);
      if (!res.ok) {
        await wait();
        setStep(res.status === 404 ? "notfound" : "failed");
        return;
      }
      const json = await res.json();
      await wait();
      setData(json);
      setCheckedAt(new Date());
      setStep("result");
    } catch {
      await wait();
      setStep("failed");
    } finally {
      setLoading(false);
    }
  };

  const fmtMonth = (d: string | null | undefined) => {
    if (!d) return null;
    try { return format(new Date(d), "MMM yyyy"); } catch { return d; }
  };
  const lastScanText = (ps: any, key: "fWLast" | "rpLast") =>
    // Final QC: "2 Dec 2026, 12:30" instead of "2026-12-02, 12:30" (stored value unchanged).
    ps?.scanDate ? plain(t(key), { DATE: [dayLabel(ps.scanDate), ps.scanTime].filter(Boolean).join(", "), CITY: ps.city || "—" }) : "";

  /* ---------- shared parts ---------- */
  const header = (
    <>
      <header className="hd">
        <div className="co">
          {brand ? (
            <>
              <span className="mk">{initials(brand)}</span>
              <div><b>{brandShort}</b><small>{t("off")}</small></div>
            </>
          ) : (
            <>
              <img className="brand-logo" src="/ariontra-logo.png" alt="ARIONTRA" />
            </>
          )}
        </div>
        <div className="lng" role="group" aria-label="Language">
          <button type="button" className={lang === "en" ? "on" : ""} onClick={() => changeLang("en")}>English</button>
          <button type="button" lang="hi" className={lang === "hi" ? "on" : ""} onClick={() => changeLang("hi")}>हिंदी</button>
        </div>
      </header>
      {onBrandDomain ? (
        <div className="dm ok">{I.globe}<div>{rich(t("onDom"), { DOM: host, CO: portal!.name })}</div><span className="tk">{I.cc}</span></div>
      ) : (
        <div className="dm">{I.shield}<div>{brand ? rich(t("noDom"), { CO: brand }) : t("noDom0")}</div></div>
      )}
    </>
  );
  const steps = (n: number) => (
    <div className="stp">
      {[t("s1"), t("s2"), t("s3")].map((s, i) => (
        <Fragment key={i}>
          {i > 0 && <em />}
          <i data-n={i + 1} className={i < n ? "dn" : i === n ? "on" : ""}>{s}</i>
        </Fragment>
      ))}
    </div>
  );
  const foot = (ref?: string | number) => (
    <div className="ft">
      {t("svc")}
      <img src="/ariontra-logo.png" alt="ARIONTRA" />
      {ref != null && <small>Ref {ref}</small>}
      {SHOW_ADMIN_LINKS && (
        <div style={{ marginTop: 8 }}>
          <button type="button" className="lnk3" onClick={() => setLocation("/login")}>{t("admin")}</button>
        </div>
      )}
    </div>
  );
  const arrow = !isIphone ? <div className="cv-arrow" aria-hidden="true">{I.up}</div> : null;
  const row = (label: string, value: ReactNode, mono?: boolean) =>
    value == null || value === "" ? null : (
      <div className="rw"><span>{label}</span><b className={mono ? "mo" : undefined}>{value}</b></div>
    );

  /* ---------- screens ---------- */
  let body: ReactNode = null;

  if (step === "boot") {
    body = <div className="cv-boot"><span /></div>;
  } else if (loading) {
    body = (
      <main>
        {onBrandDomain && arrow}
        <div className="ck">
          {steps(2)}
          <div className="sp">
            <svg viewBox="0 0 92 92"><circle cx="46" cy="46" r="42" fill="none" stroke="#E8E6E0" strokeWidth="4" /><path d="M46 4a42 42 0 0 1 42 42" fill="none" stroke="#12161F" strokeWidth="4" strokeLinecap="round" /></svg>
            <span className="mk">{initials(brand)}</span>
          </div>
          <h1 className="t">{t("lH")}</h1>
          <p className="s">{onBrandDomain ? <>{t("lP")} <b style={{ color: "var(--ink)" }}>{host}</b></> : t("lP0")}</p>
          <div className="ls">
            <span className="a1">{I.cc}{onBrandDomain ? plain(t("l1"), { DOM: host }) : t("l1b")}</span>
            <span className="a2">{I.cc}{t("l2")}</span>
            <span className="a3">{I.cc}{t("l3")}</span>
            <span className="a4">{I.cc}{t("l4")}</span>
          </div>
        </div>
      </main>
    );
  } else if (step === "url" && portal) {
    body = (
      <>
        <main>
          {arrow}
          <div className="uc">
            {steps(0)}
            <div className="ico fu">{I.globe}</div>
            <h1 className="t fu d1">{t("uH")}</h1>
            <p className="s fu d2">{t("uP")}</p>
            <div className="addr fu d3">{I.lock}<b>{host}</b></div>
            <div className="cmp fu d4">{I.info}<div>{rich(t("uM"))}</div></div>
            {foot()}
          </div>
        </main>
        <div className="cta">
          <button type="button" className="bt" onClick={() => setStep("form")}>{I.check}<span>{plain(t("uY"), { DOM: host })}</span></button>
          <button type="button" className="bt2" onClick={() => setStep("bad")}>{t("uN")}</button>
        </div>
      </>
    );
  } else if (step === "bad" && portal) {
    body = (
      <main>
        <div className="er">
          <div className="ei2 fu">{I.warn}</div>
          <h2 className="fu d1">{t("bH")}</h2>
          <p className="fu d2">{rich(t("bP"), { CO: portal.name, DOM: host })}</p>
          <button type="button" className="bt2 fu d3" onClick={() => setStep("url")}>{t("bB")}</button>
          <div className="adv fu d4">{I.info}<div>{rich(t("bN"), { DOM: host })}</div></div>
        </div>
      </main>
    );
  } else if (step === "form" || step === "url" || step === "bad") {
    const showOtp = enableCustomerScanOtp && !!email.trim();
    const ic = initialCheck;
    body = (
      <>
        <main>
          {steps(1)}
          <h1 className="t fu">{brand ? plain(t("fH"), { CS: brandShort }) : t("fH0")}</h1>
          <p className="s fu d1">{t("fP")} <b style={{ fontFamily: "var(--mono)", color: "var(--ink)" }}>…{codeTail}</b></p>
          <div style={{ height: 18 }} />
          {ic?.alreadyScanned && (
            <div className="wn fu d2">
              {I.warn}
              <div>{rich(t("fW"), { N: ic.scanCount, TIMES: ic.scanCount === 1 ? "time" : "times" })}{lastScanText(ic.previousScan, "fWLast")}{t("fWEnd")}</div>
            </div>
          )}
          <div className="card fm fu d2">
            <div className="f">
              <label htmlFor="cv-name">{t("nm")}</label>
              <div className={errs.name ? "in er" : "in"}>{I.user}<input id="cv-name" placeholder={t("nmP")} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
              {errs.name && <div className="ferr">{errs.name}</div>}
            </div>
            <div className="f">
              <label htmlFor="cv-mob">{t("mb")}</label>
              <div className={errs.mobile ? "in er" : "in"}>
                <span className="pre">+91</span>
                <input id="cv-mob" placeholder={t("mbP")} inputMode="numeric" maxLength={10} autoComplete="tel-national" value={mobileNumber} onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, "").slice(0, 10))} />
              </div>
              {errs.mobile && <div className="ferr">{errs.mobile}</div>}
            </div>
            <div className="f">
              <label htmlFor="cv-email">{t("em")} <em>{t("opt")}</em></label>
              <div className={errs.email ? "in er" : "in"}>
                {I.mail}
                <input id="cv-email" placeholder="you@example.com" inputMode="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); if (otpSent) { setOtpSent(false); setOtp(""); } }} />
                {/* Mobile QC (14/12/2026): "Send code" sat inside the field and hid the end of the email; it now sits under the field (same button, same action). */}
              </div>
              {showOtp ? (
                <div className="oh">
                  {errs.email ? (
                    <div className="ferr">{errs.email}</div>
                  ) : (
                    <div className={otpSent ? "h ok" : "h"}>{otpSent ? plain(t("sent"), { X: email.trim() }) : t("willSend")}</div>
                  )}
                  <button type="button" className="ob" onClick={handleSendOtp} disabled={isSendingOtp}>
                    {isSendingOtp ? "…" : otpSent ? t("rsn") : t("snd")}
                  </button>
                </div>
              ) : errs.email ? (
                <div className="ferr">{errs.email}</div>
              ) : null}
            </div>
            {showOtp && otpSent && (
              <div className="f">
                <label>{t("ec")}</label>
                <OtpBoxes value={otp} onChange={setOtp} invalid={!!errs.otp} />
                {errs.otp && <div className="ferr">{errs.otp}</div>}
              </div>
            )}
            {showOtp && !otpSent && errs.otp && <div className="ferr" style={{ marginTop: -8, marginBottom: 12 }}>{errs.otp}</div>}
            <div className="f" style={{ marginBottom: 10 }}>
              <label>{t("loc")}</label>
              <button type="button" className={gpsDone ? "gps dn" : "gps"} onClick={fetchLocationAutomatically} disabled={isFetchingLocation}>
                {isFetchingLocation ? <>{I.nav}{t("gpsWait")}</> : gpsDone ? <>{I.check}{t("gpsOk")}</> : <>{I.nav}{t("gps")}</>}
              </button>
              <div className="r2">
                <div className={errs.loc ? "in er" : "in"}>{I.pin}<input aria-label={t("city")} placeholder={t("city")} autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} /></div>
                <div className={errs.loc ? "in er" : "in"}>{I.hash}<input aria-label={t("pin")} placeholder={t("pin")} inputMode="numeric" maxLength={6} autoComplete="postal-code" value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))} /></div>
              </div>
              {errs.loc ? <div className="ferr">{errs.loc}</div> : <div className="h">{t("locH")}</div>}
            </div>
          </div>
          <p className="nt fu d3">{I.lock}<span>{brand ? rich(t("priv"), { CO: brand }) : t("priv0")}</span></p>
          {foot()}
        </main>
        <div className="cta">
          <button type="button" className="bt" onClick={handleVerify} disabled={loading}>{I.shield}{t("go")}</button>
        </div>
      </>
    );
  } else if (step === "result" && data) {
    const rep = !!data.alreadyScanned;
    const co = data.companyName;
    const weight = data.weightValue ? `${data.weightValue} ${data.weightUnit || ""}`.trim() : null;
    const factory = data.factoryLocationName || data.locationName;
    const factoryAddr = [data.factoryAddress, data.factoryCity, data.factoryState].filter(Boolean).join(", ");
    const hasPack = data.cautionLogoUrl || data.antidote || data.labelPdfUrl || data.leafletPdfUrl;
    const website = data.companyUrl ? data.companyUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "") : null;
    body = (
      <main>
        <div className={`rs ${rep ? "rp" : "ok"} fu`}>
          <div className="seal">
            <svg viewBox="0 0 84 84">
              <circle className="bg" cx="42" cy="42" r="38" />
              <circle className="ring" cx="42" cy="42" r="38" transform="rotate(-90 42 42)" />
              {rep ? <path className="ck2" d="M42 27v19M42 56h.01" /> : <path className="ck2" d="M29 43l9 9 18-19" />}
            </svg>
          </div>
          <h2>{rep ? t("rpH") : t("okH")}</h2>
          <p>
            {rep
              ? <>{rich(t("rpP"), { N: data.scanCount, TIMES: data.scanCount === 1 ? "time" : "times" })}{lastScanText(data.previousScan, "rpLast")}</>
              : co ? rich(t("okP"), { CO: co }) : t("okP0")}
          </p>
          <div className="chips">
            {onBrandDomain && <span className="chip g">{I.lock}{host}</span>}
            {checkedAt && <span className="chip">{I.clock}{format(checkedAt, "d MMM yyyy, HH:mm")}</span>}
          </div>
        </div>
        {rep && <div className="adv fu d1">{I.info}<div>{rich(t("rpA"))}</div></div>}

        <div className="card pp fu d2">
          <div className="pp-h">
            <span className={data.productLogoUrl ? "mk m img" : "mk m"}>
              {data.productLogoUrl ? <img src={data.productLogoUrl} alt="" /> : initials(co || data.productName)}
            </span>
            <div>
              <h3>{data.productName}</h3>
              {data.sapDescription && <p>{data.sapDescription}</p>}
              {(weight || data.unit) && (
                <div className="pills">{weight && <span className="pl">{weight}</span>}{data.unit && <span className="pl">{data.unit}</span>}</div>
              )}
            </div>
          </div>
          {data.mrp != null && (
            <div className="mrp"><span>{t("mrp")}</span><div><b>₹{Number(data.mrp).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b><small>{t("tax")}</small></div></div>
          )}
          <div className="cert">
            <div className="cl">{t("code")}</div>
            <div className="cv">{I.qr}…{codeTail}</div>
            <div className="cg">
              {data.batchNumber && <div className="full"><span>{t("batch")}</span><b className="mo">{data.batchNumber}</b></div>}
              {data.mfgDate && <div><span>{t("mfg")}</span><b>{fmtMonth(data.mfgDate)}</b></div>}
              {data.expiryDate && <div><span>{t("bb")}</span><b>{fmtMonth(data.expiryDate)}</b></div>}
            </div>
          </div>
          {(data.skuId || data.hsnCode || data.registrationNo || weight || data.unit) && (
            <div className="sc">
              <h4>{t("pd")}</h4>
              {row(t("sku"), data.skuId, true)}
              {row(t("hsn"), data.hsnCode, true)}
              {row(t("reg"), data.registrationNo, true)}
              {row(t("nw"), weight)}
              {row(t("pt"), data.unit)}
            </div>
          )}
          <div className="sc">
            <h4>{t("who")}</h4>
            {co && (
              <div className="ent">
                <span className="ei">{I.bld}</span>
                <div>
                  <div className="rl">{t("man")}</div>
                  <b>{co}</b>
                  {data.companyAddress && <span>{data.companyAddress}</span>}
                  {onBrandDomain && sameCompany(portal?.name, co) ? (
                    <span className="web">{I.cc}{plain(t("same"), { DOM: host })}</span>
                  ) : website ? (
                    <span className="web n">{I.globe}{website}</span>
                  ) : null}
                </div>
              </div>
            )}
            {data.marketedBy && (
              <div className="ent"><span className="ei">{I.tag}</span><div><div className="rl">{t("mkt")}</div><b>{data.marketedBy}</b></div></div>
            )}
            {factory && (
              <div className="ent"><span className="ei">{I.fac}</span><div><div className="rl">{t("fac")}</div><b>{factory}</b>{factoryAddr && <span>{factoryAddr}</span>}</div></div>
            )}
            {row(t("gst"), data.companyGstin, true)}
            {row(t("fssai"), data.companyFssai, true)}
          </div>
          {hasPack && (
            <div className="sc">
              <h4>{t("otp")}</h4>
              {data.cautionLogoUrl && (
                <div className="ons"><img className="cau-img" src={data.cautionLogoUrl} alt="" /><div><b>{t("cau")}</b></div></div>
              )}
              {data.antidote && <div className="sft"><b>{t("safe")}</b>{data.antidote}</div>}
              {(data.labelPdfUrl || data.leafletPdfUrl) && (
                <div className="docs">
                  {data.labelPdfUrl && (
                    <a className="doc" href={data.labelPdfUrl} target="_blank" rel="noopener noreferrer"><span className="di">PDF</span><span><b>{t("lbl")}</b><small>{t("lblS")}</small></span>{I.dl}</a>
                  )}
                  {data.leafletPdfUrl && (
                    <a className="doc" href={data.leafletPdfUrl} target="_blank" rel="noopener noreferrer"><span className="di">PDF</span><span><b>{t("lf")}</b><small>{t("lfS")}</small></span>{I.dl}</a>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="sc">
            <h4>{t("ys")}</h4>
            <div className="ys">
              <div><span>{t("sn")}</span><b>{data.scanCount ?? 1}</b></div>
              <div><span>{t("city")}</span><b>{city || "—"}</b></div>
              <div><span>{t("tm")}</span><b>{checkedAt ? format(checkedAt, "HH:mm") : "—"}</b></div>
            </div>
          </div>
        </div>
        {SHOW_VERIFY_ANOTHER && (
          <button type="button" className="bt2" style={{ marginTop: 14 }} onClick={() => setStep("form")}>{t("another")}</button>
        )}
        {foot(data.id)}
      </main>
    );
  } else {
    const nf = step === "notfound";
    body = (
      <main>
        <div className="er">
          <div className="ei2 fu">{nf ? I.x : I.warn}</div>
          <h2 className="fu d1">{nf ? t("eH") : t("fH2")}</h2>
          <p className="fu d2">{nf ? t("eP") : t("fP2")}</p>
          <code className="fu d3">{t("eC")} …{codeTail}</code>
          <button type="button" className="bt2 fu d3" onClick={() => setStep("form")}>{t("eB")}</button>
          {nf && <div className="adv fu d4">{I.info}<div>{t("eN")}</div></div>}
        </div>
        {foot()}
      </main>
    );
  }

  return (
    <div className="ari-cv-bg">
      <div className={lang === "hi" ? "ari-cv hi" : "ari-cv"} lang={lang}>
        {header}
        {body}
      </div>
    </div>
  );
}
