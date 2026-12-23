// The new phone picture (img/device-phone-3.webp, 2007 x 2853): which picture each layout loads, the two old files kept, the screen inside the pictured phone,
// no line where the picture ends, and the email box still takes a click.
// Run: node tests/phone-picture.test.js   (needs Playwright with Chromium and git; no network: the Supabase script is replaced by a fake)
const http = require("http"), fs = require("fs"), path = require("path"), cp = require("child_process");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };
let bad = 0;
function ok(name, cond, extra) { if (cond) console.log("ok   " + name); else { bad++; console.log("FAIL " + name + (extra !== undefined ? "  " + JSON.stringify(extra) : "")); } }
const FAKE = "window.supabase={createClient:function(){return{from:function(){return{insert:function(){return Promise.resolve({data:null,error:null})}}}}}};";
// The pictured phone inside the 2007 x 2853 picture (side buttons included, measured on the file).
const BODY = { x0: 511, x1: 1495, y0: 399, y1: 2390, PW: 2007, PH: 2853 };

(async () => {
  // 2. The old pictures stay, byte for byte, and nothing refers to them.
  const OLDS = ["img/device-" + "phone" + ".webp", "img/device-" + "phone-2" + ".webp"];
  for (const OLD of OLDS) {
    const oldNow = fs.readFileSync(path.join(ROOT, OLD));
    let oldMain = null;
    for (const ref of ["origin/main", "main"]) { try { oldMain = cp.execFileSync("git", ["show", ref + ":" + OLD], { cwd: ROOT, maxBuffer: 1 << 24 }); break; } catch (e) { } }
    ok(OLD + " still exists and its bytes equal those on main", oldMain !== null && Buffer.compare(oldNow, oldMain) === 0, oldMain === null ? "main not found" : [oldNow.length, oldMain.length]);
    const hits = [];
    const needle = OLD.slice("img/".length);
    (function walk(d) { for (const n of fs.readdirSync(d)) { if (n === ".git" || n === "node_modules") continue; const f = path.join(d, n), st = fs.statSync(f);
      if (st.isDirectory()) walk(f); else if (st.size < 5e6 && !/\.(webp|png|gif)$/.test(n) && fs.readFileSync(f, "utf8").includes(needle)) hits.push(path.relative(ROOT, f)); } })(ROOT);
    ok("no file refers to " + OLD, hits.length === 0, hits);
  }
  const nw = fs.statSync(path.join(ROOT, "img/device-phone-3.webp")).size;
  ok("img/device-phone-3.webp is under 60 KB", nw < 60 * 1024, nw);

  const server = http.createServer((q, r) => {
    let u = q.url.split("?")[0]; if (u === "/") u = "/index.html";
    const f = path.join(ROOT, u);
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  async function open(w, h) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(w < 700 ? { isMobile: true, hasTouch: true } : {}) });
    const p = await ctx.newPage();
    await p.route("**/supabase.min.js", r => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await p.goto(base + "/"); await p.waitForSelector("#join-email");
    await p.waitForFunction(() => document.querySelector(".dev").complete && document.querySelector(".dev").naturalWidth > 0);
    return { p, ctx };
  }

  // 1. Which picture each layout loads.
  for (const [w, h] of [[390, 664], [999, 800]]) {
    const { p, ctx } = await open(w, h);
    const r = await p.evaluate(() => { const i = document.querySelector(".dev"); return { src: i.currentSrc, w: i.naturalWidth, h: i.naturalHeight }; });
    ok("@" + w + ": the picture is /img/device-phone-3.webp, natural size 2007 x 2853", new URL(r.src).pathname === "/img/device-phone-3.webp" && r.w === 2007 && r.h === 2853, r);
    await ctx.close();
  }
  for (const [w, h] of [[1000, 800], [1440, 800]]) {
    const { p, ctx } = await open(w, h);
    const src = await p.evaluate(() => document.querySelector(".dev").currentSrc);
    ok("@" + w + ": the laptop picture as today", new URL(src).pathname === "/img/device-laptop.webp", src);
    await ctx.close();
  }

  for (const [w, h] of [[390, 664], [320, 568], [820, 1180]]) {
    const { p, ctx } = await open(w, h);
    // 3. The screen box lies inside the pictured phone.
    const g = await p.evaluate(B => { const d = document.querySelector(".dev").getBoundingClientRect(), s = document.querySelector(".screen").getBoundingClientRect();
      const ph = { l: d.left + B.x0 / B.PW * d.width, r: d.left + B.x1 / B.PW * d.width, t: d.top + B.y0 / B.PH * d.height, b: d.top + B.y1 / B.PH * d.height };
      return { ph, s: { l: s.left, r: s.right, t: s.top, b: s.bottom } }; }, BODY);
    ok("@" + w + "x" + h + ": the .screen box lies inside the pictured phone on all four sides", g.s.l >= g.ph.l && g.s.r <= g.ph.r && g.s.t >= g.ph.t && g.s.b <= g.ph.b, g);

    // 4. No line where the picture ends: brightness steps along a column left of the phone and a row below the phone.
    const geo = await p.evaluate(B => { const d = document.querySelector(".dev").getBoundingClientRect(), st = document.querySelector(".stage").getBoundingClientRect();
      return { phL: d.left + B.x0 / B.PW * d.width, phB: d.top + B.y1 / B.PH * d.height, k: d.width / B.PW, stT: st.top, stB: st.bottom, cx: innerWidth / 2 }; }, BODY);
    const shot = await p.screenshot({ type: "png" });
    const px = await p.evaluate(async b64 => { const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
      const x = c.getContext("2d"); x.drawImage(im, 0, 0); return { w: c.width, h: c.height, d: Array.from(x.getImageData(0, 0, c.width, c.height).data) }; }, shot.toString("base64"));
    const lum = (x, y) => { const i = (Math.round(y) * px.w + Math.round(x)) * 4; return 0.2126 * px.d[i] + 0.7152 * px.d[i + 1] + 0.0722 * px.d[i + 2]; };
    const maxStep = (pts) => { let m = 0; for (let i = 1; i < pts.length; i++) m = Math.max(m, Math.abs(lum(...pts[i]) - lum(...pts[i - 1]))); return m; };
    const colX = 1, pts = [];
    for (let y = Math.max(0, Math.floor(geo.stT) - 10); y <= Math.min(px.h - 1, Math.ceil(geo.stB) + 2); y++) pts.push([colX, y]);
    const colStep = maxStep(pts);
    const rowY = (geo.phB + geo.stB) / 2, rpts = []; for (let x = 0; x < px.w; x++) rpts.push([x, rowY]);
    const endPts = []; for (let y = Math.floor(geo.phB + 57 * geo.k); y <= Math.min(px.h - 1, Math.ceil(geo.stB) + 2); y++) endPts.push([Math.round(geo.cx), y]);
    const rowStep = Math.max(maxStep(rpts), maxStep(endPts));
    ok("@" + w + "x" + h + ": no line where the picture ends (column left of the phone, row below it, and the way down into the end): largest step " + colStep.toFixed(2) + " and " + rowStep.toFixed(2) + " of 255, at most 4", colStep <= 4.0001 && rowStep <= 4.0001, { colStep, rowStep, geo });
    await ctx.close();
  }

  // 5. A click in the middle of the email box focuses it.
  for (const [w, h] of [[390, 664], [820, 1180]]) {
    const { p, ctx } = await open(w, h);
    const c = await p.evaluate(() => { const b = document.querySelector("#join-email").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await p.evaluate(() => document.activeElement.blur());
    await p.mouse.click(c[0], c[1]);
    ok("@" + w + ": a click in the middle of the email box focuses #join-email", (await p.evaluate(() => document.activeElement.id)) === "join-email");
    await ctx.close();
  }

  await browser.close(); server.close();
  console.log(bad ? bad + " FAILED" : "all passed");
  process.exit(bad ? 1 : 0);
})();
