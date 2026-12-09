// The email page never stays empty. Run: node tests/email-page.test.js
// Needs Playwright (NODE_PATH to its modules). Runs in Chromium and in WebKit; a missing browser build fails the run, it is never skipped.
const { chromium, webkit, devices } = require("playwright");
const path = require("path");

const URL0 = "file://" + path.join(__dirname, "..", "email.html");
const EXPIRED = "This link has expired.";
const FAILED = "That did not work. Try again.";

// How the page's one call to the server answers in each case.
const ANSWERS = {
  none: "null",
  never: "new Promise(function () {})",
  notJson: "Promise.resolve(new Response('<html>', { status: 200 }))",
  broken: "Promise.resolve(new Response('null', { status: 200 }))",
};

async function visit(browser, hash, answer, waitMs) {
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await ctx.newPage();
  if (answer) await page.addInitScript("window.fetch = function () { return " + ANSWERS[answer] + "; };");
  await page.goto(URL0 + hash);
  await page.waitForTimeout(waitMs);
  const note = await page.evaluate(() => {
    const n = document.getElementById("note");
    return { hidden: n.hidden, text: n.textContent };
  });
  await ctx.close();
  return note;
}

const cases = [
  ["no token in the address shows the expired sentence", "", null, 500, EXPIRED],
  ["no answer after 10 seconds shows the failed sentence", "#t=abc.def&from=welcome", "never", 10800, FAILED],
  ["an answer that is not JSON shows the failed sentence", "#t=abc.def&from=welcome", "notJson", 500, FAILED],
  ["an answer the page cannot read shows the failed sentence", "#t=abc.def&from=welcome", "broken", 500, FAILED],
];

(async () => {
  let bad = 0;
  for (const [engineName, engine] of [["chromium", chromium], ["webkit", webkit]]) {
    let browser;
    try { browser = await engine.launch(); } catch (e) { console.log("FAIL", engineName, "cannot start:", e.message.split("\n")[0]); bad++; continue; }
    for (const [name, hash, answer, wait, want] of cases) {
      const n = await visit(browser, hash, answer, wait);
      const ok = !n.hidden && n.text === want;
      if (!ok) bad++;
      console.log(ok ? "ok  " : "FAIL", engineName, name, ok ? "" : JSON.stringify(n));
    }
    await browser.close();
  }
  process.exit(bad ? 1 : 0);
})();
