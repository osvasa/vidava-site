// The new home page: the words, the two states, the email checks, the store table, the sizes, no layout fault from 320 to 1920.
// Run: node tests/home-page.test.js   (needs Playwright with Chromium; no network: the Supabase script is replaced by a fake)
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const home = require("../home.js");

const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };
let bad = 0;
function ok(name, cond, extra) { if (cond) console.log("ok   " + name); else { bad++; console.log("FAIL " + name + (extra !== undefined ? "  " + JSON.stringify(extra) : "")); } }

// The fake client: records every insert, answers as told by the test.
const FAKE = `
window.__calls = [];
window.__answer = { error: null };
window.__selectCalled = false;
window.supabase = { createClient: function () { return { from: function (t) { return { insert: function (rows) {
  window.__calls.push({ table: t, rows: rows });
  var a = window.__queue && window.__queue.length ? window.__queue.shift() : window.__answer;
  var p = a.reject ? Promise.reject(new Error("offline")) : Promise.resolve({ data: null, error: a.error });
  // The real database refuses an insert that asks for the row back when anon has no select policy.
  p.select = function () { window.__selectCalled = true; return Promise.resolve({ data: null, error: { code: "42501", message: "new row violates row-level security policy" } }); };
  return p;
} }; } }; } };`;

const SENTENCE = "VIDAVA is the AI wallet. It selects which of your cards to pay with. It analyzes rewards, interest, perks and balances, so you pay less and earn more.";
const DONE = "Request received. Your invitation will arrive by email.";
const AGAIN = "You already requested access. Your invitation will arrive by email.";

