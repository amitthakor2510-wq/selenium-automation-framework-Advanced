/*
 * Overview dashboard (Console → Overview) and the Activity "Run events" feed.
 * app.js broadcasts the loaded results as the "console-data" event; shell.js broadcasts the polled runner runs as
 * "console-runs". This file only draws: it never fetches configuration and never writes anything.
 * All charts are hand-written inline SVG built with createElementNS; text always goes in via textContent.
 */
(function () {
  "use strict";
  var UI = window.UI, h = UI.h, svg = UI.svg;
  var $ = function (s) { return document.querySelector(s); };
  var state = { data: null, sf: null, hist: [], details: {}, runs: null };

  /* ── small charts ─────────────────────────────────────────────────────────────────────────────── */
  // "com.automation.tests.LoginTest.validLogin" -> "LoginTest.validLogin" (full name stays in the tooltip)
  function short(name) { var p = String(name || "").split("."); return p.length > 2 ? p.slice(-2).join(".") : String(name || ""); }
  function spark(values, tone) {
    var vals = values.filter(function (v) { return typeof v === "number"; });
    var s = svg("svg", { viewBox: "0 0 100 36", preserveAspectRatio: "none", class: "kpi-spark", "aria-hidden": "true", focusable: "false" });
    if (vals.length < 2) return s;
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals), span = max - min || 1;
    var pts = vals.map(function (v, i) { return [4 + (i * 92) / (vals.length - 1), 30 - ((v - min) / span) * 24]; });
    var line = pts.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ");
    s.appendChild(svg("path", { d: line + " L" + pts[pts.length - 1][0] + " 36 L" + pts[0][0] + " 36 Z", class: "sp-area" }));
    s.appendChild(svg("path", { d: line, class: "sp-line", "vector-effect": "non-scaling-stroke" }));
    return s;
  }
  function delta(cur, prev, o) {
    o = o || {};
    if (typeof cur !== "number" || typeof prev !== "number") return null;
    var d = Math.round((cur - prev) * 10) / 10;
    var el = h("span", { class: "kpi-delta" });
    if (d === 0) { el.textContent = "no change"; return el; }
    var up = d > 0, good = o.upIsGood ? up : !up;
    el.className += good ? " is-pass" : " is-fail";
    el.appendChild(h("span", { "aria-hidden": "true", text: up ? "▲" : "▼" }));
    el.appendChild(document.createTextNode((up ? "+" : "−") + Math.abs(o.pct ? Math.round((d / (prev || 1)) * 100) : d) + (o.pct ? "%" : o.unit || "") + " vs previous"));
    return el;
  }
  function kpi(o) {
    var tag = o.href ? "a" : "div";
    var el = h(tag, { class: "kpi" + (o.tone ? " is-" + o.tone : ""), href: o.href || null });
    el.appendChild(h("span", { class: "kpi-label", text: o.label }));
    el.appendChild(h("span", { class: "kpi-value", text: o.value }));
    if (o.delta) el.appendChild(o.delta); else if (o.sub) el.appendChild(h("span", { class: "kpi-delta", text: o.sub }));
    if (o.spark) el.appendChild(spark(o.spark));
    return el;
  }

  /* ── KPI row ──────────────────────────────────────────────────────────────────────────────────── */
  function renderKpis() {
    var row = $("#kpiRow"); UI.clear(row);
    var sf = state.sf || { total: 0 }, hist = state.hist.slice(-20), prev = hist.length > 1 ? hist[hist.length - 2] : null, last = hist[hist.length - 1];
    if (!sf.total) {
      row.appendChild(h("div", { class: "panel span-12", style: null }, UI.emptyState({ art: "chart", title: "No test results yet",
        text: "Run the tests — from the Test Hub, the Control Center, or mvn test on the command line — and this page fills with trends, failures and timings.", action: { label: "Open the Test Hub", href: "/hub" } })));
      row.className = "";
      return;
    }
    row.className = "kpi-row";
    var rate = Math.round((1000 * sf.passed) / sf.total) / 10;
    var dur = state.details.duration_s > 0 ? state.details.duration_s : last && last.dur;
    row.appendChild(kpi({ label: "Pass rate", value: UI.fmtPct(rate), tone: rate >= 95 ? "pass" : rate >= 80 ? "warn" : "fail", href: "#results",
      delta: prev ? delta(rate, prev.rate, { upIsGood: true, unit: " pts" }) : null, sub: "first recorded run", spark: hist.map(function (r) { return r.rate; }) }));
    row.appendChild(kpi({ label: "Tests in last run", value: UI.fmtNum(sf.total), sub: sf.passed + " passed · " + sf.skipped + " skipped",
      spark: hist.map(function (r) { return r.total; }) }));
    row.appendChild(kpi({ label: "Failures", value: UI.fmtNum(sf.failed), tone: sf.failed ? "fail" : "pass", href: "#results",
      delta: prev && typeof prev.failed === "number" ? delta(sf.failed, prev.failed, { upIsGood: false }) : null, sub: sf.failed ? "needs attention" : "all clear",
      spark: hist.map(function (r) { return r.failed; }) }));
    var durs = hist.map(function (r) { return r.dur; });
    row.appendChild(kpi({ label: "Run time", value: UI.fmtDuration(dur), delta: prev && typeof prev.dur === "number" && prev.dur > 0 && dur ? delta(dur, prev.dur, { upIsGood: false, pct: true }) : null, sub: "total test time", spark: durs }));
    var lastRun = (state.runs || []).filter(function (r) { return !UI.isLive(r.state); })[0];
    var when = h("span", { class: "kpi-value" }); when.appendChild(last ? UI.timeEl(last.t) : h("span", { text: "–" }));
    var k5 = h("div", { class: "kpi" }, [h("span", { class: "kpi-label", text: "Last recorded run" }), when, h("span", { class: "kpi-delta", text: hist.length + " run" + (hist.length === 1 ? "" : "s") + " in history" })]);
    row.appendChild(k5);
    if (lastRun) k5.setAttribute("data-last-run", lastRun.id);
  }

  /* ── Pass-rate trend: line + area, focusable points, text alternative ─────────────────────────── */
  function renderTrend() {
    var box = $("#trendChart"); UI.clear(box);
    var runs = state.hist.slice(-30);
    if (!runs.length) { box.appendChild(UI.emptyState({ art: "chart", title: "The trend starts with your first run", text: "Every recorded test run adds a point here.", action: { label: "Run a test", href: "/hub" } })); return; }
    var W = 720, H = 300, L = 36, R = 12, T = 12, B = 26, iw = W - L - R, ih = H - T - B;
    var rates = runs.map(function (r) { return r.rate; });
    var lo = Math.max(0, Math.floor((Math.min.apply(null, rates) - 5) / 10) * 10);
    if (lo > 80) lo = 80;
    var yOf = function (v) { return T + ih - ((v - lo) / (100 - lo)) * ih; };
    var xOf = function (i) { return L + (runs.length === 1 ? iw / 2 : (i * iw) / (runs.length - 1)); };
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, class: "chart", role: "img", "aria-label": "Pass rate over the last " + runs.length + " runs. Latest " + rates[rates.length - 1] + " percent. A data table follows." });
    var step = (100 - lo) / 4;
    for (var g = 0; g <= 4; g++) {
      var v = lo + g * step, y = yOf(v);
      s.appendChild(svg("line", { x1: L, x2: W - R, y1: y, y2: y, class: "chart-grid" }));
      var t = svg("text", { x: L - 8, y: y + 3.5, "text-anchor": "end", class: "chart-axis" }); t.textContent = Math.round(v) + "%"; s.appendChild(t);
    }
    if (lo < 95) s.appendChild(svg("line", { x1: L, x2: W - R, y1: yOf(95), y2: yOf(95), class: "chart-ref" }));
    var d = runs.map(function (r, i) { return (i ? "L" : "M") + xOf(i).toFixed(1) + " " + yOf(r.rate).toFixed(1); }).join(" ");
    if (runs.length > 1) {
      s.appendChild(svg("path", { d: d + " L" + xOf(runs.length - 1) + " " + (T + ih) + " L" + xOf(0) + " " + (T + ih) + " Z", class: "chart-area" }));
      s.appendChild(svg("path", { d: d, class: "chart-line" }));
    }
    [0, Math.floor((runs.length - 1) / 2), runs.length - 1].filter(function (v, i, a) { return a.indexOf(v) === i; }).forEach(function (i) {
      var d0 = UI.toDate(runs[i].t);
      var tx = svg("text", { x: xOf(i), y: H - 6, "text-anchor": i === 0 && runs.length > 1 ? "start" : i === runs.length - 1 && runs.length > 1 ? "end" : "middle", class: "chart-axis" });
      tx.textContent = d0 ? d0.toLocaleDateString(undefined, { month: "short", day: "numeric" }) : ""; s.appendChild(tx);
    });
    runs.forEach(function (r, i) {
      var tone = r.rate >= 95 ? "is-pass" : r.rate >= 80 ? "is-warn" : "is-fail";
      var label = UI.absTime(r.t) + " — " + r.rate + "%" + (typeof r.total === "number" ? " (" + r.passed + " of " + r.total + " passed, " + r.failed + " failed)" : "");
      var c = svg("circle", { cx: xOf(i), cy: yOf(r.rate), r: runs.length > 20 ? 3 : 4, class: "chart-pt " + tone, tabindex: "0", "aria-label": label });
      UI.tip(c, label); s.appendChild(c);
    });
    box.appendChild(s);
    var tbl = h("table", {}, [h("caption", { text: "Pass rate per recorded run" }), h("thead", {}, h("tr", {}, ["Run time", "Pass rate", "Failed"].map(function (x) { return h("th", { scope: "col", text: x }); }))),
      h("tbody", {}, runs.map(function (r) { return h("tr", {}, [h("td", { text: UI.absTime(r.t) }), h("td", { text: r.rate + "%" }), h("td", { text: String(r.failed == null ? "" : r.failed) })]); }))]);
    box.appendChild(h("div", { class: "sr-only" }, tbl));   // a <div> clips reliably; a <table> would still widen the page
    box.appendChild(h("div", { class: "chart-meta" }, [h("span", { text: runs.length + " run" + (runs.length === 1 ? "" : "s") + " · latest " + rates[rates.length - 1] + "% · best " + Math.max.apply(null, rates) + "% · worst " + Math.min.apply(null, rates) + "%" }),
      h("span", { class: "legend" }, [h("span", {}, [h("i", { class: "l-pass" }), "≥ 95%"]), h("span", {}, [h("i", { class: "l-warn" }), "≥ 80%"]), h("span", {}, [h("i", { class: "l-fail" }), "< 80%"])])]));
  }

  /* ── Run-time trend (bars + median) ───────────────────────────────────────────────────────────── */
  function renderDurations() {
    var box = $("#durChart"); UI.clear(box);
    var runs = state.hist.filter(function (r) { return typeof r.dur === "number" && r.dur > 0; }).slice(-30);
    if (runs.length < 2) { box.appendChild(h("div", { class: "chart-empty", text: runs.length ? "Run-time trend appears after two timed runs." : "Timings come from target/surefire-reports once a run has been recorded." })); return; }
    var W = 560, H = 170, L = 40, R = 8, T = 10, B = 8, ih = H - T - B;
    var max = Math.max.apply(null, runs.map(function (r) { return r.dur; })) * 1.1;
    var sorted = runs.map(function (r) { return r.dur; }).sort(function (a, b) { return a - b; });
    var med = sorted[Math.floor(sorted.length / 2)];
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, class: "chart", role: "img", "aria-label": "Total test time for the last " + runs.length + " runs; median " + UI.fmtDuration(med) });
    [0, 0.5, 1].forEach(function (f) {
      var y = T + ih - f * ih; s.appendChild(svg("line", { x1: L, x2: W - R, y1: y, y2: y, class: "chart-grid" }));
      var t = svg("text", { x: L - 6, y: y + 3.5, "text-anchor": "end", class: "chart-axis" }); t.textContent = UI.fmtDuration(max * f); s.appendChild(t);
    });
    var slot = (W - L - R) / runs.length, bw = Math.max(3, Math.min(24, slot * 0.66));
    runs.forEach(function (r, i) {
      var bh = Math.max(2, (r.dur / max) * ih), label = UI.absTime(r.t) + " — " + UI.fmtDuration(r.dur);
      var rect = svg("rect", { x: L + i * slot + (slot - bw) / 2, y: T + ih - bh, width: bw, height: bh, class: "chart-bar is-dur", tabindex: "0", "aria-label": label });
      UI.tip(rect, label); s.appendChild(rect);
    });
    s.appendChild(svg("line", { x1: L, x2: W - R, y1: T + ih - (med / max) * ih, y2: T + ih - (med / max) * ih, class: "chart-median" }));
    box.appendChild(s);
    box.appendChild(h("div", { class: "chart-meta" }, [h("span", { text: "median " + UI.fmtDuration(med) + " · latest " + UI.fmtDuration(runs[runs.length - 1].dur) })]));
  }

  /* ── Outcome donut ────────────────────────────────────────────────────────────────────────────── */
  function renderDonut() {
    var box = $("#donutBox"); UI.clear(box);
    var sf = state.sf;
    if (!sf || !sf.total) { box.appendChild(UI.emptyState({ art: "chart", title: "Nothing to break down", text: "Outcome counts appear after a run." })); return; }
    var parts = [["Passed", sf.passed, "pass"], ["Failed", sf.failed, "fail"], ["Skipped", sf.skipped, "skip"]];
    var s = svg("svg", { viewBox: "0 0 100 100", class: "donut", width: 132, height: 132, role: "img", "aria-label": sf.passed + " passed, " + sf.failed + " failed, " + sf.skipped + " skipped" });
    s.appendChild(svg("circle", { cx: 50, cy: 50, r: 38, fill: "none", "stroke-width": 12, class: "donut-track" }));
    var off = 0;
    parts.forEach(function (p) {
      if (!p[1]) return;
      var len = (100 * p[1]) / sf.total;
      s.appendChild(svg("circle", { cx: 50, cy: 50, r: 38, fill: "none", "stroke-width": 12, class: "seg-" + p[2], pathLength: 100, "stroke-dasharray": len + " " + (100 - len), "stroke-dashoffset": -off, transform: "rotate(-90 50 50)" }));
      off += len;
    });
    var t = svg("text", { x: 50, y: 55, "text-anchor": "middle", class: "donut-text" }); t.textContent = Math.round((1000 * sf.passed) / sf.total) / 10 + "%"; s.appendChild(t);
    var cls = { pass: "l-pass", fail: "l-fail", skip: "l-skip" };
    var ul = h("ul", {}, parts.map(function (p) { return h("li", {}, [h("i", { class: "sw " + cls[p[2]] }), p[0], h("span", { class: "v", text: UI.fmtNum(p[1]) })]); }));
    box.appendChild(h("div", { class: "donut-wrap" }, [s, h("div", { class: "donut-legend" }, ul)]));
    // Which classes fail most: the part of the breakdown you can act on.
    var bad = (sf.by_class || []).filter(function (c) { return c.failed > 0; }).sort(function (a, b) { return b.failed - a.failed; }).slice(0, 4);
    if (bad.length) {
      box.appendChild(h("p", { class: "plan-title", text: "Most failures by class" }));
      var max = bad[0].failed;
      bad.forEach(function (c) {
        var bar = svg("svg", { viewBox: "0 0 100 4", preserveAspectRatio: "none", class: "slow-bar", "aria-hidden": "true" });
        bar.appendChild(svg("rect", { x: 0, y: 0, width: 100, height: 4, class: "bar-bg" }));
        bar.appendChild(svg("rect", { x: 0, y: 0, width: (100 * c.failed) / max, height: 4, class: "bar-fg", fill: "var(--fail)" }));
        box.appendChild(h("div", { class: "slow-row" }, [h("div", { class: "slow-top" }, [h("span", { class: "slow-name", text: short(c.class), title: c.class }), h("span", { class: "slow-time", text: c.failed + " failed" })]), bar]));
      });
    }
  }

  /* ── Recent runs / run events / flaky ─────────────────────────────────────────────────────────── */
  function runDuration(r) {
    var a = UI.toDate(r.startedAt), b = UI.toDate(r.finishedAt);
    return a && b ? (b - a) / 1000 : null;
  }
  function renderRecent() {
    var box = $("#recentRuns"); UI.clear(box);
    var runs = (state.runs || []).slice(0, 6);
    if (!runs.length) { box.appendChild(UI.emptyState({ art: "runs", title: "No runs started from here yet", text: "Pick a ready-made test in the Test Hub, or build your own with the Wizard.", action: { label: "Open the Test Hub", href: "/hub" } })); return; }
    var head = h("tr", {}, ["Run", "Status", "Result", "Started", "Duration"].map(function (x, i) { return h("th", { scope: "col", class: i === 4 ? "num" : "", text: x }); }));
    var body = h("tbody", {}, runs.map(function (r) {
      var c = r.counts || {}, res = r.headline || (typeof c.total === "number" ? c.passed + " / " + c.total + " passed" : "–");
      return h("tr", {}, [
        h("td", {}, [h("a", { class: "tbl-link", href: "#runs/" + r.id, text: r.name || r.id }), h("span", { class: "sub", text: (r.type || "") + (r.site ? " · " + r.site : "") })]),
        h("td", {}, UI.badge(UI.isLive(r.state) ? r.state : (r.verdict || r.state))), h("td", { class: "ellip sm", title: res, text: res }),
        h("td", {}, UI.timeEl(r.startedAt || r.createdAt)), h("td", { class: "num", text: UI.fmtDuration(runDuration(r)) })]);
    }));
    box.appendChild(h("div", { class: "tbl-wrap" }, h("table", { class: "tbl" }, [h("caption", { class: "sr-only", text: "Recent runs" }), h("thead", {}, head), body])));
  }
  function renderEvents() {
    var box = $("#runEvents"); if (!box) return; UI.clear(box);
    var runs = (state.runs || []).slice(0, 25);
    if (!runs.length) { box.appendChild(UI.emptyState({ art: "runs", title: "No run events yet", text: "Runs you start from the dashboard are listed here.", action: { label: "Start a run", href: "/hub" } })); return; }
    var ul = h("ul", { class: "mini-list" });
    runs.forEach(function (r) {
      ul.appendChild(h("li", {}, [UI.badge(UI.isLive(r.state) ? r.state : (r.verdict || r.state)),
        h("span", { class: "grow" }, [h("a", { class: "tbl-link", href: "#runs/" + r.id, text: r.name || r.id }), h("span", { class: "sub txt-muted", text: " " + (r.startedBy ? "by " + r.startedBy : "") })]), h("span", { class: "meta" }, UI.timeEl(r.finishedAt || r.createdAt))]));
    });
    box.appendChild(ul);
  }
  function renderFlaky() {
    var box = $("#overviewFlaky"); UI.clear(box);
    var items = ((state.data && state.data.stability) || []).filter(function (t) { return t.kind === "flaky" || t.kind === "consistent" || t.kind === "new"; }).slice(0, 5);
    if (!items.length) { box.appendChild(h("div", { class: "ok-state" }, [h("span", { class: "ok-mark" }, UI.icon("check", { size: 18, stroke: 2.6 })), h("span", {}, ["No unstable tests", h("small", { text: "Nothing has flip-flopped or kept failing." })])])); return; }
    var ul = h("ul", { class: "mini-list" });
    items.forEach(function (t) {
      var kind = t.kind === "flaky" ? "flaky" : t.kind === "consistent" ? "always failing" : "new failure";
      var ticks = h("span", { class: "dd-sparkline", "aria-label": "recent outcomes" }, (t.recent || []).map(function (st) { return h("span", { class: "dd-tick " + (st === "pass" ? "pass" : st === "fail" ? "fail" : "skip"), title: st }); }));
      ul.appendChild(h("li", {}, [h("span", { class: "grow" }, [h("span", { class: "stab-kind is-" + (t.kind === "flaky" ? "flaky" : "new"), text: kind }), " ", h("span", { title: t.test || "", text: short(t.test) })]), ticks]));
    });
    box.appendChild(ul);
  }

  function renderAll() { renderKpis(); renderTrend(); renderDurations(); renderDonut(); renderRecent(); renderEvents(); renderFlaky(); }
  window.addEventListener("console-data", function (e) {
    state.data = e.detail.data; state.sf = e.detail.sf; state.hist = e.detail.hist || []; state.details = e.detail.details || {};
    renderAll();
  });
  window.addEventListener("console-runs", function (e) { state.runs = e.detail.runs || []; renderRecent(); renderEvents(); renderKpis(); });
  var resizeT; window.addEventListener("console-density-change", function () { clearTimeout(resizeT); resizeT = setTimeout(renderAll, 50); });
  window.ConsoleOverview = { render: renderAll };
})();
