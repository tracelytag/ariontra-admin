/**
 * Makes sample company requests on a LOCAL backend (owner, 17/12/2026: "10-15 requests to test the Requests tab").
 *
 * It does NOT write to the database itself: it calls the running API exactly like the sign-up page does
 * (POST /api/auth/register, then POST /api/pkg/my/request with the package choice), so each request is a real
 * sign-up: company + its Admin user + pending package request + history row.
 *
 * Use only on your own computer / a test database, never on the live server.
 * The backend must run with RATE_LIMITS=off (the sign-up limit is 5 an hour per network).
 *
 *   node artifacts/api-server/pkg-test/make-requests.mjs            (12 requests on http://localhost:3000)
 *   node artifacts/api-server/pkg-test/make-requests.mjs 15         (15 requests)
 *   API_URL=http://localhost:3100 node artifacts/api-server/pkg-test/make-requests.mjs
 *
 * Companies are named "<name> (demo NN)" and users "demo_req_<run>_<NN>" with password "Demo@1234",
 * so they are easy to find and reject or remove later. Running it again makes new ones (new run id).
 */
const API = (process.env.API_URL || "http://localhost:3000").replace(/\/$/, "");
const COUNT = Math.min(30, Math.max(1, Number(process.argv[2]) || 12));
if (!/localhost|127\.0\.0\.1/.test(API) && process.env.ALLOW_REMOTE !== "yes") {
  console.error(`Refusing: ${API} is not localhost. This script is for your own computer only.`);
  process.exit(1);
}

const NAMES = [
  ["Shree Ganesh Pharma Pvt Ltd", "Mumbai", "27", "Rakesh Shah"], ["Kaveri Ayurveda LLP", "Bengaluru", "29", "Lakshmi Rao"],
  ["Narmada Foods Pvt Ltd", "Ahmedabad", "24", "Hiren Patel"], ["Himalaya Agro Chem Ltd", "Dehradun", "05", "Ankit Negi"],
  ["Sahyadri Life Sciences", "Pune", "27", "Sneha Kulkarni"], ["Ganga Spices Co", "Kanpur", "09", "Vivek Mishra"],
  ["Coromandel Beverages Pvt Ltd", "Chennai", "33", "Karthik Raman"], ["Deccan Nutraceuticals", "Hyderabad", "36", "Farhan Ali"],
  ["Malwa Seeds Pvt Ltd", "Indore", "23", "Pooja Jain"], ["Konark Cosmetics LLP", "Bhubaneswar", "21", "Subhash Das"],
  ["Thar Herbal Products", "Jodhpur", "08", "Mahesh Rathore"], ["Brahmaputra Tea Estates", "Guwahati", "18", "Rituparna Bora"],
  ["Malabar Coconut Products", "Kochi", "32", "Anoop Menon"], ["Punjab Dairy Fresh Pvt Ltd", "Ludhiana", "03", "Gurpreet Singh"],
  ["Hooghly Chemicals Ltd", "Kolkata", "19", "Arijit Sen"], ["Sabarmati Textiles Pvt Ltd", "Surat", "24", "Nikita Desai"],
  ["Vindhya Pharma Labs", "Bhopal", "23", "Rohit Tiwari"], ["Kanchi Silk Weavers", "Kanchipuram", "33", "Meena Sundaram"],
  ["Goa Cashew Exports", "Panaji", "30", "Rui Fernandes"], ["Chambal Fertilisers Demo", "Kota", "08", "Ajay Meena"],
];

// A GSTIN that passes the real check (state code + PAN + entity + Z + check character).
const C36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
function gstin(state, n) {
  const L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const pan = `${L[n % 26]}${L[(n * 7) % 26]}${L[(n * 11) % 26]}C${L[(n * 3) % 26]}${String(1000 + ((n * 137) % 9000)).slice(0, 4)}${L[(n * 5) % 26]}`;
  const first14 = `${state}${pan}1Z`;
  let sum = 0;
  for (let i = 0; i < 14; i++) { const v = C36.indexOf(first14[i]) * ((i % 2) + 1); sum += Math.floor(v / 36) + (v % 36); }
  return first14 + C36[(36 - (sum % 36)) % 36];
}

async function call(path, body, cookie) {
  const res = await fetch(`${API}${path}`, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  const cookies = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  return { ok: res.ok, status: res.status, data, cookies };
}

const pk = await call("/api/pkg/public/signup-packages").catch(() => null);
if (!pk || !pk.ok || !Array.isArray(pk.data) || !pk.data.length) {
  console.error(`Could not read the sign-up packages from ${API}. Is the backend running?`);
  process.exit(1);
}
const packages = pk.data;
const run = Date.now().toString(36).slice(-4);
console.log(`Making ${COUNT} requests on ${API} (packages: ${packages.map((p) => p.name).join(", ")})`);

let made = 0;
for (let i = 0; i < COUNT; i++) {
  const [base, city, state, person] = NAMES[i % NAMES.length];
  const nn = String(i + 1).padStart(2, "0");
  const username = `demo_req_${run}_${nn}`;
  const slug = base.toLowerCase().replace(/[^a-z]+/g, "").slice(0, 14);
  const reg = await call("/api/auth/register", {
    username, email: `${username}@example.com`, password: "Demo@1234", phone: `98${String(10000000 + i * 1234567).slice(0, 8)}`,
    companyName: `${base} (demo ${nn})`, companyEmail: `info.${run}${nn}@${slug}.example.com`, companyWebsiteUrl: `www.${slug}.example.com`,
  });
  if (!reg.ok) {
    console.log(`  ${nn} sign-up failed (${reg.status}): ${reg.data?.error ?? reg.data}`);
    if (reg.status === 429) { console.log("  Start the backend with RATE_LIMITS=off and run again."); break; }
    continue;
  }
  const pkg = packages[i % packages.length];
  const rq = await call("/api/pkg/my/request", {
    templateId: pkg.id, fullName: person, gstin: gstin(state, i + 3), address: `Plot ${10 + i}, Industrial Area, ${city}`, website: `www.${slug}.example.com`,
  }, reg.cookies);
  if (!rq.ok) { console.log(`  ${nn} package request failed (${rq.status}): ${rq.data?.error ?? rq.data}`); continue; }
  made++;
  console.log(`  ${nn} ${base} (demo ${nn}) → asked for ${pkg.name}`);
}
console.log(`Done: ${made} of ${COUNT} requests made. Open Packages → Requests. Logins: demo_req_${run}_NN / Demo@1234 (blocked until approved).`);
