// Vercel Web Analytics: the two documented lines on four pages only, and the Privacy Policy words that say so.
// Run: node tests/visitor-count.test.js
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const L1 = '<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>';
const L2 = '<script defer src="/_vercel/insights/script.js"></script>';
const WITH = ["index.html", "privacy-policy.html", "terms.html", "contact.html"];
let bad = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) bad++; };
const count = (s, t) => s.split(t).length - 1;
for (const f of fs.readdirSync(root).filter((n) => n.endsWith(".html"))) {
  const s = fs.readFileSync(path.join(root, f), "utf8");
  if (WITH.includes(f)) {
    check(count(s, L1) === 1 && count(s, L2) === 1, f + " has both lines once");
    const i = s.indexOf(L1), j = s.indexOf(L2), e = s.lastIndexOf("</body>");
    check(i < j && j < e && s.slice(j + L2.length, e).trim() === "", f + " lines sit just before </body>");
  } else {
    check(!s.includes("_vercel/insights") && !s.includes("window.vaq"), f + " has no count script");
  }
}
const p = fs.readFileSync(path.join(root, "privacy-policy.html"), "utf8");
check(!p.includes("analytics trackers or third party tracking scripts"), "old sentence is gone");
check(p.includes('<span class="vb">VIDAVA</span> does not use advertising cookies or advertising trackers. Our website vidava.app counts visits with Vercel Web Analytics, which uses no cookies and does not identify you. The extension reads a page only when it is a checkout.</p>'), "new cookies sentence, then the extension sentence unchanged");
const apple = p.indexOf("<li>Apple, whose Apple Maps");
const v = '<li>Vercel, Inc., which hosts our website and counts its visits.</li>';
check(count(p, v) === 1 && p.indexOf(v) > apple && p.slice(p.indexOf(v) + v.length).trimStart().startsWith("</ul>") && p.slice(apple).split("\n")[1].trim() === v, "Vercel line once, right after the Apple line");
check(p.includes('<div class="page-updated">Last updated: December 23, 2026</div>'), "Last updated is December 23, 2026");
process.exit(bad ? 1 : 0);
