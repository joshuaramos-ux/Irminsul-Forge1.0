/*!
 * Irminsul Forge — sharing + return-visit helpers (no dependencies).
 * Exposes window.IFORGE and auto-mounts a share bar when the page declares
 * <div class="sharebar" data-share="auto"></div>.
 */
(function () {
  "use strict";

  var BASE = "https://joshuaramos-ux.github.io/Irminsul-Forge1.0/";
  var VISITS = "gtb72:visits";
  var SEEN_TOUR = "gtb72:tourDone";
  var THEME_KEY = "gtb72:theme";
  function applyTheme(t) {
    if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
  }
  applyTheme(read(THEME_KEY) || "auto");

  function store(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }
  function read(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function bumpVisits() {
    var n = parseInt(read(VISITS) || "0", 10) + 1;
    store(VISITS, String(n));
    return n;
  }

  function label(btn, text) {
    var old = btn.getAttribute("data-label") || btn.textContent;
    btn.textContent = text;
    setTimeout(function () { btn.textContent = old; }, 1900);
  }

  function copy(text, done, fail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { legacy(text, done, fail); });
    } else {
      legacy(text, done, fail);
    }
  }
  function legacy(text, done, fail) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      ok ? done() : fail();
    } catch (e) { fail(); }
  }

  function isMobile() {
    return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  }

  /* ---------- native share ---------- */
  function nativeShare(title, text, url) {
    if (navigator.share) {
      return navigator.share({ title: title, text: text, url: url }).then(function () { return true; }, function () { return false; });
    }
    return Promise.resolve(false);
  }

  /* ---------- per-page share text ---------- */
  function pageShare() {
    var t = document.querySelector('meta[property="og:title"]');
    var d = document.querySelector('meta[property="og:description"]');
    return {
      title: (t && t.content) || document.title,
      text: (d && d.content) || "",
      url: location.href
    };
  }

  /* ---------- share bar ---------- */
  function buildBar(el) {
    var mode = el.getAttribute("data-share") || "auto";
    var title = el.getAttribute("data-title") || pageShare().title;
    var text = el.getAttribute("data-text") || pageShare().text;
    var url = el.getAttribute("data-url") || location.href;

    el.classList.add("sb-ready");
    el.innerHTML =
      '<span class="sb-label">Share</span>' +
      (navigator.share ? '<button type="button" class="sb-btn" data-act="native">Share…</button>' : '') +
      '<button type="button" class="sb-btn" data-act="copy">Copy link</button>' +
      '<a class="sb-btn" data-act="x" target="_blank" rel="noopener" href="https://x.com/intent/tweet?text=' + encodeURIComponent(title) + '&url=' + encodeURIComponent(url) + '">Post on X</a>' +
      '<a class="sb-btn" data-act="reddit" target="_blank" rel="noopener" href="https://www.reddit.com/submit?url=' + encodeURIComponent(url) + '&title=' + encodeURIComponent(title) + '">Reddit</a>' +
      '<button type="button" class="sb-btn" data-act="discord" title="Copies a Discord-ready message">Discord</button>';

    el.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-act]");
      if (!btn) {
        if (mode === "auto") return;
        return;
      }
      var act = btn.getAttribute("data-act");
      if (act === "native") {
        nativeShare(title, text, url).then(function (ok) { if (!ok) copy(url, function () { label(btn, "Link copied ✓"); }, function () { label(btn, "Copy failed"); }); });
      } else if (act === "copy") {
        copy(url, function () { label(btn, "Link copied ✓"); }, function () { label(btn, "Copy failed"); });
      } else if (act === "discord") {
        copy("**" + title + "**\n" + text + "\n" + url, function () { label(btn, "Copied for Discord ✓"); }, function () { label(btn, "Copy failed"); });
      }
    });
  }

  /* ---------- recently viewed ---------- */
  var RV_KEY = "gtb72:recent";
  function pushRecent() {
    var slot = document.querySelector("[data-recent]");
    if (!slot) return;
    var slug = slot.getAttribute("data-recent");
    if (!slug) return;
    var name = slot.getAttribute("data-name") || document.title;
    var list = [];
    try { list = JSON.parse(read(RV_KEY) || "[]"); } catch (e) { list = []; }
    if (!Array.isArray(list)) list = [];
    list = list.filter(function (x) { return x && x.slug !== slug; });
    list.unshift({ slug: slug, name: name, t: Date.now() });
    store(RV_KEY, JSON.stringify(list.slice(0, 8)));
  }
  function renderRecent() {
    var slot = document.querySelector("[data-recent-list]");
    if (!slot) return;
    var list = [];
    try { list = JSON.parse(read(RV_KEY) || "[]"); } catch (e) { list = []; }
    if (!Array.isArray(list) || !list.length) { slot.parentNode.removeChild(slot); return; }
    slot.innerHTML = '<span class="rv-label">Recently viewed</span>' + list.slice(0, 6).map(function (x) {
      return '<a class="rv-chip" href="' + x.slug + '.html">' + x.name.replace(/[<>&]/g, "") + '</a>';
    }).join("");
  }

  /* ---------- install (PWA) ---------- */
  var deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
    var btns = document.querySelectorAll("[data-install]");
    Array.prototype.forEach.call(btns, function (b) { b.hidden = false; });
  });
  function install() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () { deferredPrompt = null; });
  }

  /* ---------- boot ---------- */
  function boot() {
    var visits = bumpVisits();

    Array.prototype.forEach.call(document.querySelectorAll('[data-share="auto"]'), buildBar);
    Array.prototype.forEach.call(document.querySelectorAll("[data-install]"), function (b) {
      b.addEventListener("click", install);
    });

    var shareBtns = document.querySelectorAll("[data-share-native]");
    Array.prototype.forEach.call(shareBtns, function (b) {
      if (!navigator.share) { b.hidden = true; return; }
      b.addEventListener("click", function () {
        var p = pageShare();
        nativeShare(b.getAttribute("data-share-title") || p.title, p.text, b.getAttribute("data-share-native") || p.url);
      });
    });

    pushRecent();
    renderRecent();

    // first-visit nudge on the tools: only once per browser
    var nudge = document.querySelector("[data-firstvisit]");
    if (nudge && !read(SEEN_TOUR) && visits <= 3) {
      nudge.hidden = false;
      var close = nudge.querySelector("[data-dismiss]");
      if (close) close.addEventListener("click", function () {
        nudge.hidden = true;
        store(SEEN_TOUR, "1");
      });
    }

    // Skip-to-content link
    if (!document.querySelector(".skip-link")) {
      var mainEl = document.querySelector("main") || document.querySelector(".wrap");
      if (mainEl) {
        if (!mainEl.id) mainEl.id = "main";
        var skip = document.createElement("a");
        skip.className = "skip-link";
        skip.href = "#" + mainEl.id;
        skip.textContent = "Skip to content";
        document.body.insertBefore(skip, document.body.firstChild);
      }
    }

    // Theme toggle + Backup Export/Import bar
    var host = document.querySelector("footer") || document.querySelector("main") || document.body;
    if (host && !document.querySelector(".if-tools")) {
      var bar = document.createElement("div");
      bar.className = "if-tools";

      var tBtn = document.createElement("button");
      tBtn.type = "button";
      var modes = ["auto", "light", "dark"];
      var labels = { auto: "Theme: Auto", light: "Theme: Light", dark: "Theme: Dark" };
      var cur = read(THEME_KEY) || "auto";
      tBtn.textContent = labels[cur] || labels.auto;
      tBtn.addEventListener("click", function () {
        cur = modes[(modes.indexOf(cur) + 1) % modes.length];
        store(THEME_KEY, cur);
        applyTheme(cur);
        tBtn.textContent = labels[cur];
      });
      bar.appendChild(tBtn);

      var expBtn = document.createElement("button");
      expBtn.type = "button";
      expBtn.textContent = "Export Backup";
      expBtn.addEventListener("click", function () {
        var dump = {};
        try {
          for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (k && (k.indexOf("gtb72:") === 0 || k.indexOf("irminsul:") === 0)) {
              dump[k] = localStorage.getItem(k);
            }
          }
        } catch (e) {}
        var blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "irminsul-backup.json";
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      });
      bar.appendChild(expBtn);

      var impBtn = document.createElement("button");
      impBtn.type = "button";
      impBtn.textContent = "Import Backup";
      var fileIn = document.createElement("input");
      fileIn.type = "file";
      fileIn.accept = "application/json,.json";
      fileIn.hidden = true;
      impBtn.addEventListener("click", function () { fileIn.click(); });
      fileIn.addEventListener("change", function () {
        var f = fileIn.files && fileIn.files[0];
        if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          try {
            var data = JSON.parse(String(r.result || "{}"));
            Object.keys(data).forEach(function (k) {
              if (k.indexOf("gtb72:") === 0 || k.indexOf("irminsul:") === 0) {
                store(k, String(data[k]));
              }
            });
            location.reload();
          } catch (e) {
            label(impBtn, "Invalid JSON");
          }
        };
        r.readAsText(f);
      });
      bar.appendChild(impBtn);
      bar.appendChild(fileIn);

      host.appendChild(bar);
    }

    if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (!reg) return;
        function showUpdate(worker) {
          if (!worker || document.getElementById("swUpdateBtn")) return;
          var host = document.querySelector(".if-tools");
          if (!host) return;
          var btn = document.createElement("button");
          btn.id = "swUpdateBtn";
          btn.type = "button";
          btn.textContent = "Update available · Reload";
          btn.style.fontWeight = "700";
          btn.addEventListener("click", function () { location.reload(); });
          host.insertBefore(btn, host.firstChild);
        }
        if (reg.waiting) showUpdate(reg.waiting);
        reg.addEventListener("updatefound", function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", function () {
            if (nw.state === "installed" && navigator.serviceWorker.controller) showUpdate(nw);
          });
        });
      }).catch(function () {});
    }
  }


  document.addEventListener("keydown", function (e) {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    var inp = document.querySelector('input[type="search"], input[placeholder*="Search" i], input[placeholder*="Filter" i], #q, #search, #matq');
    if (inp) { e.preventDefault(); inp.focus(); inp.select && inp.select(); }
  });

  window.IFORGE = {
    copy: copy,
    share: nativeShare,
    install: install,
    visits: function () { return parseInt(read(VISITS) || "0", 10); },
    base: BASE
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
