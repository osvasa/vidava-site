const { chromium } = require("playwright"); const http=require("http"),fs=require("fs"),path=require("path");
const T={".html":"text/html",".js":"text/javascript",".png":"image/png",".gif":"image/gif",".webp":"image/webp"};
const srv=http.createServer((q,r)=>{let f=path.join(".",q.url.split("?")[0]==="/"?"index.html":q.url.split("?")[0]);fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;r.end();return;}r.setHeader("content-type",T[path.extname(f)]||"text/plain");r.end(d);});});
(async()=>{await new Promise(r=>srv.listen(0,r));const port=srv.address().port;const b=await chromium.launch();
const c=await b.newContext({viewport:{width:375,height:553}});const p=await c.newPage();await p.route("**/*supabase*",x=>x.abort());await p.goto("http://localhost:"+port+"/");await p.waitForTimeout(500);
await p.click("#join-form .btn");await p.waitForTimeout(300);
console.log(JSON.stringify(await p.evaluate(()=>{const R=e=>{const r=e.getBoundingClientRect();return [Math.round(r.top*10)/10,Math.round(r.bottom*10)/10]};const q=s=>document.querySelector(s);return {screen:R(q(".screen")),gif:R(q(".gif")),h1:R(q("h1")),lede:R(q(".lede")),join:R(q(".join")),err:R(q(".error"))}})));
await p.screenshot({path:process.argv[2]});await b.close();srv.close();})();
