// The word VIDAVA of the emails' header, as a picture (wallet repo, spec 07 section 14.17). The file is Oscar's, byte for byte: never re-encoded,
// resized or redrawn. Run: node tests/wordmark.test.js
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const WANT = "f10acebe82f3a17c3201d027f2336d31abbbffc651666a3f9de6ea48aa708689";
const bytes = fs.readFileSync(path.join(__dirname, "..", "vidava-wordmark-white.png"));
const got = crypto.createHash("sha256").update(bytes).digest("hex");
let bad = 0;
if (got !== WANT) { console.log("FAIL the picture is not Oscar's file", got); bad++; } else console.log("ok   SHA-256 is Oscar's");
// A PNG of 372 by 73 pixels, 8 bit RGBA (colour type 6).
const sig = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
const w = bytes.readUInt32BE(16), h = bytes.readUInt32BE(20), depth = bytes[24], type = bytes[25];
if (!sig || w !== 372 || h !== 73 || depth !== 8 || type !== 6) { console.log("FAIL not a 372 by 73 RGBA PNG", w, h, depth, type); bad++; } else console.log("ok   372 by 73, 8 bit RGBA");
// It sits next to the mark picture the emails already use, so the address is the mark's folder (EMAIL_MARK_URL).
if (!fs.existsSync(path.join(__dirname, "..", "vidava-mark-email.png"))) { console.log("FAIL the mark picture is not beside it"); bad++; } else console.log("ok   beside vidava-mark-email.png");
process.exit(bad ? 1 : 0);
