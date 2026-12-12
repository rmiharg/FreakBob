// logger.js — RMIHARG crash reporter
// captures console output + chain state, on failure:
//   1. POSTs to /api/log (self-hosted via serve.py)
//   2. shows "Copy Log" + "Download Log" buttons — no login required
(function () {
  "use strict";
  var LOG = [];
  var MAX = 300;

  /* ---- capture console ---- */
  var _log = console.log, _warn = console.warn, _err = console.error;
  function ts() { return new Date().toISOString().slice(11, 23); }
  function cap(lvl, args) {
    var parts = [];
    for (var i = 0; i < args.length; i++) {
      try { parts.push(typeof args[i] === "object" ? JSON.stringify(args[i]) : String(args[i])); }
      catch (e) { parts.push("[object]"); }
    }
    var line = "[" + ts() + " " + lvl + "] " + parts.join(" ");
    LOG.push(line);
    if (LOG.length > MAX) LOG.shift();
  }
  console.log   = function () { cap("LOG",  arguments); _log.apply(console, arguments); };
  console.warn  = function () { cap("WARN", arguments); _warn.apply(console, arguments); };
  console.error = function () { cap("ERR",  arguments); _err.apply(console, arguments); };

  /* ---- capture uncaught errors ---- */
  window.addEventListener("error", function (e) {
    LOG.push("[" + ts() + " CRASH] " + (e.message || "unknown") + " @ " + (e.filename || "?") + ":" + (e.lineno || 0));
  });
  window.addEventListener("unhandledrejection", function (e) {
    LOG.push("[" + ts() + " REJECT] " + (e.reason ? (e.reason.message || e.reason) : "promise rejected"));
  });

  /* ---- detect failure ---- */
  var SHOWN = false;

  function isFailed() {
    var bc = (document.body.className || "");
    if (bc.indexOf("fail") >= 0) return true;
    var state = document.getElementById("state");
    if (state && (state.className || "").indexOf("bad") >= 0) return true;
    var act = document.getElementById("act");
    if (act && (act.className || "").indexOf("bad") >= 0) return true;
    return false;
  }

  function check() { if (isFailed() && !SHOWN) showReporter(); }

  function startWatching() {
    var targets = [document.body, document.getElementById("state"), document.getElementById("act")];
    for (var i = 0; i < targets.length; i++) {
      if (!targets[i]) continue;
      try {
        new MutationObserver(check).observe(targets[i], { attributes: true, attributeFilter: ["class"] });
      } catch (e) {}
    }
  }

  /* ---- collect report ---- */
  function collectInfo() {
    var fw = "unknown";
    try {
      var m = /PlayStation\s+4[\/ ](\d+)\.(\d+)/i.exec(navigator.userAgent);
      if (m) { var n = parseInt(m[2], 16).toString(16); fw = m[1] + "." + (n.length < 2 ? "0" + n : n); }
    } catch (e) {}

    return {
      page:  location.pathname.split("/").pop() || "index.html",
      url:   location.href,
      ua:    navigator.userAgent,
      fw:    fw,
      time:  new Date().toISOString(),
      state: (document.getElementById("state") || {}).textContent || "",
      act:   (document.getElementById("act")   || {}).textContent || "",
      log:   LOG.slice()
    };
  }

  function buildReport(info) {
    var r = "RMIHARG Crash Report\n";
    r += "====================\n\n";
    r += "Page:     " + info.page + "\n";
    r += "Firmware: " + info.fw + "\n";
    r += "Time:     " + info.time + "\n";
    r += "Status:   " + info.act + "\n";
    r += "State:    " + info.state + "\n";
    r += "UA:       " + info.ua + "\n\n";
    r += "Console Log\n";
    r += "-----------\n";
    r += info.log.join("\n") + "\n";
    return r;
  }

  /* ---- show reporter UI ---- */
  function showReporter() {
    SHOWN = true;
    var info = collectInfo();
    var report = buildReport(info);

    // 1. try POST to self-hosted server (silent, no login)
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/log", true);
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.send(JSON.stringify(info));
    } catch (e) {}

    // 2. overlay — copy + download, no GitHub login needed
    var ov = document.createElement("div");
    ov.id = "crashreporter";
    ov.innerHTML =
      '<div style="color:#ff6b5e;font-size:15px;font-weight:800;margin-bottom:12px">Jailbreak failed — grab the crash log</div>' +
      '<button id="cr_copy" style="display:inline-block;padding:10px 22px;border-radius:10px;background:#b366ff;color:#fff;font-weight:700;font-size:14px;border:none;cursor:pointer;margin:0 6px">Copy Log</button>' +
      '<button id="cr_dl" style="display:inline-block;padding:10px 22px;border-radius:10px;background:#222;color:#fff;font-weight:700;font-size:14px;border:1px solid #444;cursor:pointer;margin:0 6px">Download Log</button>';

    var s = ov.style;
    s.position = "fixed"; s.bottom = "0"; s.left = "0"; s.right = "0"; s.zIndex = "9999";
    s.background = "rgba(0,0,0,.96)"; s.padding = "18px 14px"; s.textAlign = "center";
    s.borderTop = "2px solid #ff6b5e"; s.fontFamily = "system-ui,sans-serif";
    s.backdropFilter = "blur(10px)"; s.webkitBackdropFilter = "blur(10px)";
    document.body.appendChild(ov);

    // copy button
    document.getElementById("cr_copy").addEventListener("click", function () {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(report).then(function () {
            document.getElementById("cr_copy").textContent = "Copied!";
          });
        } else {
          var ta = document.createElement("textarea");
          ta.value = report; ta.style.cssText = "position:fixed;left:-9999px";
          document.body.appendChild(ta); ta.select();
          document.execCommand("copy");
          ta.remove();
          document.getElementById("cr_copy").textContent = "Copied!";
        }
      } catch (e) { document.getElementById("cr_copy").textContent = "Failed"; }
    });

    // download button
    document.getElementById("cr_dl").addEventListener("click", function () {
      try {
        var blob = new Blob([report], { type: "text/plain" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = "rmiharg_crash_" + info.fw + "_" + info.time.replace(/[:.]/g, "-").slice(0, 19) + ".txt";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        document.getElementById("cr_dl").textContent = "Downloaded!";
      } catch (e) {
        document.getElementById("cr_dl").textContent = "Failed";
      }
    });
  }

  /* ---- init ---- */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startWatching);
  } else {
    startWatching();
  }

  /* ---- public API ---- */
  window.RMIHARG_LOG = {
    getLog:   function () { return LOG.slice(); },
    getInfo:  collectInfo,
    report:   showReporter,
    dump:     function () { return buildReport(collectInfo()); }
  };
})();