(async () => {
  // 1. The store table is empty, and a filled one would work.
  ok("store table is empty", Object.keys(home.STORE_LINKS).length === 0);
  const CH = "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120 Safari/537.36";
  const SA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";
  ok("no browser gets a store link today", [CH, SA, "Firefox/120", "Edg/120", ""].every(u => home.storeLinkFor(u, 0) === null && home.storeLinkFor(u, 5) === null));
  ok("browser families (the full list of real user agents is in tests/detector.test.js)", home.detectBrowser(CH, 0) === "chrome" && home.detectBrowser(SA, 5) === "ios" && home.detectBrowser("Mozilla/5.0 (Windows NT 10.0; rv:120.0) Gecko/20100101 Firefox/120.0", 0) === "firefox");
  home.STORE_LINKS.chrome = "https://example.test/x";
  ok("a filled entry gives that browser its link", home.storeLinkFor(CH) === "https://example.test/x" && home.storeLinkFor(SA) === null);
  delete home.STORE_LINKS.chrome;

  // 2. The email check.
  ok("valid emails pass", ["a@b.co", " a.b+c@d.example.com ", "Me.Name+Tag@Example.COM", "a.b.c@gmail.com", "a_b-c+d@sub.example.org"].every(home.isValidEmail));
  ok("empty and malformed emails fail", ["", "   ", "a", "a@b", "@b.co", "a@@b.co", "a b@c.co", null, "a..b@gmail.com", ".a@b.co", "a.@b.co", "a@b..co", "a@.b.co", "a@b.co.", "a@-b.co", "a@b.c", "a@b.co-"].every(v => !home.isValidEmail(v)), ["", "   ", "a", "a@b", "@b.co", "a@@b.co", "a b@c.co", null, "a..b@gmail.com", ".a@b.co", "a.@b.co", "a@b..co", "a@.b.co", "a@b.co.", "a@-b.co", "a@b.c", "a@b.co-"].filter(home.isValidEmail));

  // 3. The source no longer carries what was removed.
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  for (const w of ["Log in", "Free Install", "Coming soon", "Enjoy the Benefits", "waitlist-overlay", "login-overlay", "chart.js", "Notify me"])
    ok("index.html has no '" + w + "'", !html.includes(w));

  const server = http.createServer((q, r) => {
    let u = q.url.split("?")[0]; if (u === "/") u = "/index.html";
    let f = path.join(ROOT, u);
    if (!fs.existsSync(f) && fs.existsSync(f + ".html")) f += ".html";
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();

  async function open(w, h, ua) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(ua ? { userAgent: ua } : {}), ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
    const p = await ctx.newPage();
    await p.route("**/supabase.min.js", r => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await p.goto(base + "/");
    await p.waitForSelector("#join-email");
    return { p, ctx };
  }

  // 4. The words and the look, computer and phone.
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const { p, ctx } = await open(w, h);
    const t = await p.evaluate(() => ({
      h1: document.querySelector("h1").textContent,
      lede: document.querySelector(".lede").textContent.replace(/\s+/g, " ").trim(),
      wm: (() => { const i = document.querySelector(".lede .wm"); return i && { alt: i.alt, src: i.getAttribute("src") }; })(),
      bold: [...document.querySelectorAll(".lede b")].map(b => b.textContent),
      ledeColor: getComputedStyle(document.querySelector(".lede")).color,
      ledeWrap: getComputedStyle(document.querySelector(".lede")).textWrap,
      ledeWrapBalance: CSS.supports("text-wrap", "balance"),
      boldColor: getComputedStyle(document.querySelector(".lede b")).color,
      gif: document.querySelector(".gif").getAttribute("src"),
      ph: document.querySelector("#join-email").placeholder,
      inBg: getComputedStyle(document.querySelector("#join-email")).backgroundColor,
      inBorder: getComputedStyle(document.querySelector("#join-email")).borderTopColor,
      inRadius: parseFloat(getComputedStyle(document.querySelector("#join-email")).borderTopLeftRadius), inH: document.querySelector("#join-email").getBoundingClientRect().height, aria: document.querySelector("#join-email").getAttribute("aria-label"),
      btn: document.querySelector("#join-form .btn").textContent,
      btnBg: getComputedStyle(document.querySelector("#join-form .btn")).backgroundColor,
      btnFg: getComputedStyle(document.querySelector("#join-form .btn")).color,
      btnRadius: getComputedStyle(document.querySelector("#join-form .btn")).borderTopLeftRadius,
      links: [...document.querySelectorAll("footer a")].map(a => [a.textContent, a.getAttribute("href")]),
      copy: document.querySelector(".f-copyright").textContent.replace(/\s+/g, " ").trim(),
      visible: document.body.innerText.replace(/\s+/g, " ").trim(),
      doneHidden: document.querySelector("#join-done").hidden, storeHidden: document.querySelector("#join-store").hidden,
    }));
    const tag = " @" + w;
    ok("headline" + tag, t.h1 === "AI. at Your Checkout");
    ok("sentence words (VIDAVA is the picture, so the text starts after it)" + tag, t.lede === SENTENCE.replace("VIDAVA ", ""), t.lede);
    ok("VIDAVA is the white wordmark picture with its alternative text" + tag, t.wm && t.wm.alt === "VIDAVA" && t.wm.src === "/vidava-wordmark-white.png");
    ok("pay less and earn more. are the bold words" + tag, JSON.stringify(t.bold) === JSON.stringify(["pay less", "earn more."]));
    ok("the sentence paragraph balances its lines, so no word is left alone on the last line (Oscar, December 14, 2026)" + tag, t.ledeWrap === "balance" || !t.ledeWrapBalance, t.ledeWrap);
    ok("the old words spend less and get more are nowhere on the page" + tag, !/spend less|get more/.test(t.visible));
    ok("sentence gray C9C9CD, bold white" + tag, t.ledeColor === "rgb(201, 201, 205)" && t.boldColor === "rgb(255, 255, 255)");
    ok("moving logo is the repository gif" + tag, t.gif === "/vidava-logo-animated.gif");
    ok("box: placeholder, surface 17171C, white border at 70 percent" + tag, t.ph === "Email address" && t.aria === "Email" && t.inBg === "rgb(23, 23, 28)" && t.inBorder === "rgba(255, 255, 255, 0.7)", [t.inBg, t.inBorder]);
    ok("box is fully round like the button" + tag, t.inRadius >= t.inH / 2, [t.inRadius, t.inH]);
    ok("button: words, FBD65B, 1A1500, fully round" + tag, t.btn === "Request early access" && t.btnBg === "rgb(251, 214, 91)" && t.btnFg === "rgb(26, 21, 0)" && parseFloat(t.btnRadius) >= 100, t);
    ok("footer links and line" + tag, JSON.stringify(t.links) === JSON.stringify([["Privacy Policy", "/privacy-policy"], ["Terms of Use", "/terms"], ["Contact Us", "/contact"]]) && t.copy === "© " + new Date().getFullYear() + " VIDAVA, Inc. All rights reserved.", t.copy);
    ok("nothing else is visible on the page" + tag, t.visible === ("AI. at Your Checkout " + SENTENCE.replace("VIDAVA ", " ") + " Request early access Privacy Policy Terms of Use Contact Us © " + new Date().getFullYear() + " VIDAVA, Inc. All rights reserved.").replace(/\s+/g, " "), t.visible);
    ok("done line and store link start hidden" + tag, t.doneHidden && t.storeHidden);
    await ctx.close();
  }

  // 5. The two states and the checks.
  {
    const { p, ctx } = await open(1440, 900);
    const calls = () => p.evaluate(() => window.__calls);
    const err = () => p.evaluate(() => { const e = document.querySelector("#join-error"); return e.hidden ? "" : e.textContent; });
    await p.click("#join-form .btn");
    ok("empty email: one plain line, nothing sent", (await err()) === home.WORDS.invalid && (await calls()).length === 0, await err());
    await p.fill("#join-email", "not-an-email"); await p.click("#join-form .btn");
    ok("malformed email: the same line, nothing sent, text kept", (await err()) === home.WORDS.invalid && (await calls()).length === 0 && (await p.inputValue("#join-email")) === "not-an-email");
    await p.fill("#join-email", "x"); 
    ok("typing clears the line", (await err()) === "");
    await p.evaluate(() => { window.__answer = { error: { code: "XX", message: "boom" } }; });
    await p.fill("#join-email", "me@example.com"); await p.click("#join-form .btn");
    await p.waitForFunction(() => !document.querySelector("#join-error").hidden);
    ok("failed send: says so, keeps what was typed, form stays", (await err()) === home.WORDS.failed && (await p.inputValue("#join-email")) === "me@example.com" && await p.isVisible("#join-form") && !(await p.isVisible("#join-done")));
    await p.evaluate(() => { window.__answer = { reject: true }; });
    await p.click("#join-form .btn"); await p.waitForTimeout(150);
    ok("a send that cannot reach the server says so too", (await err()) === home.WORDS.failed && (await p.inputValue("#join-email")) === "me@example.com");
    await p.evaluate(() => { window.__answer = { error: null }; window.__calls.length = 0; });
    await p.click("#join-form .btn");
    await p.waitForSelector("#join-done:not([hidden])");
    const c = await calls();
    ok("success: one insert in mobile_waitlist with the email and signup_from (chrome in this test browser)", c.length === 1 && c[0].table === "mobile_waitlist" && JSON.stringify(c[0].rows) === JSON.stringify([{ email: "me@example.com", signup_from: "chrome" }]), c);
    ok("success: box and button are replaced in place by the line", (await p.textContent("#join-done")) === DONE && !(await p.isVisible("#join-form")) && !(await p.isVisible("#join-email")));
    await ctx.close();
    // an email already on the list: its own line, in place of the form
    const o = await open(1440, 900);
    await o.p.evaluate(() => { window.__answer = { error: { code: "23505", message: "dup" } }; });
    await o.p.fill("#join-email", "again@example.com"); await o.p.click("#join-form .btn");
    await o.p.waitForSelector("#join-again:not([hidden])", { timeout: 2000 }).catch(() => {});
    ok("an email already on the list shows 'You already requested access...' and not the new line", (await o.p.textContent("#join-again", { timeout: 1000 }).catch(() => null)) === AGAIN && !(await o.p.isVisible("#join-done")) && !(await o.p.isVisible("#join-form")));
    // the email is sent trimmed and in lowercase
    const l = await open(1440, 900);
    await l.p.fill("#join-email", "  Me.Name+Tag@Example.COM "); await l.p.click("#join-form .btn"); await l.p.waitForSelector("#join-done:not([hidden])", { timeout: 2000 }).catch(() => {});
    const lc = await l.p.evaluate(() => window.__calls);
    ok("the email is sent trimmed and in lowercase", lc.length === 1 && JSON.stringify(lc[0].rows) === JSON.stringify([{ email: "me.name+tag@example.com", signup_from: "chrome" }]), lc);
    ok("the insert never asks for the row back (select is not called)", (await l.p.evaluate(() => window.__selectCalled)) === false);
    ok("a new email shows the received line, not the repeated one", (await l.p.textContent("#join-done")) === DONE && !(await l.p.isVisible("#join-again")));
    await l.ctx.close();
    await o.ctx.close();
  }

  // 5b. signup_from: the column is applied (Oscar, 2026-12-13), so the switch is on in the shipped code; every sign up carries the detected value; the retry without it stays.
  {
    const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1";
    ok("the switch is on in the shipped code", home.CONFIG.sendSignupFrom === true);
    const o = await open(1440, 900, IPHONE_CHROME);
    await o.p.fill("#join-email", "me@example.com"); await o.p.click("#join-form .btn"); await o.p.waitForSelector("#join-done:not([hidden])");
    const c0 = await o.p.evaluate(() => window.__calls);
    ok("shipped code, no change of the switch: Chrome on an iPhone sends { email, signup_from: ios }", c0.length === 1 && JSON.stringify(c0[0].rows) === JSON.stringify([{ email: "me@example.com", signup_from: "ios" }]), c0);
    await o.ctx.close();
    const n = await open(1440, 900, IPHONE_CHROME);
    await n.p.evaluate(() => { window.VidavaHome.CONFIG.sendSignupFrom = true; });
    await n.p.fill("#join-email", "me@example.com"); await n.p.click("#join-form .btn"); await n.p.waitForSelector("#join-done:not([hidden])");
    const c1 = await n.p.evaluate(() => window.__calls);
    ok("switch on: Chrome on an iPhone sends { email, signup_from: ios }", c1.length === 1 && JSON.stringify(c1[0].rows) === JSON.stringify([{ email: "me@example.com", signup_from: "ios" }]), c1);
    await n.ctx.close();
    // each of the seven values is sent for its device, with the shipped switch and select never called
    const SEVEN = {
      ios: IPHONE_CHROME,
      android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.99 Mobile Safari/537.36",
      chrome: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
      firefox: "Mozilla/5.0 (X11; Linux x86_64; rv:124.0) Gecko/20100101 Firefox/124.0",
      edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.2420.65",
      safari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
      other: "SomeUnknownClient/1.0"
    };
    for (const key of Object.keys(SEVEN)) {
      const v = await open(1440, 900, SEVEN[key]);
      await v.p.fill("#join-email", "Seven@Example.com"); await v.p.click("#join-form .btn"); await v.p.waitForSelector("#join-done:not([hidden])", { timeout: 3000 }).catch(() => {});
      const cv = await v.p.evaluate(() => ({ calls: window.__calls, sel: window.__selectCalled }));
      ok("each device sends its own value: " + key, cv.calls.length === 1 && JSON.stringify(cv.calls[0].rows) === JSON.stringify([{ email: "seven@example.com", signup_from: key }]) && cv.sel === false, cv);
      await v.ctx.close();
    }
    // a repeated email with signup_from still shows its own line and is not retried
    const rp = await open(1440, 900, IPHONE_CHROME);
    await rp.p.evaluate(() => { window.__answer = { error: { code: "23505", message: "dup" } }; });
    await rp.p.fill("#join-email", "me@example.com"); await rp.p.click("#join-form .btn"); await rp.p.waitForSelector("#join-again:not([hidden])", { timeout: 3000 }).catch(() => {});
    const cr = await rp.p.evaluate(() => window.__calls);
    ok("switch on, repeated email: the repeated line, one try only", cr.length === 1 && (await rp.p.textContent("#join-again").catch(() => "")) === AGAIN && !(await rp.p.isVisible("#join-done")), cr);
    await rp.ctx.close();
    const m = await open(1440, 900, "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.99 Mobile Safari/537.36");
    await m.p.evaluate(() => { window.VidavaHome.CONFIG.sendSignupFrom = true; window.__queue = [{ error: { code: "PGRST204", message: "Could not find the 'signup_from' column" } }]; });
    await m.p.fill("#join-email", "me@example.com"); await m.p.click("#join-form .btn"); await m.p.waitForSelector("#join-done:not([hidden])");
    const c2 = await m.p.evaluate(() => window.__calls);
    ok("switch on, column missing: the page tries once more with the email alone and the person is on the list",
      c2.length === 2 && JSON.stringify(c2[0].rows) === JSON.stringify([{ email: "me@example.com", signup_from: "android" }]) && JSON.stringify(c2[1].rows) === JSON.stringify([{ email: "me@example.com" }]), c2);
    await m.ctx.close();
    const r = await open(1440, 900);
    await r.p.evaluate(() => { window.VidavaHome.CONFIG.sendSignupFrom = true; window.__answer = { error: { code: "XX", message: "boom" } }; });
    await r.p.fill("#join-email", "me@example.com"); await r.p.click("#join-form .btn"); await r.p.waitForFunction(() => !document.querySelector("#join-error").hidden);
    const c3 = await r.p.evaluate(() => window.__calls);
    ok("switch on, any other error: one try, the failed line, no second try", c3.length === 1 && (await r.p.textContent("#join-error")) === home.WORDS.failed, c3);
    await r.ctx.close();
  }

  // 5c. The trap field: a program fills every input it finds, a person never sees it.
  {
    const trapState = () => ({ calls: window.__calls.length, doneShown: !document.querySelector("#join-done").hidden, formHidden: document.querySelector("#join-form").hidden, err: document.querySelector("#join-error").hidden ? "" : document.querySelector("#join-error").textContent });
    {
      const { p, ctx } = await open(1440, 900);
      const shape = await p.evaluate(() => { const n = document.querySelector("#join-form #join-note"); const w = n && n.parentElement; return n && { type: n.type, name: n.name, ac: n.getAttribute("autocomplete"), tab: n.getAttribute("tabindex"), ph: n.hasAttribute("placeholder"), val: n.value, wrapHidden: w.getAttribute("aria-hidden"), wrapIsForm: w.id === "join-form", pos: getComputedStyle(w).position, disp: getComputedStyle(w).display, hiddenAttr: w.hidden || n.hidden }; });
      ok("trap field: text input note, join-note, autocomplete off, tabindex -1, no placeholder, empty, in an aria-hidden wrapper moved off the screen (not display none, not hidden)", shape && shape.type === "text" && shape.name === "note" && shape.ac === "off" && shape.tab === "-1" && !shape.ph && shape.val === "" && shape.wrapHidden === "true" && !shape.wrapIsForm && shape.pos === "absolute" && shape.disp !== "none" && !shape.hiddenAttr, shape);
      // 1. trap empty: a normal sign up as today
      await p.fill("#join-email", "me@example.com"); await p.click("#join-form .btn"); await p.waitForSelector("#join-done:not([hidden])");
      const c = await p.evaluate(() => window.__calls);
      ok("trap empty: a normal sign up inserts { email, signup_from } and shows the done state", c.length === 1 && c[0].table === "mobile_waitlist" && JSON.stringify(c[0].rows) === JSON.stringify([{ email: "me@example.com", signup_from: "chrome" }]), c);
      await ctx.close();
    }
    for (const filled of ["x", "  spam  "]) {
      const { p, ctx } = await open(1440, 900);
      await p.evaluate(() => { window.__made = 0; const s = window.supabase.createClient; window.supabase.createClient = function () { window.__made++; return s.apply(this, arguments); }; });
      await p.fill("#join-email", "me@example.com");
      await p.evaluate(v => { document.querySelector("#join-note").value = v; }, filled);
      await p.click("#join-form .btn");
      await p.waitForSelector("#join-done:not([hidden])", { timeout: 2000 }).catch(() => {});
      const s = await p.evaluate(trapState), made = await p.evaluate(() => window.__made);
      ok("trap filled (" + JSON.stringify(filled) + "): zero inserts, no client made, done shown, form hidden, no error line", s.calls === 0 && made === 0 && s.doneShown && s.formHidden && s.err === "", [s, made]);
      ok("trap filled: the shown line is the normal success line", (await p.textContent("#join-done")) === DONE && await p.isVisible("#join-done") && !(await p.isVisible("#join-form")));
      await ctx.close();
    }
    {
      // a filled trap with an invalid email shows the same success state, no error
      const { p, ctx } = await open(1440, 900);
      await p.evaluate(() => { document.querySelector("#join-note").value = "bot"; });
      await p.click("#join-form .btn");
      await p.waitForSelector("#join-done:not([hidden])", { timeout: 2000 }).catch(() => {});
      const s = await p.evaluate(trapState);
      ok("trap filled, empty email: still the success state, nothing sent, no error", s.calls === 0 && s.doneShown && s.formHidden && s.err === "", s);
      await ctx.close();
    }
    for (const [w, h] of [[390, 844], [1440, 900]]) {
      const { p, ctx } = await open(w, h);
      const r = await p.evaluate(() => { const n = document.querySelector("#join-note"), b = n.getBoundingClientRect(), w = n.parentElement.getBoundingClientRect(); const vw = innerWidth;
        return { box: [b.left, b.right, b.width, b.height], wrap: [w.left, w.right, w.width, w.height], overflow: getComputedStyle(n.parentElement).overflow, scrollW: document.documentElement.scrollWidth, vw }; });
      ok("trap @" + w + ": 1 px by 1 px wrapper, clipped, input 1 px wide, no sideways scroll", r.wrap[2] <= 1.01 && r.wrap[3] <= 1.01 && r.box[2] <= 1.01 && r.overflow === "hidden" && r.scrollW <= r.vw, r);
      const eb = await p.evaluate(() => { const b = document.querySelector("#join-email").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
      await p.evaluate(() => document.activeElement.blur());
      await p.mouse.click(eb[0], eb[1]);
      ok("trap @" + w + ": a click in the middle of the email box focuses #join-email, not the trap", (await p.evaluate(() => document.activeElement.id)) === "join-email");
      await p.focus("#join-email"); await p.keyboard.press("Tab");
      const f = await p.evaluate(() => document.activeElement.className + "|" + document.activeElement.tagName);
      ok("trap @" + w + ": Tab from the email box lands on the button, not the trap", f === "btn|BUTTON", f);
      await p.focus("#join-email"); await p.keyboard.press("Shift+Tab");
      ok("trap @" + w + ": Shift+Tab from the email box does not land on the trap", (await p.evaluate(() => document.activeElement.id)) !== "join-note");
      ok("trap @" + w + ": no visible text and the aria-hidden wrapper is there", (await p.evaluate(() => document.querySelector("#join-note").parentElement.getAttribute("aria-hidden"))) === "true" && !(await p.evaluate(() => document.body.innerText)).includes("note"));
      await ctx.close();
    }
  }

  // 6. Phone sizes: no zoom on focus, button high enough.
  for (const w of [320, 360, 390, 430]) {
    const { p, ctx } = await open(w, 800);
    const s = await p.evaluate(() => {
      const i = document.querySelector("#join-email"), b = document.querySelector("#join-form .btn"), pic = document.querySelector(".dev").getBoundingClientRect();
      return { font: parseFloat(getComputedStyle(i).fontSize), bh: b.getBoundingClientRect().height, ih: i.getBoundingClientRect().height, phoneBody: (pic.width / 2.0396) / innerWidth };
    });
    ok("phone @" + w + ": box text at least 16px, button at least 44 high", s.font >= 16 && s.bh >= 44 && s.ih >= 44, s);
    ok("phone @" + w + ": the pictured phone is at most 92 percent of the width (and 400px), at least 218px", s.phoneBody <= Math.min(0.92, 400 / w) + 0.01 && s.phoneBody * w >= 217, s.phoneBody);
    await ctx.close();
  }

  // 7. No layout fault from 320 to 1920, in every state.
  const widths = [320, 340, 360, 375, 390, 414, 480, 600, 768, 820, 999, 1000, 1024, 1280, 1440, 1600, 1920];
  for (const w of widths) {
    const { p, ctx } = await open(w, w < 1000 ? 800 : 900);
    const check = async (label) => {
      const r = await p.evaluate(() => {
        const out = [], sc = document.querySelector(".screen").getBoundingClientRect(), st = document.querySelector(".stage").getBoundingClientRect();
        const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
        if (document.documentElement.scrollWidth > innerWidth) out.push("horizontal scroll " + document.documentElement.scrollWidth);
        if (st.left < -0.5 || st.right > innerWidth + 0.5) out.push("stage outside viewport");
        const blocks = [".gif", "h1", ".lede", ".join"].map(s => document.querySelector(s)).filter(vis);
        for (const e of document.querySelectorAll(".screen *")) {
          if (!vis(e)) continue; const r = e.getBoundingClientRect();
          if (r.left < sc.left - 0.5 || r.right > sc.right + 0.5 || r.top < sc.top - 0.5 || r.bottom > sc.bottom + 0.5) out.push("outside screen: " + (e.id || e.className || e.tagName));
          if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline" && e.tagName !== "IMG") out.push("cut: " + (e.id || e.className || e.tagName));
        }
        for (let i = 0; i < blocks.length - 1; i++) { const a = blocks[i].getBoundingClientRect(), b = blocks[i + 1].getBoundingClientRect(); if (a.bottom > b.top + 0.5) out.push("overlap " + blocks[i].className + blocks[i].tagName + " / " + blocks[i + 1].className + blocks[i + 1].tagName); }
        // the phone's screen must not cover the notch / island: content starts below the top of the glass by a margin
        const f = document.querySelector("footer").getBoundingClientRect(), stBottom = st.bottom;
        if (f.top < stBottom - 1) out.push("footer overlaps stage");
        return out;
      });
      ok("layout @" + w + " " + label + " has no fault", r.length === 0, r);
    };
    await check("form");
    await p.click("#join-form .btn"); await check("with the error line");
    await p.fill("#join-email", "me@example.com"); await p.click("#join-form .btn");
    await p.waitForSelector("#join-done:not([hidden])"); await check("done");
    await ctx.close();
  }

  // 8. The whole page (picture, its reflection and the footer) fits the visible window, with every floor kept.
  // A window too short for the floors would scroll instead; none of the sizes below is in that case (SCROLLS is empty on purpose).
  const SCROLLS = [];
  const FIT = [[390, 664], [393, 659], [430, 740], [375, 553], [360, 640], [320, 568], [768, 900], [1024, 680], [1280, 633], [1440, 800], [1920, 950], [646, 791]];
  for (const [w, h] of FIT) {
    const { p, ctx } = await open(w, h);
    const check = async (label) => {
      const r = await p.evaluate(() => {
        const q = s => document.querySelector(s), R = e => e.getBoundingClientRect(), out = [];
        const sc = R(q(".screen")), st = R(q(".stage")), ft = q("footer"), h1 = q("h1");
        const doc = document.documentElement;
        if (doc.scrollHeight > innerHeight) out.push("page taller than the window: " + doc.scrollHeight + " > " + innerHeight);
        if (doc.scrollWidth > innerWidth) out.push("sideways scroll");
        if (ft.scrollHeight > ft.clientHeight) out.push("footer text does not fit its box");
        if (R(ft).top < st.bottom - 1) out.push("footer overlaps the picture");
        if (R(ft).bottom > innerHeight + 0.5) out.push("footer below the window");
        if (R(h1).height > parseFloat(getComputedStyle(h1).lineHeight) * 1.2) out.push("headline on more than one line");
        const inp = q("#join-email"), btn = q("#join-form .btn");
        if (!btn.closest("form").hidden) { const rg = document.createRange(); rg.selectNodeContents(btn); const tr = rg.getClientRects(); const bw = R(btn).width;
          if (tr.length !== 1 || tr[0].width > bw - 8) out.push("button text not on one line inside the button: " + tr.length + " lines, text " + (tr[0] && tr[0].width) + " in " + bw); }
        const coarse = matchMedia("(pointer: coarse)").matches, minText = (innerWidth < 1000 || coarse) ? 16 : 14;
        if (parseFloat(getComputedStyle(inp).fontSize) < minText) out.push("box text under " + minText + " px");
        if (!q("#join-form").hidden && innerWidth >= 1000 && (R(inp).height < 36 || R(btn).height < 36)) out.push("box or button under 36 px on the laptop layout");
        if (innerWidth < 1000 && !q("#join-form").hidden && (R(inp).height < 44 || R(btn).height < 44)) out.push("box or button under 44 px: " + R(inp).height + " " + R(btn).height);
        for (const e of document.querySelectorAll(".screen *")) {
          const r = R(e); if (!r.width || !r.height) continue;
          if (r.left < sc.left - 0.5 || r.right > sc.right + 0.5 || r.top < sc.top - 0.5 || r.bottom > sc.bottom + 0.5) out.push("outside the screen: " + (e.id || e.className || e.tagName));
        }
        const blocks = [".gif", "h1", ".lede", ".join"].map(s => q(s)).filter(e => R(e).height > 0);
        for (let i = 0; i < blocks.length - 1; i++) if (R(blocks[i]).bottom > R(blocks[i + 1]).top + 0.5) out.push("overlap " + i);
        const dev = R(q(".dev")), pw = innerWidth < 1000 ? dev.width / 2.0396 : null;
        return { out, pw };
      });
      const allowed = SCROLLS.includes(w + "x" + h);
      ok("fit @" + w + "x" + h + " " + label, allowed ? true : r.out.length === 0, r.out);
      return r;
    };
    await check("form");
    await p.click("#join-form .btn"); await check("error line");
    await p.fill("#join-email", "me@example.com"); await p.click("#join-form .btn");
    await p.waitForSelector("#join-done:not([hidden])"); await check("done");
    await ctx.close();
    const rp = await open(w, h);
    await rp.p.evaluate(() => { window.__answer = { error: { code: "23505", message: "dup" } }; });
    await rp.p.fill("#join-email", "me@example.com"); await rp.p.click("#join-form .btn");
    await rp.p.waitForSelector("#join-again:not([hidden])", { timeout: 2000 }).catch(() => {});
    const again = await rp.p.evaluate(() => { const q = s => document.querySelector(s), R = e => e.getBoundingClientRect(), out = [];
      if (!q("#join-again") || q("#join-again").hidden) return ["the repeated line is not shown"];
      const sc = R(q(".screen")), a = R(q("#join-again")), ft = R(q("footer")), doc = document.documentElement;
      if (a.left < sc.left || a.right > sc.right || a.top < sc.top || a.bottom > sc.bottom) out.push("repeated line outside the screen");
      if (doc.scrollHeight > innerHeight) out.push("page taller than the window");
      if (R(q(".lede")).bottom > a.top + 0.5) out.push("repeated line overlaps the sentence");
      return out; });
    ok("fit @" + w + "x" + h + " repeated", SCROLLS.includes(w + "x" + h) || again.length === 0, again);
    await rp.ctx.close();
  }

  // 9. Phone layout: the logo and the headline are exactly where they are on main (PR 18, b0517f6); the sentence is 16cqw under the headline;
  // box and button are 80cqw wide and 44 px high; the footer is small.
  // The sentence grew by five words (Oscar, December 14, 2026), so a size where it needs one more line has a taller group, centered in the same room: the logo
  // and the headline then sit half of the added height higher and nowhere else. MAIN_LEDE_H is the sentence's height on main (b0517f6 and the old words), per size.
  const MAIN_LEDE_H = {"390x664":105,"430x740":84,"375x553":126,"320x568":105,"646x791":84};
  // December 23, 2026 (Oscar, from a rendering of the live page): the third phone picture (device-phone-3, 2007 x 2853) has a screen a little shorter than the second one, so the centered group sits a little higher.
  // Only the y values changed (x, width and height are the same); the phone's width is as before. The values before that change, kept for the revert:
  // const MAIN_PHONE = {"390x664":{"gif":[138.41,168.92,115,31.98],"h1":[106.41,215.91,179,20.34]},"430x740":{"gif":[151.53,211.66,128.97,35.86],"h1":[115.7,264.33,200.63,22.81]},"375x553":{"gif":[140.95,110.39,94.61,26.31],"h1":[106,149.03,164.5,18.69]},"320x568":{"gif":[112.08,127.5,97.38,27.08],"h1":[78.52,167.27,164.5,18.69]},"646x791":{"gif":[254.92,231.28,138.34,38.47],"h1":[216.45,287.78,215.3,24.47]}};
  const MAIN_PHONE = {"390x664":{"gif":[138.41,165.23,115,31.98],"h1":[106.41,212.22,179,20.34]},"430x740":{"gif":[151.53,207.53,128.97,35.86],"h1":[115.7,260.2,200.63,22.81]},"375x553":{"gif":[140.95,107.36,94.61,26.31],"h1":[106,146,164.5,18.69]},"320x568":{"gif":[112.08,124.39,97.38,27.08],"h1":[78.52,164.16,164.5,18.69]},"646x791":{"gif":[254.92,226.84,138.34,38.47],"h1":[216.45,283.34,215.3,24.47]}};
  for (const [w, h] of [[390, 664], [430, 740], [375, 553], [320, 568], [646, 791]]) {
    for (const state of ["form", "done"]) {
      const { p, ctx } = await open(w, h);
      if (state === "done") { await p.fill("#join-email", "me@example.com"); await p.click("#join-form .btn"); await p.waitForSelector("#join-done:not([hidden])"); }
      const m = await p.evaluate(() => {
        const q = s => document.querySelector(s), R = e => e.getBoundingClientRect(), r2 = e => [R(e).x, R(e).y, R(e).width, R(e).height].map(v => Math.round(v * 100) / 100);
        const f = s => parseFloat(getComputedStyle(q(s)).fontSize), S = R(q(".screen")).width;
        const vis = e => R(e).width > 0;
        return { gif: r2(q(".gif")), h1: r2(q("h1")), ledeH: R(q(".lede")).height, gap: (R(q(".lede")).top - R(q("h1")).bottom) / S * 100, S,
          link: f(".f-links a"), copy: f(".f-copyright"), linkH: R(q(".f-links")).height, copyH: R(q(".f-copyright")).height,
          box: vis(q("#join-email")) ? [R(q("#join-email")).width / S * 100, R(q("#join-email")).height] : null, btn: vis(q("#join-form .btn")) ? [R(q("#join-form .btn")).width / S * 100, R(q("#join-form .btn")).height] : null };
      });
      const want = MAIN_PHONE[w + "x" + h], close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 0.15);
      const lift = (m.ledeH - MAIN_LEDE_H[w + "x" + h]) / 2, up = a => [a[0], a[1] - lift, a[2], a[3]];
      if (state === "form") ok("phone @" + w + "x" + h + ": logo and headline are where they are on main, higher only by half of what the longer sentence adds", close(m.gif, up(want.gif)) && close(m.h1, up(want.h1)), [m.gif, up(want.gif), m.h1, up(want.h1), lift]);
      ok("phone @" + w + "x" + h + " " + state + ": the sentence starts 16cqw under the headline (" + m.gap.toFixed(2) + ")", Math.abs(m.gap - 16) < 0.3, m.gap);
      if (state === "form") ok("phone @" + w + "x" + h + ": box and button are 80cqw wide (" + m.box[0].toFixed(2) + ", " + m.btn[0].toFixed(2) + ") and 44 px high", Math.abs(m.box[0] - 80) < 0.3 && Math.abs(m.btn[0] - 80) < 0.3 && Math.abs(m.box[1] - 44) < 0.1 && Math.abs(m.btn[1] - 44) < 0.1, m);
      ok("phone @" + w + "x" + h + " " + state + ": footer links 12 px, copyright 11 px, one line each", m.link === 12 && m.copy === 11 && m.linkH <= 16 && m.copyH <= 15, m);
      await ctx.close();
    }
  }

  // 10. The laptop layout at 1440x800 measures exactly as in commit 23e9e75 (x, y, width, height).
  {
    const WANT = {"stage":[39.8,0,1360.4,744],"screen":[309,74.4,822.8,507.4],"gif":[634.4,182,172,47.8],"h1":[551.3,276.2,338.2,38.5],"lede":[570.4,331.5,300,91.8],"email":[538.4,467.1,200,40],"btn":[745.5,467.1,156.9,40],"footer":[0,744,1440,56],"links":[12,750,1416,17],"copy":[12,775,1416,16],"a1":[574.5,750,92.7,17],"fonts":["14px","13px","34.9669px","15.3032px","16px"]};
    const SEL = { stage: ".stage", screen: ".screen", gif: ".gif", h1: "h1", lede: ".lede", email: "#join-email", btn: "#join-form .btn", footer: "footer", links: ".f-links", copy: ".f-copyright", a1: ".f-links a" };
    const { p, ctx } = await open(1440, 800);
    const got = await p.evaluate(SEL => { const r = {}; for (const k in SEL) { const b = document.querySelector(SEL[k]).getBoundingClientRect(); r[k] = [b.x, b.y, b.width, b.height].map(v => Math.round(v * 10) / 10); }
      const fs = e => getComputedStyle(document.querySelector(e)).fontSize; r.fonts = [fs(".f-links a"), fs(".f-copyright"), fs("h1"), fs(".lede"), fs("#join-email")]; return r; }, SEL);
    // Logo, headline, sentence, footer and the picture do not move: they are exactly as in 23e9e75 (and main). The box and the button are the
    // new smaller pair: both 36 px high, the box 190 wide, side padding 18, box text 14, button text 13, side by side and centered as a pair.
    const diff = Object.keys(WANT).filter(k => k !== "email" && k !== "btn" && k !== "fonts" && JSON.stringify(WANT[k]) !== JSON.stringify(got[k]));
    ok("laptop @1440x800: stage, screen, logo, headline, sentence and footer are exactly as in 23e9e75", diff.length === 0, diff.map(k => [k, WANT[k], got[k]]));
    ok("laptop @1440x800: footer, headline and sentence font sizes unchanged", JSON.stringify(got.fonts.slice(0, 4)) === JSON.stringify(WANT.fonts.slice(0, 4)), got.fonts);
    const sc = got.screen, pairL = got.email[0], pairR = got.btn[0] + got.btn[2];
    const det = await p.evaluate(() => { const b = document.querySelector("#join-form .btn"), i = document.querySelector("#join-email"), cs = getComputedStyle(b);
      return { pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight), bf: parseFloat(cs.fontSize), if: parseFloat(getComputedStyle(i).fontSize), r: parseFloat(getComputedStyle(i).borderTopLeftRadius) }; });
    ok("laptop @1440x800: box 190 x 36, button 36 high, same row", got.email[2] === 190 && got.email[3] === 36 && got.btn[3] === 36 && got.email[1] === got.btn[1], [got.email, got.btn]);
    ok("laptop @1440x800: button side padding 18, button text 13, box text 14, box fully round", det.pl === 18 && det.pr === 18 && det.bf === 13 && det.if === 14 && det.r >= 18, det);
    ok("laptop @1440x800: the pair is centered in the screen and the box is left of the button", Math.abs((pairL + pairR) / 2 - (sc[0] + sc[2] / 2)) <= 0.6 && got.email[0] + got.email[2] < got.btn[0], [pairL, pairR, sc]);
    await ctx.close();
  }

  // 11. Sharing: head tags and the share picture.
  {
    const { p, ctx } = await open(1440, 800);
    const tags = await p.evaluate(() => { const m = (sel) => { const e = document.querySelector(sel); return e ? e.getAttribute("content") : null; };
      return { description: m('meta[name="description"]'), type: m('meta[property="og:type"]'), site: m('meta[property="og:site_name"]'), title: m('meta[property="og:title"]'),
        odesc: m('meta[property="og:description"]'), url: m('meta[property="og:url"]'), image: m('meta[property="og:image"]'), w: m('meta[property="og:image:width"]'),
        h: m('meta[property="og:image:height"]'), alt: m('meta[property="og:image:alt"]'), card: m('meta[name="twitter:card"]') }; });
    const W = { description: "AI. at Your Checkout", type: "website", site: "VIDAVA", title: "VIDAVA", odesc: "AI. at Your Checkout", url: "https://www.vidava.app/",
      image: "https://www.vidava.app/img/share.png", w: "1200", h: "630", alt: "VIDAVA", card: "summary_large_image" };
    ok("every head tag for sharing is exactly as asked", JSON.stringify(tags) === JSON.stringify(W), tags);
    ok("og:image is an absolute https address", /^https:\/\//.test(tags.image));
    let png = null; try { png = fs.readFileSync(path.join(ROOT, "img", "share.png")); } catch (e) { }
    if (!png) { ok("img/share.png exists", false); } else {
    const chunks = []; for (let i = 8; i < png.length;) { const len = png.readUInt32BE(i); chunks.push(png.subarray(i + 4, i + 8).toString()); i += 12 + len; }
    ok("share.png is a PNG of 1200 x 630, RGB with no transparency, under 300 KB", png.subarray(1, 4).toString() === "PNG" && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630 && png[24] === 8 && png[25] === 2 && !chunks.includes("tRNS") && png.length < 300 * 1024, [png.readUInt32BE(16), png.readUInt32BE(20), png[25], png.length]);
    const buf = "data:image/png;base64," + png.toString("base64");
    const m = await p.evaluate(async src => { const img = new Image(); img.src = src; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, g = [11, 11, 15], W = c.width, H = c.height; let ground = true;
      for (const [px, py] of [[0, 0], [1199, 0], [0, 629], [1199, 629], [600, 5]]) { const i = (py * W + px) * 4; if (d[i] !== g[0] || d[i + 1] !== g[1] || d[i + 2] !== g[2]) ground = false; }
      // the mark: what is clearly not ground; then every pixel outside its box (2 px margin) must be exactly the ground
      let l = W, r = -1, t = H, b = -1;
      for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const i = (y * W + xx) * 4; if (Math.abs(d[i] - g[0]) > 6 || Math.abs(d[i + 1] - g[1]) > 6 || Math.abs(d[i + 2] - g[2]) > 6) { if (xx < l) l = xx; if (xx > r) r = xx; if (y < t) t = y; if (y > b) b = y; } }
      let outside = 0, rowsWithInk = 0, gap = 0, maxGap = 0;
      for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { if (xx >= l - 2 && xx <= r + 2 && y >= t - 2 && y <= b + 2) continue; const i = (y * W + xx) * 4; if (d[i] !== g[0] || d[i + 1] !== g[1] || d[i + 2] !== g[2]) outside++; }
      for (let y = t; y <= b; y++) { let ink = false; for (let xx = l; xx <= r; xx++) { const i = (y * W + xx) * 4; if (Math.abs(d[i] - g[0]) > 6 || Math.abs(d[i + 1] - g[1]) > 6 || Math.abs(d[i + 2] - g[2]) > 6) { ink = true; break; } } if (ink) { rowsWithInk++; gap = 0; } else { gap++; maxGap = Math.max(maxGap, gap); } }
      return { ground, l, r, t, b, outside, maxGap, W, H }; }, buf);
    ok("share.png: ground #0B0B0F in the corners and at the top", m.ground, m);
    ok("share.png: the mark is 400 px wide (+-1)", Math.abs(m.r - m.l + 1 - 400) <= 1, [m.l, m.r]);
    ok("share.png: the mark is centered in both directions (+-2)", Math.abs((m.l + m.r) / 2 - 599.5) <= 2 && Math.abs((m.t + m.b) / 2 - 314.5) <= 2, m);
    ok("share.png: the mark lies inside the central 630 by 630 square, with at least 100 px of ground on its left and right", m.l >= 285 && m.r <= 914 && m.t >= 0 && m.b <= 629 && m.l >= 100 && (m.W - 1 - m.r) >= 100, m);
    ok("share.png: nothing is drawn outside the mark (every pixel around it is exactly the ground) and there is no second part (no word)", m.outside === 0 && m.maxGap < 30, [m.outside, m.maxGap]);
    }
    await ctx.close();
    // On a device whose main pointer is touch, the box text stays 16 px on the laptop layout.
    const t = await browser.newContext({ viewport: { width: 1280, height: 800 }, isMobile: true, hasTouch: true });
    const tp = await t.newPage(); await tp.route("**/supabase.min.js", r => r.fulfill({ contentType: "text/javascript", body: FAKE })); await tp.goto(base + "/"); await tp.waitForSelector("#join-email");
    const tm = await tp.evaluate(() => ({ coarse: matchMedia("(pointer: coarse)").matches, w: innerWidth, f: parseFloat(getComputedStyle(document.querySelector("#join-email")).fontSize) }));
    ok("touch main pointer on the laptop layout: box text stays 16 px", tm.coarse && tm.w >= 1000 && tm.f === 16, tm);
    await t.close();
  }

  await browser.close(); server.close();
  console.log(bad ? bad + " FAILED" : "all passed");
  process.exit(bad ? 1 : 0);
})();
