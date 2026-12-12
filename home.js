// The home page: the early access email box. Run the tests: node tests/home-page.test.js
(function (root) {
  "use strict";

  // One small table, empty today. When a store address is known for a browser, add it here
  // (key: the family name that detectBrowser returns) and that browser gets a yellow
  // "Get started" link instead of the email box. Nothing else reads it.
  var STORE_LINKS = {};

  var WORDS = {
    invalid: "Enter a valid email address.",
    failed: "We could not add your email. Please try again."
  };

  var SUPA_URL = "https://payjfhkpnsmyawugymfl.supabase.co";
  var SUPA_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBheWpmaGtwbnNteWF3dWd5bWZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMzMzg0NjQsImV4cCI6MjA4ODkxNDQ2NH0.75cRLaGn-GbYTjq0m7fp0lFOekpdE1tJcgYjVkGFBbI";

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
  }

  function detectBrowser(ua) {
    ua = String(ua || "");
    if (/Firefox|FxiOS/i.test(ua)) return "firefox";
    if (/Edg|EdgiOS|EdgA/i.test(ua)) return "edge";
    if (/CriOS|Chrome|Chromium/i.test(ua)) return "chrome";
    if (/Safari/i.test(ua)) return "safari";
    return "other";
  }

  function storeLinkFor(ua) {
    var link = STORE_LINKS[detectBrowser(ua)];
    return typeof link === "string" && link ? link : null;
  }

  // Same table and same call as the old page. A repeated email is already on the list, so it is a success.
  function submitEmail(client, email) {
    return client.from("mobile_waitlist").insert([{ email: String(email).trim() }]).select().then(function (res) {
      if (res && res.error && res.error.code !== "23505") return { ok: false };
      return { ok: true };
    }, function () { return { ok: false }; });
  }

  function init(doc, win, makeClient) {
    var form = doc.getElementById("join-form");
    var input = doc.getElementById("join-email");
    var error = doc.getElementById("join-error");
    var done = doc.getElementById("join-done");
    var store = doc.getElementById("join-store");
    var client = null;

    var link = storeLinkFor(win.navigator.userAgent);
    if (link) {
      store.href = link;
      store.hidden = false;
      form.hidden = true;
      return;
    }

    function show(text) { error.textContent = text; error.hidden = !text; input.setAttribute("aria-invalid", text ? "true" : "false"); }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = input.value.trim();
      if (!isValidEmail(email)) { show(WORDS.invalid); return; }
      show("");
      try { if (!client) client = makeClient(SUPA_URL, SUPA_KEY); } catch (err) { show(WORDS.failed); return; }
      form.setAttribute("aria-busy", "true");
      submitEmail(client, email).then(function (r) {
        form.removeAttribute("aria-busy");
        if (!r.ok) { show(WORDS.failed); return; }
        form.hidden = true;
        done.hidden = false;
      });
    });
    input.addEventListener("input", function () { if (!error.hidden) show(""); });
  }

  var api = { STORE_LINKS: STORE_LINKS, WORDS: WORDS, isValidEmail: isValidEmail, detectBrowser: detectBrowser, storeLinkFor: storeLinkFor, submitEmail: submitEmail, init: init };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VidavaHome = api;

  if (root.document && root.window) {
    init(root.document, root.window, function (u, k) { return root.window.supabase.createClient(u, k); });
  }
})(typeof window !== "undefined" ? window : this);
