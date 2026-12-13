// The header picture of the emails (wallet repo, spec 07 section 14.17): one PNG, 546 by 102 pixels (182 by 34 shown at 3 times), 8 bit RGBA.
// Made by scripts/make-header-email-image.py. Run: node tests/header-email.test.js
const fs = require("fs");
const path = require("path");

const file = path.join(__dirname, "..", "vidava-header-email.png");
let bad = 0;
if (!fs.existsSync(file)) { console.log("FAIL vidava-header-email.png does not exist"); process.exit(1); }
const bytes = fs.readFileSync(file);
const sig = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
const w = bytes.readUInt32BE(16), h = bytes.readUInt32BE(20), depth = bytes[24], type = bytes[25];
if (!sig || w !== 546 || h !== 102 || depth !== 8 || type !== 6) { console.log("FAIL not a 546 by 102 RGBA PNG", w, h, depth, type); bad++; } else console.log("ok   546 by 102, 8 bit RGBA");
if (!fs.existsSync(path.join(__dirname, "..", "vidava-mark-email.png"))) { console.log("FAIL the mark picture is not beside it"); bad++; } else console.log("ok   beside vidava-mark-email.png");
process.exit(bad ? 1 : 0);
