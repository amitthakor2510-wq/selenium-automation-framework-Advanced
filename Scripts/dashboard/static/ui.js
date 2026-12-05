/*
 * Shared UI toolkit for every Console page (Console, Test Hub, Control Center, Test Wizard).
 * Loaded before shell.js and the page scripts. Plain ES2018, no framework, no inline script/style (CSP).
 *
 * Safety rule used everywhere in this file: DOM nodes are built with createElement / textContent / setAttribute.
 * There is no innerHTML, so server- or user-provided text can never become markup.
 */
(function () {
  "use strict";
  var SVG_NS = "http://www.w3.org/2000/svg";

  /* ── DOM builder ──────────────────────────────────────────────────────────────────────────────── */
  // h("div", { class: "x", text: "hi", "data-id": 3, onclick: fn, hidden: true }, [child, "text", null])
  function h(tag, props, kids) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === false || v == null) return;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.slice(0, 2) === "on" && typeof v === "function") n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, "");
      else n.setAttribute(k, String(v));
    });
    append(n, kids);
    return n;
  }
  function append(parent, kids) {
    (Array.isArray(kids) ? kids : kids == null ? [] : [kids]).forEach(function (c) {
      if (c == null || c === false) return;
      if (Array.isArray(c)) append(parent, c);
      else parent.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
    });
    return parent;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function svg(name, attrs, kids) {
    var n = document.createElementNS(SVG_NS, name);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    append(n, kids);
    return n;
  }

  /* ── Icon set (24px grid, stroke icons, hand-written) ─────────────────────────────────────────── */
  var P = {
    overview: ["M3 3h7v9H3z", "M14 3h7v5h-7z", "M14 12h7v9h-7z", "M3 16h7v5H3z"],
    runs: ["M22 12h-4l-3 9L9 3l-3 9H2"],
    results: ["M9 11l3 3L22 4", "M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"],
    hub: ["M3 3h8v8H3z", "M13 3h8v8h-8z", "M3 13h8v8H3z", "M13 13h8v8h-8z"],
    wizard: ["M15 4V2", "M15 16v-2", "M8 9h2", "M20 9h2", "M17.8 11.8L19 13", "M15 9h.01", "M17.8 6.2L19 5", "M3 21l9-9", "M12.2 6.2L11 5"],
    control: ["M4 21v-7", "M4 10V3", "M12 21v-9", "M12 8V3", "M20 21v-5", "M20 12V3", "M1 14h6", "M9 8h6", "M17 16h6"],
    config: ["M16 5H8a7 7 0 0 0 0 14h8a7 7 0 0 0 0-14z", "M16 12h.01"],
    activity: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M12 6v6l4 2"],
    settings: ["M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"],
    search: ["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z", "M21 21l-4.35-4.35"],
    sun: ["M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z", "M12 1v2", "M12 21v2", "M4.22 4.22l1.42 1.42", "M18.36 18.36l1.42 1.42", "M1 12h2", "M21 12h2", "M4.22 19.78l1.42-1.42", "M18.36 5.64l1.42-1.42"],
    moon: ["M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"],
    bell: ["M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9", "M13.73 21a2 2 0 0 1-3.46 0"],
    help: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3", "M12 17h.01"],
    menu: ["M3 12h18", "M3 6h18", "M3 18h18"],
    x: ["M18 6L6 18", "M6 6l12 12"],
    "chevrons-left": ["M11 17l-5-5 5-5", "M18 17l-5-5 5-5"],
    "chevron-right": ["M9 18l6-6-6-6"], "chevron-down": ["M6 9l6 6 6-6"], "chevron-left": ["M15 18l-6-6 6-6"],
    check: ["M20 6L9 17l-5-5"],
    "check-circle": ["M22 11.08V12a10 10 0 1 1-5.93-9.14", "M22 4L12 14.01l-3-3"],
    "x-circle": ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M15 9l-6 6", "M9 9l6 6"],
    alert: ["M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z", "M12 9v4", "M12 17h.01"],
    info: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M12 16v-4", "M12 8h.01"],
    clock: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M12 6v6l4 2"],
    ban: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M4.93 4.93l14.14 14.14"],
    minus: ["M5 12h14"],
    loader: ["M21 12a9 9 0 1 1-6.219-8.56"],
    download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "M7 10l5 5 5-5", "M12 15V3"],
    copy: ["M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2z", "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"],
    external: ["M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6", "M15 3h6v6", "M10 14L21 3"],
    refresh: ["M23 4v6h-6", "M1 20v-6h6", "M3.51 9a9 9 0 0 1 14.85-3.36L23 10", "M1 14l4.64 4.36A9 9 0 0 0 20.49 15"],
    "arrow-left": ["M19 12H5", "M12 19l-7-7 7-7"],
    image: ["M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z", "M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z", "M21 15l-5-5L5 21"],
    keyboard: ["M20 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z", "M6 9h.01", "M10 9h.01", "M14 9h.01", "M18 9h.01", "M8 15h8"],
    play: ["M5 3l14 9-14 9V3z"], stop: ["M6 6h12v12H6z"],
    trash: ["M3 6h18", "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6", "M10 11v6", "M14 11v6", "M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"],
    rows: ["M3 6h18", "M3 10h18", "M3 14h18", "M3 18h18"],
    sparkles: ["M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z", "M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"],
    flask: ["M9 3h6", "M10 3v6.5L4.5 19a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 9.5V3"],
    user: ["M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"],
    filter: ["M22 3H2l8 9.46V19l4 2v-8.54L22 3z"],
    star: ["M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"],
    columns: ["M12 3v18", "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5z"],
    pdf: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M16 13H8", "M16 17H8", "M10 9H8"],
    logo: ["M5 13l4 4L19 7"]
  };
  function icon(name, opts) {
    opts = opts || {};
    var s = opts.size || 16;
    var n = svg("svg", { viewBox: "0 0 24 24", width: s, height: s, fill: "none", stroke: "currentColor", "stroke-width": opts.stroke || 2,
                         "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false" });
    n.setAttribute("class", "icon" + (opts.cls ? " " + opts.cls : ""));
    (P[name] || P.info).forEach(function (d) { n.appendChild(svg("path", { d: d })); });
    return n;
  }

  /* ── Status vocabulary: label + colour class + icon (never colour alone) ──────────────────────── */
  var STATUS = {
    passed: ["Passed", "is-pass", "check-circle"], pass: ["Passed", "is-pass", "check-circle"], success: ["Passed", "is-pass", "check-circle"],
    failed: ["Failed", "is-fail", "x-circle"], fail: ["Failed", "is-fail", "x-circle"], broken: ["Broken", "is-fail", "x-circle"],
    error: ["Error", "is-fail", "alert"], timeout: ["Timed out", "is-fail", "clock"],
    skipped: ["Skipped", "is-warn", "minus"], skip: ["Skipped", "is-warn", "minus"], "no-tests": ["No results", "is-warn", "minus"],
    cancelled: ["Cancelled", "is-warn", "ban"], running: ["Running", "is-run", "loader"], queued: ["Queued", "is-queued", "clock"],
    unknown: ["Unknown", "is-queued", "info"]
  };
  function statusInfo(s) { return STATUS[String(s || "unknown").toLowerCase()] || [String(s), "is-queued", "info"]; }
  function badge(status, label) {
    var i = statusInfo(status);
    var b = h("span", { class: "badge " + i[1] });
    b.appendChild(icon(i[2], { size: 12, stroke: 2.4 }));
    b.appendChild(document.createTextNode(label || i[0]));
    return b;
  }
  function isLive(s) { return s === "running" || s === "queued"; }

  /* ── Formatting ───────────────────────────────────────────────────────────────────────────────── */
  function fmtNum(n) { return typeof n === "number" && isFinite(n) ? n.toLocaleString() : "–"; }
  function fmtPct(n, d) { return typeof n === "number" && isFinite(n) ? n.toFixed(d == null ? 1 : d).replace(/\.0$/, "") + "%" : "–"; }
  function fmtDuration(sec) {
    if (typeof sec !== "number" || !isFinite(sec) || sec < 0) return "–";
    if (sec === 0) return "0s";
    if (sec < 1) return Math.round(sec * 1000) + "ms";
    if (sec < 60) return sec.toFixed(sec < 10 ? 1 : 0) + "s";
    var m = Math.floor(sec / 60), r = Math.round(sec % 60);
    if (r === 60) { m += 1; r = 0; }
    return m >= 60 ? Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m" : m + "m " + String(r).padStart(2, "0") + "s";
  }
  function toDate(v) {
    if (v instanceof Date) return v;
    if (typeof v === "number") return new Date(v < 1e12 ? v * 1000 : v);   // seconds or milliseconds
    if (typeof v === "string" && v) { var d = new Date(v); return isNaN(d) ? null : d; }
    return null;
  }
  function relTime(v) {
    var d = toDate(v); if (!d) return "–";
    var s = Math.round((Date.now() - d.getTime()) / 1000);
    if (s < 0) s = 0;
    if (s < 45) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    if (s < 86400 * 30) return Math.round(s / 86400) + " d ago";
    return d.toLocaleDateString();
  }
  function absTime(v) { var d = toDate(v); return d ? d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" }) : ""; }
  // <time> with the relative text on screen and the exact moment on hover / for assistive tech
  function timeEl(v) {
    var d = toDate(v);
    if (!d) return h("span", { class: "txt-muted", text: "–" });
    return h("time", { datetime: d.toISOString(), title: absTime(d), text: relTime(d) });
  }
  function csvCell(v) {
    var s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;                    // spreadsheet formula injection guard
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(rows) { return rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n") + "\r\n"; }
  // Only http(s) URLs may become a link target. A server-supplied value such as "javascript:…" returns "".
  function safeUrl(u) {
    try { var x = new URL(String(u), location.origin); return x.protocol === "http:" || x.protocol === "https:" ? x.href : ""; } catch (e) { return ""; }
  }
  function debounce(fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; }

  /* ── Clipboard / download ─────────────────────────────────────────────────────────────────────── */
  function copyText(text) {
    function legacy() {
      try {
        var ta = h("textarea", { "aria-hidden": "true", tabindex: "-1" });
        ta.value = text; ta.className = "sr-only";
        document.body.appendChild(ta); ta.focus(); ta.select();
        var ok = document.execCommand("copy"); ta.remove(); return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacy(); });
    return Promise.resolve(legacy());
  }
  function download(filename, text, mime) {
    var url = URL.createObjectURL(new Blob([text], { type: mime || "text/plain" }));
    var a = h("a", { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* ── API wrapper: JSON in/out, readable errors, status on the Error ───────────────────────────── */
  function api(method, url, body, opts) {
    var o = { method: method, headers: {}, credentials: "same-origin" };
    if (method !== "GET" && method !== "HEAD") { o.headers["Content-Type"] = "application/json"; o.body = JSON.stringify(body || {}); }
    if (opts && opts.signal) o.signal = opts.signal;
    return fetch(url, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) {
          var e = new Error(j.error || (r.status === 401 ? "Sign in again to continue." : "Request failed (" + r.status + ")"));
          e.status = r.status; throw e;
        }
        return j;
      });
    }, function () { var e = new Error("Can't reach the dashboard server."); e.network = true; throw e; });
  }
  // Disable + spinner on a button while an async action runs. Resolves with the action's result; always restores.
  function busy(btn, work) {
    if (!btn) return work();
    btn.disabled = true; btn.classList.add("is-loading"); btn.setAttribute("aria-busy", "true");
    var done = function () { btn.disabled = false; btn.classList.remove("is-loading"); btn.removeAttribute("aria-busy"); };
    var p; try { p = Promise.resolve(work()); } catch (e) { done(); throw e; }
    return p.then(function (v) { done(); return v; }, function (e) { done(); throw e; });
  }

  /* ── ANSI → DOM (colour classes only; never markup) ───────────────────────────────────────────── */
  var ANSI_RE = /\x1b\[([0-9;]*)m/g, ANSI_OTHER = /\x1b\[[0-9;?]*[A-Za-z]/g;
  var SGR = { 1: "a-b", 2: "a-dim", 31: "a-red", 91: "a-red", 32: "a-green", 92: "a-green", 33: "a-yellow", 93: "a-yellow", 34: "a-blue", 94: "a-blue", 35: "a-magenta", 95: "a-magenta", 36: "a-cyan", 96: "a-cyan" };
  function ansi(text) {
    var frag = document.createDocumentFragment(), classes = [], last = 0, m;
    function push(s) {
      if (!s) return;
      s = s.replace(ANSI_OTHER, "");
      if (!s) return;
      if (!classes.length) { frag.appendChild(document.createTextNode(s)); return; }
      frag.appendChild(h("span", { class: classes.join(" "), text: s }));
    }
    ANSI_RE.lastIndex = 0;
    while ((m = ANSI_RE.exec(text))) {
      push(text.slice(last, m.index)); last = ANSI_RE.lastIndex;
      (m[1] === "" ? ["0"] : m[1].split(";")).forEach(function (c) {
        c = Number(c);
        if (c === 0 || c === 22 || c === 39) classes = [];
        else if (SGR[c] && classes.indexOf(SGR[c]) < 0) classes.push(SGR[c]);
      });
    }
    push(text.slice(last));
    return frag;
  }
  function stripAnsi(s) { return String(s).replace(ANSI_RE, "").replace(ANSI_OTHER, ""); }
  // log level of one line, for colouring and the "errors only" filter
  function logLevel(line) {
    if (/\b(ERROR|SEVERE|FATAL|FAILED|FAILURE|Exception|BUILD FAILURE)\b/.test(line)) return "err";
    if (/\b(WARN|WARNING)\b/.test(line)) return "warn";
    if (/\b(BUILD SUCCESS|PASSED|Tests run:.*Failures: 0, Errors: 0)\b/.test(line)) return "ok";
    if (/\bINFO\b/.test(line)) return "info";
    if (/\b(DEBUG|TRACE)\b/.test(line)) return "dbg";
    return "";
  }

  /* ── Empty states (inline illustrations) + skeletons ──────────────────────────────────────────── */
  function art(kind) {
    var s = svg("svg", { viewBox: "0 0 120 90", fill: "none", "aria-hidden": "true", focusable: "false" });
    var line = { stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round" };
    function p(name, a) { var o = Object.assign({}, line, a); return svg(name, o); }
    s.appendChild(p("rect", { x: 14, y: 12, width: 92, height: 62, rx: 8, opacity: 0.5 }));
    s.appendChild(p("path", { d: "M14 26h92", opacity: 0.5 }));
    if (kind === "chart") {
      s.appendChild(p("path", { d: "M28 62l16-16 14 9 20-24 14 12" }));
      s.appendChild(p("circle", { cx: 92, cy: 43, r: 3, fill: "currentColor" }));
    } else if (kind === "search") {
      s.appendChild(p("circle", { cx: 56, cy: 46, r: 13 })); s.appendChild(p("path", { d: "M66 56l14 12" }));
    } else if (kind === "image") {
      s.appendChild(p("circle", { cx: 44, cy: 42, r: 5 })); s.appendChild(p("path", { d: "M26 66l20-18 12 10 14-14 22 22" }));
    } else {
      s.appendChild(p("path", { d: "M30 42h28M30 52h44M30 62h20" })); s.appendChild(p("circle", { cx: 88, cy: 52, r: 9 })); s.appendChild(p("path", { d: "M84 52l3 3 6-6" }));
    }
    return s;
  }
  // { art, title, text, action: { label, href | onClick } }
  function emptyState(o) {
    var box = h("div", { class: "empty" });
    box.appendChild(art(o.art || "runs"));
    box.appendChild(h("h3", { text: o.title || "Nothing here yet" }));
    if (o.text) box.appendChild(h("p", { text: o.text }));
    if (o.action) {
      var a = o.action.href ? h("a", { class: "btn btn-primary", href: o.action.href, text: o.action.label }) : h("button", { class: "btn btn-primary", type: "button", text: o.action.label, onclick: o.action.onClick });
      box.appendChild(a);
    }
    return box;
  }
  function skeleton(lines) {
    var box = h("div", { "aria-hidden": "true" });
    for (var i = 0; i < (lines || 3); i++) box.appendChild(h("div", { class: "sk-line " + ["w80", "w60", "w40"][i % 3] }));
    return box;
  }
  function skeletonBlock() { return h("div", { class: "sk-block", "aria-hidden": "true" }); }

  /* ── Hover tooltip for charts (one shared node) ───────────────────────────────────────────────── */
  var tipNode = null;
  function tip(target, textOrFn) {
    function show(ev) {
      if (!tipNode) { tipNode = h("div", { class: "chart-tip", role: "tooltip" }); document.body.appendChild(tipNode); }
      tipNode.textContent = typeof textOrFn === "function" ? textOrFn() : textOrFn;
      tipNode.hidden = false;
      var r = target.getBoundingClientRect();
      var x = ev && ev.clientX != null && ev.type !== "focus" ? ev.clientX : r.left + r.width / 2;
      var y = ev && ev.clientY != null && ev.type !== "focus" ? ev.clientY : r.top;
      tipNode.style.left = Math.min(window.innerWidth - 270, Math.max(8, x + 12)) + "px";   // CSSOM write: allowed under the CSP
      tipNode.style.top = Math.max(8, y - 38) + "px";
    }
    function hide() { if (tipNode) tipNode.hidden = true; }
    target.addEventListener("mousemove", show); target.addEventListener("mouseleave", hide);
    target.addEventListener("focus", show); target.addEventListener("blur", hide);
  }

  window.UI = {
    h: h, append: append, clear: clear, svg: svg, icon: icon, badge: badge, statusInfo: statusInfo, isLive: isLive,
    fmtNum: fmtNum, fmtPct: fmtPct, fmtDuration: fmtDuration, relTime: relTime, absTime: absTime, timeEl: timeEl, toDate: toDate,
    toCsv: toCsv, safeUrl: safeUrl, debounce: debounce, copyText: copyText, download: download, api: api, busy: busy,
    ansi: ansi, stripAnsi: stripAnsi, logLevel: logLevel, emptyState: emptyState, skeleton: skeleton, skeletonBlock: skeletonBlock, tip: tip
  };
})();
