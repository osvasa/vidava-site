// The sign up always goes as the anon role, even in a browser that still holds an old supabase-js session of this site (the old page had a log in).
// Run: NODE_PATH=<folder with node_modules/@supabase/supabase-js> node tests/session-role.test.js
// Uses the REAL supabase-js file (not a fake) and intercepts the network, so the Authorization header of the insert is the real one.
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const home = require("../home.js");
const ROOT = path.join(__dirname, "..");
const LIB = process.env.SUPABASE_UMD || require.resolve("@supabase/supabase-js/dist/umd/supabase.js");
const ANON = fs.readFileSync(path.join(ROOT, "home.js"), "utf8").match(/SUPA_KEY = "([^"]+)"/)[1];
const REF = "payjfhkpnsmyawugymfl";
const KEY = "sb-" + REF + "-auth-token";
let bad = 0;
function ok(name, cond, extra) { if (cond) console.log("ok   " + name); else { bad++; console.log("FAIL " + name + (extra !== undefined ? "  " + JSON.stringify(extra) : "")); } }
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
function session(expiresAt) {
  const jwt = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ iss: "supabase", ref: REF, role: "authenticated", sub: "11111111-1111-1111-1111-111111111111", aud: "authenticated", exp: expiresAt }) + ".sig";
  return { access_token: jwt, refresh_token: "stored-refresh-token", expires_in: 3600, expires_at: expiresAt, token_type: "bearer", user: { id: "11111111-1111-1111-1111-111111111111", aud: "authenticated", role: "authenticated", email: "someone@example.com" } };
}
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };

(async () => {
  const server = http.createServer((q, r) => {
    let u = q.url.split("?")[0]; if (u === "/") u = "/index.html";
    const f = path.join(ROOT, u);
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  const now = Math.floor(Date.now() / 1000);

  async function run(label, stored) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    if (stored) await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, JSON.stringify(stored)]);
    const p = await ctx.newPage();
    const seen = [];
    await p.route("**/supabase.min.js", r => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(LIB, "utf8") }));
    await p.route("https://" + REF + ".supabase.co/**", r => {
      const q = r.request(); seen.push({ method: q.method(), url: q.url(), auth: q.headers()["authorization"] || null, prefer: q.headers()["prefer"] || null });
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
      if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
      if (q.url().includes("/auth/v1/token")) return r.fulfill({ status: 400, headers: cors, contentType: "application/json", body: JSON.stringify({ error: "invalid_grant", error_description: "refresh token not found" }) });
      return r.fulfill({ status: 201, headers: cors, contentType: "application/json", body: "" });
    });
    await p.goto(base + "/"); await p.waitForSelector("#join-email");
    await p.fill("#join-email", "session@example.com"); await p.click("#join-form .btn");
    await p.waitForSelector("#join-done:not([hidden])", { timeout: 4000 }).catch(() => {});
    const done = await p.isVisible("#join-done");
    const after = await p.evaluate(k => localStorage.getItem(k), KEY);
    await ctx.close();
    return { label, seen, done, after };
  }

  const insertOf = r => r.seen.find(x => x.method === "POST" && x.url.includes("/rest/v1/mobile_waitlist"));
  const cases = [
    ["no stored session", null],
    ["a stored session that has not expired", session(now + 3600)],
    ["a stored session that has expired (it would be refreshed)", session(now - 3600)]
  ];
  for (const [label, stored] of cases) {
    const r = await run(label, stored), ins = insertOf(r);
    ok(label + ": the insert is sent, once", !!ins && r.seen.filter(x => x.method === "POST" && x.url.includes("/rest/v1/")).length === 1, r.seen);
    ok(label + ": the insert goes as anon (Authorization is the anon key, not a stored token)", !!ins && ins.auth === "Bearer " + ANON, ins && ins.auth && ins.auth.slice(0, 60));
    ok(label + ": the insert does not ask for the row back (no return=representation)", !!ins && !/return=representation/.test(ins.prefer || ""), ins && ins.prefer);
    ok(label + ": no call to the auth service (nothing refreshed)", !r.seen.some(x => x.url.includes("/auth/v1/")), r.seen.map(x => x.url));
    ok(label + ": the stored session is left exactly as it was (not read into the client, not removed, not rewritten)", r.after === (stored ? JSON.stringify(stored) : null), r.after && r.after.slice(0, 80));
    ok(label + ": the page shows the received line", r.done);
  }
  await browser.close(); server.close();
  console.log(bad ? bad + " FAILED" : "all passed");
  process.exit(bad ? 1 : 0);
})();
