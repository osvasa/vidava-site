// Step F (Oscar, December 16, 2026): the Universal Link that brings a person back to the VIDAVA iPhone app from a bank's own app or site (Plaid OAuth).
// The address is https://www.vidava.app/oauth. Apple needs https://www.vidava.app/.well-known/apple-app-site-association with no redirect and no file extension,
// listing the app ID D32PTN7R23.com.vidava.app and the path /oauth; Plaid describes the page itself as blank. Run: node tests/apple-app-site-association.test.js
// Needs nothing but Node (no browser).
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const FILE = path.join(ROOT, ".well-known", "apple-app-site-association");
const PAGE = path.join(ROOT, "oauth.html");
const URL_PATH = "/.well-known/apple-app-site-association";
let bad = 0;
function check(name, ok) { console.log((ok ? "ok   " : "FAIL ") + name); if (!ok) bad++; }

check("the file is named apple-app-site-association with no extension", path.extname(FILE) === "" && path.basename(FILE) === "apple-app-site-association");
check("the file exists in .well-known", fs.existsSync(FILE));

let doc = null;
try { doc = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) { doc = null; }
check("the file parses as JSON", doc !== null);

const details = doc && doc.applinks && doc.applinks.details;
check("applinks has exactly one details entry", Array.isArray(details) && details.length === 1);
const d = Array.isArray(details) ? details[0] : null;
check("it lists exactly the app ID D32PTN7R23.com.vidava.app", !!d && JSON.stringify(d.appIDs) === JSON.stringify(["D32PTN7R23.com.vidava.app"]));
check("it holds exactly the component /oauth and no other", !!d && JSON.stringify(d.components) === JSON.stringify([{ "/": "/oauth" }]));
check("nothing but applinks is in the file", !!doc && JSON.stringify(Object.keys(doc)) === JSON.stringify(["applinks"]));

const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
const headers = Array.isArray(vercel.headers) ? vercel.headers : [];
const rule = headers.find((h) => h.source === URL_PATH);
check("vercel.json serves the file as application/json", !!rule && rule.headers.some((x) => x.key.toLowerCase() === "content-type" && x.value === "application/json"));
check("that rule sets only the content type", !!rule && rule.headers.length === 1);

// A source reaches the file when it is the path itself or holds a pattern (a colon, a parenthesis or a star), so any such redirect or rewrite fails.
const reaches = (src) => src === URL_PATH || /[:(*]/.test(src) || src === "/.well-known/(.*)";
check("vercel.json has no redirect on that path", !(Array.isArray(vercel.redirects) && vercel.redirects.some((r) => reaches(r.source))));
check("vercel.json has no rewrite on that path", !(Array.isArray(vercel.rewrites) && vercel.rewrites.some((r) => reaches(r.source))));
check("vercel.json adds no trailing slash redirect", vercel.trailingSlash === undefined);
check("cleanUrls stays on (it serves /oauth from oauth.html)", vercel.cleanUrls === true);

check("oauth.html exists", fs.existsSync(PAGE));
const html = fs.existsSync(PAGE) ? fs.readFileSync(PAGE, "utf8") : "";
const title = (/<title>([^<]*)<\/title>/i.exec(html) || [])[1];
check("its title is VIDAVA", title === "VIDAVA");
const body = (/<body[^>]*>([\s\S]*?)<\/body>/i.exec(html) || [])[1];
const bodyText = (body || "").replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
check("its body holds no sentence and no word", body !== undefined && bodyText === "");
check("it holds no script", !/<script/i.test(html));
check("it links nothing", !/<a\s/i.test(html));

if (bad) { console.log(bad + " check(s) failed"); process.exit(1); }
console.log("all checks passed");
