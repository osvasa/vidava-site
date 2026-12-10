// The Delete your VIDAVA account page for Google Play exists and holds its words. Run: node tests/delete-account-page.test.js
// Needs Playwright (NODE_PATH to its modules). Runs in Chromium.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "delete-account.html");
let bad = 0;
function check(name, ok) { console.log((ok ? "ok   " : "FAIL ") + name); if (!ok) bad++; }

check("the page file exists", fs.existsSync(FILE));
const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "vercel.json"), "utf8"));
check("cleanUrls serves it at /delete-account", vercel.cleanUrls === true);

(async () => {
  const browser = await chromium.launch();
  for (const [label, width] of [["375", 375], ["desktop", 1280]]) {
    const page = await (await browser.newContext({ viewport: { width, height: 800 } })).newPage();
    await page.goto("file://" + FILE);
    const d = await page.evaluate(() => ({
      title: document.title,
      h2: document.querySelector("h2.page-title").textContent,
      h2brand: document.querySelector("h2.page-title .vb").textContent,
      h3: [...document.querySelectorAll(".page-section h3")].map((e) => e.textContent),
      steps: [...document.querySelectorAll("ol li")].map((e) => e.textContent),
      mail: [...document.querySelectorAll('a[href="mailto:hello@vidava.app"]')].map((e) => e.textContent),
      lists: [...document.querySelectorAll(".page-section")].map((e) => e.querySelector("p") ? e.querySelector("p").textContent : ""),
      back: !!document.querySelector("a.page-back"),
      foot: document.querySelector(".page-foot").textContent,
      brandFont: getComputedStyle(document.querySelector(".page-title .vb")).fontFamily,
      sideScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    check(label + ": tab title like the other pages", d.title === "Delete Account — VIDAVA");
    check(label + ": heading", d.h2 === "Delete your VIDAVA account" && d.h2brand === "VIDAVA");
    check(label + ": the four section titles", JSON.stringify(d.h3) === JSON.stringify(["In the app", "Without the app", "What is deleted", "What is kept"]));
    check(label + ": the three steps", JSON.stringify(d.steps) === JSON.stringify(["Open VIDAVA and tap the gear.", "Tap Delete your account and all its data.", "Tap Delete account."]));
    check(label + ": the mail link", d.mail.length === 1 && d.mail[0] === "hello@vidava.app");
    check(label + ": Without the app words", d.lists[1] === "Email hello@vidava.app from the address of your account. We delete it within 30 days.");
    check(label + ": What is deleted words", d.lists[2] === "Your account, your email address, your cards, your bank connections and their data, your purchases and your settings.");
    check(label + ": What is kept words", d.lists[3] === "Logs that contain no personal data, for 30 days.");
    check(label + ": Back and the copyright line", d.back && /VIDAVA, Inc\. All rights reserved\./.test(d.foot));
    check(label + ": VIDAVA in the brand font", /Arial Rounded MT Bold/.test(d.brandFont));
    check(label + ": nothing sideways", !d.sideScroll);
    await page.close();
  }
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
