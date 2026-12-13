// The detector: one of ios, android, chrome, firefox, edge, safari, other. The device decides before the browser.
// Real user agent strings; the second argument is navigator.maxTouchPoints (an iPad that presents itself as a Mac has more than 1).
// Run: node tests/detector.test.js
const home = require("../home.js");
let bad = 0;
function ok(name, cond, extra) { if (cond) console.log("ok   " + name); else { bad++; console.log("FAIL " + name + (extra !== undefined ? "  " + JSON.stringify(extra) : "")); } }

const CASES = [
  // ios: any browser on an iPhone or iPad, including an iPad that presents itself as a Mac
  ["ios", "Safari on iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1", 5],
  ["ios", "Chrome on iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1", 5],
  ["ios", "Firefox on iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/124.0 Mobile/15E148 Safari/605.1.15", 5],
  ["ios", "Edge on iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 EdgiOS/123.2420.97 Mobile/15E148 Safari/605.1.15", 5],
  ["ios", "Instagram browser on iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E219 Instagram 330.0.0.12.114 (iPhone14,5; iOS 17_4; en_US; en; scale=3.00; 1170x2532; 575193790)", 5],
  ["ios", "Safari on iPad (iPadOS 12, iPad in the string)", "Mozilla/5.0 (iPad; CPU OS 12_5_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1", 5],
  ["ios", "Chrome on iPad", "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1", 5],
  ["ios", "iPad presenting itself as a Mac (Safari)", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15", 5],
  ["ios", "iPad presenting itself as a Mac (Chrome)", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1", 5],
  // android: any browser on Android
  ["android", "Chrome on Android", "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.99 Mobile Safari/537.36", 5],
  ["android", "Firefox on Android", "Mozilla/5.0 (Android 14; Mobile; rv:124.0) Gecko/124.0 Firefox/124.0", 5],
  ["android", "Samsung Internet on Android", "Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36", 5],
  ["android", "Edge on Android", "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.99 Mobile Safari/537.36 EdgA/123.0.2420.89", 5],
  ["android", "Chrome on an Android tablet", "Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.99 Safari/537.36", 5],
  // the four browsers, on a computer only
  ["chrome", "Chrome on Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36", 0],
  ["chrome", "Chrome on a Mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36", 0],
  ["chrome", "Chrome on Linux", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36", 0],
  ["firefox", "Firefox on Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0", 0],
  ["firefox", "Firefox on a Mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:124.0) Gecko/20100101 Firefox/124.0", 0],
  ["edge", "Edge on Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.2420.65", 0],
  ["edge", "Edge on a Mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.2420.65", 0],
  ["safari", "Safari on a Mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15", 0],
  // other
  ["other", "Opera on Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 OPR/109.0.0.0", 0],
  ["other", "an empty user agent", "", 0],
  ["other", "a crawler", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", 0],
];
for (const [want, name, ua, touch] of CASES) {
  const got = home.detectBrowser(ua, touch);
  ok(name + " is " + want, got === want, got);
}
ok("a missing touch count is treated as no touch", home.detectBrowser(CASES.find(c => c[1] === "Safari on a Mac")[2]) === "safari");
ok("the detector only ever returns one of the seven", CASES.every(c => ["ios", "android", "chrome", "firefox", "edge", "safari", "other"].includes(home.detectBrowser(c[2], c[3]))));
ok("the store table has exactly the seven keys' meaning and is empty today", Object.keys(home.STORE_LINKS).length === 0);
ok("the seven keys are exported", JSON.stringify(home.KEYS) === JSON.stringify(["ios", "android", "chrome", "firefox", "edge", "safari", "other"]));
home.STORE_LINKS.android = "https://example.test/a";
ok("with the table filled, an Android person on Chrome gets the Android link, not the Chrome one",
  home.storeLinkFor(CASES[9][2], 5) === "https://example.test/a" && home.storeLinkFor(CASES[14][2], 0) === null);
delete home.STORE_LINKS.android;
home.STORE_LINKS.ios = "https://example.test/i";
ok("with the table filled, Chrome on an iPhone gets the iPhone link", home.storeLinkFor(CASES[1][2], 5) === "https://example.test/i");
delete home.STORE_LINKS.ios;
console.log(bad ? bad + " FAILED" : "all passed");
process.exit(bad ? 1 : 0);
