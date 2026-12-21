// The home page: the early access email box. Run the tests: node tests/home-page.test.js
(function (root) {
  "use strict";

  // The seven places a person can sign up from. The device decides before the browser:
  //   ios      any browser on an iPhone or iPad (an iPad that presents itself as a Mac included)
  //   android  any browser on Android
  //   chrome, firefox, edge, safari   these four on a computer only
  //   other    anything else
  var KEYS = ["ios", "android", "chrome", "firefox", "edge", "safari", "other"];

  // One small table, empty today. When a store address is known for one of the seven keys, add it here and
  // that person gets a yellow "Get started" link instead of the email box. Nothing else reads it.
  var STORE_LINKS = {};

  // The column mobile_waitlist.signup_from is applied (Oscar, 2026-12-13), so every new sign up carries it. If the database ever
  // answers that the column is unknown, the email is sent once more alone (see submitEmail), so a sign up cannot fail on it.
  var CONFIG = { sendSignupFrom: true };

  var WORDS = {
    invalid: "Enter a valid email address.",
    failed: "We could not add your email. Please try again."
  };

  var SUPA_URL = "https://payjfhkpnsmyawugymfl.supabase.co";
  var SUPA_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBheWpmaGtwbnNteWF3dWd5bWZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMzMzg0NjQsImV4cCI6MjA4ODkxNDQ2NH0.75cRLaGn-GbYTjq0m7fp0lFOekpdE1tJcgYjVkGFBbI";

  // After trimming: exactly one @ and no white space; the part before it is not empty, does not start or end with a dot and has no two dots in a row;
  // the part after it has a dot, does not start or end with a dot or a hyphen, has no two dots in a row, and its last label has at least 2 characters.
  function isValidEmail(value) {
    var v = String(value || "").trim();
    if (/\s/.test(v)) return false;
    var parts = v.split("@");
    if (parts.length !== 2) return false;
    var local = parts[0], domain = parts[1];
    if (!local || local.charAt(0) === "." || local.charAt(local.length - 1) === "." || local.indexOf("..") >= 0) return false;
    if (domain.indexOf(".") < 0 || domain.indexOf("..") >= 0) return false;
    if (/^[.-]|[.-]$/.test(domain)) return false;
    return domain.split(".").pop().length >= 2;
  }

  // touchPoints is navigator.maxTouchPoints: an iPad that presents itself as a Mac has more than 1, a real Mac has 0.
  function detectBrowser(ua, touchPoints) {
    ua = String(ua || "");
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && Number(touchPoints) > 1)) return "ios";
    if (/Android/i.test(ua)) return "android";
    if (/Edg\//.test(ua)) return "edge";
    if (/Firefox\//.test(ua)) return "firefox";
    if (/OPR\/|Opera/.test(ua)) return "other";
    if (/Chrome\/|Chromium\//.test(ua)) return "chrome";
    if (/Safari\//.test(ua) && /Version\//.test(ua)) return "safari";
    return "other";
  }

  function storeLinkFor(ua, touchPoints) {
    var link = STORE_LINKS[detectBrowser(ua, touchPoints)];
    return typeof link === "string" && link ? link : null;
  }

  // Insert only, never asking for the row back: the table has an insert policy for anon and no select policy, so a select refuses the whole insert. A repeated email is already on the list, so it is a success.
  // With CONFIG.sendSignupFrom on, the row also carries signup_from; if the database then says the column is unknown
  // (PostgREST PGRST204, Postgres 42703), the same email is sent once more alone, so a sign up never fails on it.
  function insertRow(client, row) {
    return client.from("mobile_waitlist").insert([row]);
  }
  function submitEmail(client, email, signupFrom) {
    var clean = String(email).trim().toLowerCase();
    var withFrom = CONFIG.sendSignupFrom && KEYS.indexOf(signupFrom) >= 0;
    // A repeated email (Postgres 23505) is a success of its own kind: the person is already on the list.
    function done(res) { return !(res && res.error && res.error.code !== "23505"); }
    function again(res) { return !!(res && res.error && res.error.code === "23505"); }
    return insertRow(client, withFrom ? { email: clean, signup_from: signupFrom } : { email: clean }).then(function (res) {
      if (withFrom && res && res.error && (res.error.code === "PGRST204" || res.error.code === "42703")) {
        return insertRow(client, { email: clean }).then(function (r2) { return { ok: done(r2), again: again(r2) }; });
      }
      return { ok: done(res), again: again(res) };
    }).then(function (r) { return r; }, function () { return { ok: false }; });
  }

  function init(doc, win, makeClient) {
    var form = doc.getElementById("join-form");
    var input = doc.getElementById("join-email");
    var error = doc.getElementById("join-error");
    var done = doc.getElementById("join-done");
    var repeated = doc.getElementById("join-again");
    var store = doc.getElementById("join-store");
    var trap = doc.getElementById("join-note");
    var client = null;

    var link = storeLinkFor(win.navigator.userAgent, win.navigator.maxTouchPoints);
    if (link) {
      store.href = link;
      store.hidden = false;
      form.hidden = true;
      return;
    }

    function show(text) { error.textContent = text; error.hidden = !text; input.setAttribute("aria-invalid", text ? "true" : "false"); }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      // The trap field: a person never sees it, a program that fills every input does. Nothing is sent and no client is made; the page shows
      // the normal success state. The value is never read further, sent, stored or logged.
      if (trap && String(trap.value || "").trim() !== "") { form.hidden = true; done.hidden = false; return; }
      var email = input.value.trim();
      if (!isValidEmail(email)) { show(WORDS.invalid); return; }
      show("");
      try { if (!client) client = makeClient(SUPA_URL, SUPA_KEY); } catch (err) { show(WORDS.failed); return; }
      form.setAttribute("aria-busy", "true");
      submitEmail(client, email, detectBrowser(win.navigator.userAgent, win.navigator.maxTouchPoints)).then(function (r) {
        form.removeAttribute("aria-busy");
        if (!r.ok) { show(WORDS.failed); return; }
        form.hidden = true;
        (r.again ? repeated : done).hidden = false;
      });
    });
    input.addEventListener("input", function () { if (!error.hidden) show(""); });
  }

  var api = { KEYS: KEYS, CONFIG: CONFIG, STORE_LINKS: STORE_LINKS, WORDS: WORDS, isValidEmail: isValidEmail, detectBrowser: detectBrowser, storeLinkFor: storeLinkFor, submitEmail: submitEmail, init: init };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VidavaHome = api;

  if (root.document && root.window) {
    // The sign up always goes as the anon role: this client never reads, keeps or refreshes a session, so an old log in session of this
    // site in the browser's storage (the old page had a log in) cannot turn the insert into an authenticated one. Storage is left as it is.
    init(root.document, root.window, function (u, k) {
      return root.window.supabase.createClient(u, k, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    });
  }
})(typeof window !== "undefined" ? window : this);
