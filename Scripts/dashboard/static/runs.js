/*
 * Runs (Console → Runs): the table of every run started from this dashboard, a detail page per run and a
 * run-to-run comparison. Routes (all inside the Console's hash router):
 *   #runs                      table
 *   #runs/<run id>             detail (Overview · Steps · Log · Evidence)
 *   #runs/compare/<a>/<b>      comparison of two runs
 * Data comes only from existing read endpoints plus /api/runs/<id>/detail and /evidence/<file>. The only write
 * this page can make is "cancel" on a run in progress, behind a confirmation. Text is always set with
 * textContent (via UI.h); there is no innerHTML.
 */
(function () {
  "use strict";
  var UI = window.UI, h = UI.h, icon = UI.icon;
  var root = document.getElementById("runsRoot");
  if (!root) return;

  var LS_FILTERS = "dashboard-runs-filters", LS_VIEWS = "dashboard-run-views";
  var state = { runs: [], loaded: false, error: null, q: "", status: "all", type: "all", site: "all", range: "all", sortKey: "started", sortDir: -1, page: 1, size: 10, selected: {} };
  var teardown = null;      // stops timers of the view being left
  var active = false;

  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  (function restore() {
    var f = lsGet(LS_FILTERS);
    if (f && typeof f === "object") ["status", "type", "site", "range"].forEach(function (k) { if (typeof f[k] === "string") state[k] = f[k].slice(0, 40); });
    if (f && [10, 25, 50].indexOf(f.size) >= 0) state.size = f.size;
  })();
  function persist() { lsSet(LS_FILTERS, { status: state.status, type: state.type, site: state.site, range: state.range, size: state.size }); }

  function statusOf(r) { return UI.isLive(r.state) ? r.state : (r.verdict || r.state || "unknown"); }
  function durationOf(r) { var a = UI.toDate(r.startedAt), b = UI.toDate(r.finishedAt); return a && b ? Math.max(0, (b - a) / 1000) : null; }
  function startedMs(r) { var d = UI.toDate(r.startedAt || r.createdAt); return d ? d.getTime() : 0; }
  function runById(id) { return state.runs.filter(function (r) { return r.id === id; })[0]; }
  var RANGES = { all: [0, "Any time"], "24h": [86400e3, "Last 24 hours"], "7d": [7 * 86400e3, "Last 7 days"], "30d": [30 * 86400e3, "Last 30 days"] };
  var STATUS_OPTS = [["all", "All statuses"], ["passed", "Passed"], ["failed", "Failed"], ["error", "Error"], ["timeout", "Timed out"], ["running", "Running"], ["queued", "Queued"], ["cancelled", "Cancelled"], ["no-tests", "No results"]];

  /* ── Data ─────────────────────────────────────────────────────────────────────────────────────── */
  function load() {
    return UI.api("GET", "/api/runs").then(function (d) { state.runs = d.runs || []; state.loaded = true; state.error = null; }, function (e) { state.error = e.message; state.loaded = true; });
  }
  window.addEventListener("console-runs", function (e) {
    state.runs = e.detail.runs || []; state.loaded = true;
    if (active && route().kind === "list") renderList(true);
  });

  /* ── Routing ──────────────────────────────────────────────────────────────────────────────────── */
  function route() {
    var parts = (location.hash || "").slice(1).split("/");
    if (parts[0] !== "runs") return { kind: "none" };
    if (parts[1] === "compare" && parts[2] && parts[3]) return { kind: "compare", a: parts[2], b: parts[3] };
    if (parts[1] && /^[0-9a-f-]+$/.test(parts[1])) return { kind: "detail", id: parts[1], tab: parts[2] || "overview" };
    return { kind: "list" };
  }
  function go(hash) { location.hash = hash; }
  function mount() {
    if (teardown) { teardown(); teardown = null; }
    var r = route();
    active = r.kind !== "none";
    if (!active) return;
    UI.clear(root);
    if (r.kind === "detail") renderDetail(r.id, r.tab);
    else if (r.kind === "compare") renderCompare(r.a, r.b);
    else { renderList(false); load().then(function () { if (route().kind === "list") renderList(true); }); }
  }
  window.addEventListener("console-tab", function (e) { if (e.detail.tab === "runs") mount(); else { active = false; if (teardown) { teardown(); teardown = null; } } });
  window.addEventListener("console-density-change", function () { /* CSS handles spacing; nothing to redraw */ });

  /* ── List ─────────────────────────────────────────────────────────────────────────────────────── */
  function filtered() {
    var q = state.q.trim().toLowerCase(), now = Date.now(), span = RANGES[state.range] ? RANGES[state.range][0] : 0;
    var rows = state.runs.filter(function (r) {
      if (state.status !== "all" && statusOf(r) !== state.status) return false;
      if (state.type !== "all" && r.type !== state.type) return false;
      if (state.site !== "all" && r.site !== state.site) return false;
      if (span && now - startedMs(r) > span) return false;
      if (q && (r.name + " " + r.id + " " + (r.startedBy || "") + " " + (r.site || "") + " " + (r.headline || "")).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var k = state.sortKey, dir = state.sortDir;
    function val(r) { return k === "name" ? (r.name || "").toLowerCase() : k === "status" ? statusOf(r) : k === "duration" ? (durationOf(r) == null ? -1 : durationOf(r)) : startedMs(r); }
    return rows.sort(function (x, y) { var a = val(x), b = val(y); return (a < b ? -1 : a > b ? 1 : 0) * dir || y.id.localeCompare(x.id); });
  }
  function distinct(key) { var seen = {}; state.runs.forEach(function (r) { if (r[key]) seen[r[key]] = 1; }); return Object.keys(seen).sort(); }

  function select(id, label, opts, value, onChange) {
    var s = h("select", { id: id, "aria-label": label });
    opts.forEach(function (o) { s.appendChild(h("option", { value: o[0], text: o[1] })); });
    s.value = value; if (s.value !== value) s.value = opts[0][0];
    s.addEventListener("change", function () { onChange(s.value); });
    return s;
  }

  var listParts = null;
  function renderList(dataOnly) {
    if (dataOnly && listParts) { fillTable(); return; }
    UI.clear(root);
    var cmpBtn = h("button", { class: "btn", type: "button", disabled: true, text: "Compare selected" });
    cmpBtn.addEventListener("click", function () { var ids = Object.keys(state.selected); if (ids.length === 2) go("runs/compare/" + ids.sort().join("/")); });
    var exportBtn = h("button", { class: "btn", type: "button" }, [icon("download", { size: 14 }), "Export CSV"]);
    exportBtn.addEventListener("click", exportCsv);
    root.appendChild(h("div", { class: "page-head" }, [h("div", {}, [h("h1", { text: "Runs" }), h("p", { text: "Every run started from this dashboard. Open one for its timeline, steps, log and screenshots; tick two to compare them." })]),
      h("div", { class: "page-actions" }, [cmpBtn, exportBtn, h("a", { class: "btn btn-primary", href: "/hub", text: "New run" })])]));

    var panel = h("section", { class: "panel", "aria-label": "Runs table" });
    var search = h("input", { type: "search", "data-search": "", class: "grow filter-input", placeholder: "Search runs…", "aria-label": "Search runs", autocomplete: "off", spellcheck: "false" });
    search.value = state.q;
    search.addEventListener("input", UI.debounce(function () { state.q = search.value; state.page = 1; fillTable(); }, 120));
    var statusSel = select("runStatus", "Filter by status", STATUS_OPTS, state.status, function (v) { state.status = v; state.page = 1; persist(); fillTable(); });
    var typeSel = select("runType", "Filter by test type", [["all", "All types"]].concat(distinct("type").map(function (t) { return [t, t]; })), state.type, function (v) { state.type = v; state.page = 1; persist(); fillTable(); });
    var siteSel = select("runSite", "Filter by site", [["all", "All sites"]].concat(distinct("site").map(function (t) { return [t, t]; })), state.site, function (v) { state.site = v; state.page = 1; persist(); fillTable(); });
    var rangeSel = select("runRange", "Filter by date", Object.keys(RANGES).map(function (k) { return [k, RANGES[k][1]]; }), state.range, function (v) { state.range = v; state.page = 1; persist(); fillTable(); });
    var clear = h("button", { class: "btn btn-ghost btn-small", type: "button", text: "Clear filters" });
    clear.addEventListener("click", function () { state.q = ""; state.status = state.type = state.site = state.range = "all"; state.page = 1; persist(); renderList(false); });
    var density = h("div", { class: "seg", role: "group", "aria-label": "Row density" }, ["comfortable", "compact"].map(function (d) {
      var b = h("button", { type: "button", class: "seg-btn", "data-density": d, text: d === "compact" ? "Compact" : "Comfortable", "aria-pressed": String(window.ConsoleTheme.density() === d) });
      b.addEventListener("click", function () { window.ConsoleTheme.setDensity(d); window.dispatchEvent(new CustomEvent("console-density-change", { detail: { density: d } })); Array.prototype.forEach.call(density.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); }); });
      return b;
    }));
    panel.appendChild(h("div", { class: "tbl-toolbar" }, [search, statusSel, typeSel, siteSel, rangeSel, clear, h("span", { class: "tb-spacer" }), density]));
    panel.appendChild(viewsBar());
    var picks = h("div", { class: "compare-pick", hidden: true, role: "status" });
    var tableBox = h("div", { class: "tbl-wrap is-tall" });
    var pager = h("div", { class: "pager" });
    panel.appendChild(picks); panel.appendChild(tableBox); panel.appendChild(pager);
    root.appendChild(panel);
    listParts = { cmpBtn: cmpBtn, tableBox: tableBox, pager: pager, picks: picks, search: search, selects: { status: statusSel, type: typeSel, site: siteSel, range: rangeSel } };
    fillTable();
  }

  function viewsBar() {
    var sel = h("select", { "aria-label": "Saved views" }, h("option", { value: "", text: "Saved views…" }));
    var del = h("button", { class: "btn btn-ghost btn-small", type: "button", text: "Delete", disabled: true });
    function fillSel(pick) {
      UI.clear(sel); sel.appendChild(h("option", { value: "", text: "Saved views…" }));
      (lsGet(LS_VIEWS) || []).forEach(function (v) { sel.appendChild(h("option", { value: v.name, text: v.name })); });
      sel.value = pick || ""; del.disabled = !sel.value;
    }
    sel.addEventListener("change", function () {
      var v = (lsGet(LS_VIEWS) || []).filter(function (x) { return x.name === sel.value; })[0];
      del.disabled = !v;
      if (!v) return;
      state.q = String(v.q || "").slice(0, 80);
      ["status", "type", "site", "range"].forEach(function (k) { state[k] = String(v[k] || "all").slice(0, 40); });
      state.page = 1; persist(); renderList(false);
    });
    var save = h("button", { class: "btn btn-small", type: "button", text: "Save current…" });
    save.addEventListener("click", function () {
      window.Shell.prompt({ title: "Save this view", label: "Name it — it keeps the search and all four filters.", placeholder: "e.g. Failed this week", maxLength: 40 }).then(function (name) {
        if (!name) return;
        var list = (lsGet(LS_VIEWS) || []).filter(function (x) { return x.name !== name; }).slice(0, 19);
        list.push({ name: name, q: state.q, status: state.status, type: state.type, site: state.site, range: state.range });
        lsSet(LS_VIEWS, list); fillSel(name); window.Shell.toast("Saved view “" + name + "”", "ok");
      });
    });
    del.addEventListener("click", function () {
      var name = sel.value; if (!name) return;
      window.Shell.confirm({ title: "Delete saved view?", message: "Delete “" + name + "”?", confirmLabel: "Delete", danger: true }).then(function (ok) {
        if (!ok) return; lsSet(LS_VIEWS, (lsGet(LS_VIEWS) || []).filter(function (x) { return x.name !== name; })); fillSel();
      });
    });
    var link = h("button", { class: "btn btn-ghost btn-small", type: "button", text: "Copy link" });
    link.addEventListener("click", function () { UI.copyText(location.origin + location.pathname + "#runs").then(function (ok) { window.Shell.toast(ok ? "Link copied" : "Couldn't copy — copy the address bar", ok ? "ok" : "error"); }); });
    fillSel();
    return h("div", { class: "tbl-toolbar views-bar", "aria-label": "Saved views" }, [h("span", { class: "views-label", text: "Views" }), sel, save, del, link]);
  }

  function fillTable() {
    var p = listParts; if (!p) return;
    var rows = filtered(), total = rows.length, pages = Math.max(1, Math.ceil(total / state.size));
    if (state.page > pages) state.page = pages;
    var slice = rows.slice((state.page - 1) * state.size, state.page * state.size);
    UI.clear(p.tableBox);
    if (!state.loaded) { p.tableBox.appendChild(UI.skeleton(6)); UI.clear(p.pager); return; }
    if (state.error && !state.runs.length) {
      p.tableBox.appendChild(UI.emptyState({ art: "search", title: "Couldn't load runs", text: state.error })); UI.clear(p.pager); return;
    }
    if (!state.runs.length) {
      p.tableBox.appendChild(UI.emptyState({ art: "runs", title: "No runs yet", text: "Start your first run from the Test Hub. Every run lands here with its log, steps and screenshots.", action: { label: "Open the Test Hub", href: "/hub" } }));
      UI.clear(p.pager); return;
    }
    if (!total) {
      p.tableBox.appendChild(UI.emptyState({ art: "search", title: "No runs match these filters", text: "Loosen a filter or clear them all.", action: { label: "Clear filters", onClick: function () { state.q = ""; state.status = state.type = state.site = state.range = "all"; persist(); renderList(false); } } }));
      UI.clear(p.pager); return;
    }
    function th(key, label, num) {
      var on = state.sortKey === key;
      var b = h("button", { type: "button", text: label });
      b.addEventListener("click", function () { if (state.sortKey === key) state.sortDir *= -1; else { state.sortKey = key; state.sortDir = key === "name" ? 1 : -1; } fillTable(); });
      return h("th", { class: "sortable" + (num ? " num" : ""), scope: "col", "aria-sort": on ? (state.sortDir < 0 ? "descending" : "ascending") : "none" }, b);
    }
    var all = h("input", { type: "checkbox", "aria-label": "Select all runs on this page" });
    all.checked = slice.length > 0 && slice.every(function (r) { return state.selected[r.id]; });
    all.addEventListener("change", function () { slice.forEach(function (r) { if (all.checked) state.selected[r.id] = 1; else delete state.selected[r.id]; }); fillTable(); });
    var head = h("tr", {}, [h("th", { scope: "col" }, all), th("name", "Run"), th("status", "Status"), h("th", { scope: "col", text: "Type" }), h("th", { scope: "col", text: "Site" }), h("th", { scope: "col", text: "Result" }), th("started", "Started"), th("duration", "Duration", true), h("th", { scope: "col", text: "By" })]);
    var tbody = h("tbody");
    slice.forEach(function (r) {
      var cb = h("input", { type: "checkbox", "aria-label": "Select run " + (r.name || r.id) });
      cb.checked = !!state.selected[r.id];
      cb.addEventListener("change", function () { if (cb.checked) state.selected[r.id] = 1; else delete state.selected[r.id]; fillTable(); });
      var c = r.counts || {};
      var result = h("td", { class: "ellip", title: r.headline || "" }, typeof c.total === "number" && c.total ? [miniBar(c), h("span", { class: "sub", text: c.passed + " passed · " + c.failed + " failed · " + c.skipped + " skipped" })] : (r.message || r.headline || "–"));
      tbody.appendChild(h("tr", { class: state.selected[r.id] ? "is-selected" : "" }, [h("td", {}, cb),
        h("td", {}, [h("a", { class: "tbl-link", href: "#runs/" + r.id, text: r.name || r.id }), h("span", { class: "sub mono", text: r.id })]),
        h("td", {}, UI.badge(statusOf(r))), h("td", { text: r.type || "–" }), h("td", { text: r.site || "–" }), result,
        h("td", {}, UI.timeEl(r.startedAt || r.createdAt)), h("td", { class: "num", text: UI.fmtDuration(durationOf(r)) }), h("td", { text: r.startedBy || "–" })]));
    });
    p.tableBox.appendChild(h("table", { class: "tbl" }, [h("caption", { class: "sr-only", text: "Runs, " + total + " shown" }), h("thead", {}, head), tbody]));
    // pager
    UI.clear(p.pager);
    var from = (state.page - 1) * state.size + 1;
    p.pager.appendChild(h("span", { "aria-live": "polite", text: "Showing " + from + "–" + (from + slice.length - 1) + " of " + total + (total !== state.runs.length ? " (filtered from " + state.runs.length + ")" : "") }));
    var size = select("runPageSize", "Rows per page", [["10", "10 per page"], ["25", "25 per page"], ["50", "50 per page"]], String(state.size), function (v) { state.size = Number(v); state.page = 1; persist(); fillTable(); });
    var prev = h("button", { class: "btn btn-small", type: "button", text: "Previous", disabled: state.page <= 1 }), next = h("button", { class: "btn btn-small", type: "button", text: "Next", disabled: state.page >= pages });
    prev.addEventListener("click", function () { state.page--; fillTable(); }); next.addEventListener("click", function () { state.page++; fillTable(); });
    p.pager.appendChild(h("span", { class: "page-actions" }, [size, prev, h("span", { text: "Page " + state.page + " / " + pages }), next]));
    // compare bar
    var ids = Object.keys(state.selected).filter(function (id) { return runById(id); });
    state.selected = {}; ids.forEach(function (id) { state.selected[id] = 1; });
    p.cmpBtn.disabled = ids.length !== 2;
    p.picks.hidden = !ids.length;
    p.picks.textContent = ids.length === 2 ? "2 runs selected — press “Compare selected”." : ids.length + " selected — tick exactly two runs to compare them.";
  }
  function miniBar(c) {
    var bar = h("span", { class: "tl-bar", role: "img", "aria-label": c.passed + " passed, " + c.failed + " failed, " + c.skipped + " skipped" });
    [["b-pass", c.passed], ["b-fail", c.failed], ["b-skip", c.skipped]].forEach(function (p) { if (p[1]) { var i = h("i", { class: p[0] }); i.style.width = (100 * p[1] / c.total) + "%"; bar.appendChild(i); } });
    return bar;
  }
  function exportCsv() {
    var rows = filtered(); if (!rows.length) { window.Shell.toast("Nothing to export — no runs match.", "error"); return; }
    var out = [["id", "name", "type", "site", "status", "total", "passed", "failed", "skipped", "started", "duration_s", "started_by"]];
    rows.forEach(function (r) { var c = r.counts || {}; out.push([r.id, r.name, r.type, r.site || "", statusOf(r), c.total, c.passed, c.failed, c.skipped, r.startedAt || r.createdAt || "", durationOf(r) == null ? "" : durationOf(r), r.startedBy || ""]); });
    UI.download("runs-" + new Date().toISOString().slice(0, 10) + ".csv", UI.toCsv(out), "text/csv;charset=utf-8");
  }

  /* ── Detail ───────────────────────────────────────────────────────────────────────────────────── */
  var TABS = [["overview", "Overview"], ["steps", "Steps"], ["log", "Log"], ["evidence", "Evidence"]];
  function renderDetail(id, tab) {
    var cur = { run: runById(id) || null, results: null, detail: null, tab: TABS.some(function (t) { return t[0] === tab; }) ? tab : "overview" };
    var timers = [], dead = false;
    teardown = function () { dead = true; timers.forEach(clearTimeout); };
    var header = h("div"), tabsEl = h("div", { class: "tablist", role: "tablist", "aria-label": "Run sections" }), body = h("div");
    var panel = h("section", { class: "panel" }, [header, tabsEl, body]);
    root.appendChild(h("a", { class: "back-link", href: "#runs" }, [icon("arrow-left", { size: 14 }), "All runs"]));
    root.appendChild(panel);
    var logv = null;

    function paintHeader() {
      UI.clear(header);
      var r = cur.run;
      if (!r) { header.appendChild(h("div", { class: "run-head" }, h("h2", { text: "Loading run…" }))); return; }
      var live = UI.isLive(r.state);
      var tgt = (cur.detail && cur.detail.spec && cur.detail.spec.target) || {};
      var listed = runById(id) || {};
      var site = r.site || listed.site || tgt.site, browser = r.browser || listed.browser || tgt.browser;
      var actions = h("div", { class: "page-actions" });
      var copy = h("button", { class: "btn btn-small", type: "button" }, [icon("copy", { size: 13 }), "Copy link"]);
      copy.addEventListener("click", function () { UI.copyText(location.href).then(function (ok) { window.Shell.toast(ok ? "Link copied" : "Couldn't copy", ok ? "ok" : "error"); }); });
      actions.appendChild(copy);
      if (r.reportLink) actions.appendChild(h("a", { class: "btn btn-small", href: r.reportLink, target: "_blank", rel: "noopener noreferrer" }, [icon("external", { size: 13 }), "Summary"]));
      actions.appendChild(h("a", { class: "btn btn-small", href: "/api/runs/" + id + "/files/run.log", download: id + ".log" }, [icon("download", { size: 13 }), "Log"]));
      if (live) {
        var stop = h("button", { class: "btn btn-danger btn-small", type: "button", text: "Stop run" });
        stop.addEventListener("click", function () {
          window.Shell.confirm({ title: "Stop this run?", message: "The run will be cancelled. Results so far are kept.", confirmLabel: "Stop run", danger: true }).then(function (ok) {
            if (!ok) return;
            UI.busy(stop, function () { return UI.api("POST", "/api/runs/" + id + "/cancel", {}); }).then(function () { window.Shell.toast("Stop requested", "ok"); refresh(); }, function (e) { window.Shell.toast(e.message, "error"); });
          });
        });
        actions.appendChild(stop);
      }
      var others = state.runs.filter(function (x) { return x.id !== id; }).slice(0, 15);
      if (others.length) {
        var cmp = h("select", { "aria-label": "Compare with another run" }, h("option", { value: "", text: "Compare with…" }));
        others.forEach(function (x) { cmp.appendChild(h("option", { value: x.id, text: (x.name || x.id) + " · " + UI.relTime(x.startedAt || x.createdAt) })); });
        cmp.addEventListener("change", function () { if (cmp.value) go("runs/compare/" + [id, cmp.value].sort().join("/")); });
        actions.appendChild(cmp);
      }
      header.appendChild(h("div", { class: "run-head" }, [h("div", {}, [
        h("h2", {}, [r.name || id, UI.badge(statusOf(r)), live ? h("span", { class: "live-dot", "aria-hidden": "true" }) : null]),
        h("div", { class: "run-meta" }, [meta("Run", id), meta("Type", r.type || "–"), site ? meta("Site", site) : null, browser ? meta("Browser", browser) : null, meta("By", r.startedBy || "–"),
          h("span", {}, [h("b", { text: "Started " }), UI.timeEl(r.startedAt || r.createdAt)]), meta("Duration", UI.fmtDuration(durationOf(r)))])]), actions]));
    }
    function meta(k, v) { return h("span", {}, [h("b", { text: k + " " }), h("span", { class: k === "Run" ? "mono" : "", text: v })]); }
    function paintTabs() {
      UI.clear(tabsEl);
      TABS.forEach(function (t, i) {
        var b = h("button", { role: "tab", type: "button", id: "runtab-" + t[0], "aria-selected": String(cur.tab === t[0]), tabindex: cur.tab === t[0] ? "0" : "-1", "aria-controls": "runpanel", text: t[1] });
        b.addEventListener("click", function () { cur.tab = t[0]; history.replaceState(null, "", "#runs/" + id + (t[0] === "overview" ? "" : "/" + t[0])); paintTabs(); paintBody(); });
        b.addEventListener("keydown", function (e) {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault(); cur.tab = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length][0]; paintTabs(); paintBody();
          document.getElementById("runtab-" + cur.tab).focus();
        });
        tabsEl.appendChild(b);
      });
    }
    function paintBody() {
      logv = null; UI.clear(body);
      body.setAttribute("role", "tabpanel"); body.id = "runpanel"; body.setAttribute("aria-labelledby", "runtab-" + cur.tab);
      if (!cur.run) { body.appendChild(UI.skeleton(5)); return; }
      if (cur.tab === "overview") body.appendChild(overviewTab());
      else if (cur.tab === "steps") body.appendChild(stepsTab());
      else if (cur.tab === "log") { logv = LogViewer(id, UI.isLive(cur.run.state)); body.appendChild(logv.el); }
      else body.appendChild(evidenceTab());
    }

    function overviewTab() {
      var r = cur.run, res = cur.results, wrap = h("div");
      wrap.appendChild(h("div", { class: "grid-2 pad" }, [
        h("div", {}, [h("h3", { text: "Timeline" }), timeline(r)]),
        h("div", {}, [h("h3", { text: "Result" }), resultBlock(r, res)])]));
      if (res && res.failures && res.failures.length) {
        wrap.appendChild(h("div", { class: "tbl-toolbar" }, h("strong", { text: "Failures (" + res.failures.length + ")" })));
        res.failures.slice(0, 50).forEach(function (f) {
          wrap.appendChild(h("details", { class: "fail-detail" }, [h("summary", {}, [h("span", { class: "fail-name", text: f.test })]), h("div", { class: "fail-body" }, [h("div", { class: "fail-class", text: f.class || "" }), h("pre", { text: f.message || "No message recorded." })])]));
        });
      }
      if (res && res.hints && res.hints.length) {
        wrap.appendChild(h("div", { class: "pad" }, [h("h3", { text: "What to try" }), h("ul", { class: "rr-hints" }, res.hints.map(function (x) { return h("li", { text: x }); }))]));
      }
      if (res && res.reports && res.reports.length) {
        wrap.appendChild(h("div", { class: "panel-foot" }, res.reports.map(function (x) { return h("a", { class: "btn btn-small", href: x.link, download: "", text: x.label || x.name }); })));
      }
      return wrap;
    }
    function timeline(r) {
      var items = [], ok = r.verdict === "passed";
      items.push(["is-pass", "check", "Queued", r.createdAt, "Waiting for a free slot" + (r.queuePosition ? " (position " + r.queuePosition + ")" : "")]);
      if (r.startedAt) items.push(["is-run", "play", "Started", r.startedAt, "Wait in queue: " + UI.fmtDuration((UI.toDate(r.startedAt) - UI.toDate(r.createdAt)) / 1000)]);
      if (UI.isLive(r.state)) items.push(["is-run", "loader", r.state === "queued" ? "Waiting to start" : "Running", null, "Live — the Log tab updates as it runs"]);
      else if (r.finishedAt) items.push([ok ? "is-pass" : r.verdict === "cancelled" ? "is-warn" : "is-fail", ok ? "check" : r.verdict === "cancelled" ? "ban" : "x", UI.statusInfo(statusOf(r))[0], r.finishedAt, (r.headline || r.message || "") + (durationOf(r) != null ? " Run time " + UI.fmtDuration(durationOf(r)) + "." : "")]);
      return h("ol", { class: "timeline" }, items.map(function (i) {
        return h("li", {}, [h("span", { class: "t-dot " + i[0] }, icon(i[1], { size: 12, stroke: 3 })), h("span", {}, [h("strong", { text: i[2] }), h("small", { text: i[4] })]), h("span", { class: "t-when" }, i[3] ? UI.timeEl(i[3]) : null)]);
      }));
    }
    function resultBlock(r, res) {
      var c = (res && res.counts) || r.counts || {}, box = h("div");
      if (!c.total) { box.appendChild(h("p", { class: "txt-muted", text: UI.isLive(r.state) ? "Results appear when the run finishes." : (r.headline || "No test results were recorded for this run.") })); return box; }
      box.appendChild(h("p", { class: "rr-headline", text: r.headline || "" }));
      box.appendChild(h("div", { class: "rr-counts" }, [["Total", c.total, ""], ["Passed", c.passed, "passed"], ["Failed", c.failed, "failed"], ["Skipped", c.skipped, ""]].map(function (x) {
        return h("div", { class: "rr-count rr-count-" + x[2] }, [h("span", { class: "rr-num", text: UI.fmtNum(x[1]) }), h("span", { class: "rr-lbl", text: x[0] })]);
      })));
      box.appendChild(miniBar(c));
      if (res && typeof res.durationSeconds === "number") box.appendChild(h("p", { class: "rr-meta", text: "Duration " + UI.fmtDuration(res.durationSeconds) + (res.exitCode != null ? " · exit code " + res.exitCode : "") }));
      return box;
    }

    function stepsTab() {
      var d = cur.detail, wrap = h("div");
      if (!d) { wrap.appendChild(UI.skeleton(6)); return wrap; }
      var any = false;
      if (d.tests && d.tests.length) {
        any = true;
        wrap.appendChild(h("div", { class: "tbl-toolbar" }, h("strong", { text: "What ran (" + d.tests.length + " test" + (d.tests.length === 1 ? "" : "s") + ")" })));
        d.tests.forEach(function (t) {
          var open = t.status !== "passed";
          var det = h("details", { class: "test-block", open: open }, [h("summary", {}, [UI.badge(t.status), h("span", { class: "grow", text: t.name }), h("span", { class: "txt-muted mono", text: UI.fmtDuration(t.durationMs == null ? null : t.durationMs / 1000) })])]);
          if (t.message) det.appendChild(h("div", { class: "t-msg", text: t.message }));
          if (t.steps.length) {
            var max = Math.max.apply(null, t.steps.map(function (s) { return s.durationMs || 0; })) || 1;
            det.appendChild(h("ol", { class: "steps-list" }, t.steps.map(function (s, i) {
              var bar = h("div", { class: "step-bar" }, h("i")); bar.firstChild.style.width = Math.max(2, 100 * (s.durationMs || 0) / max) + "%";
              return h("li", { class: "step d" + Math.min(s.depth, 2) + (/fail|broken/.test(s.status) ? " is-fail" : "") }, [h("span", { class: "s-n", text: String(i + 1) }), h("span", { class: "s-body", text: s.name }), h("span", { class: "s-dur", text: UI.fmtDuration(s.durationMs == null ? null : s.durationMs / 1000) }), bar]);
            })));
          } else det.appendChild(h("p", { class: "field-note", text: "No step detail was recorded for this test." }));
          wrap.appendChild(det);
        });
      }
      var spec = d.spec;
      if (spec && (spec.steps.length || spec.requests.length)) {
        any = true;
        wrap.appendChild(h("div", { class: "tbl-toolbar" }, h("strong", { text: "What this run was asked to do" })));
        var rows = spec.steps.length ? spec.steps.map(function (s) { return [s.keyword, s.locator, s.data, s.expected || s.description]; }) : spec.requests.map(function (q) { return [q.method, q.path, q.name, q.expectedStatus == null ? "" : "expect " + q.expectedStatus]; });
        var head = spec.steps.length ? ["Action", "Target", "Data", "Expected"] : ["Method", "Path", "Name", "Expected"];
        wrap.appendChild(h("div", { class: "tbl-wrap" }, h("table", { class: "tbl" }, [h("thead", {}, h("tr", {}, [h("th", { class: "num", text: "#" })].concat(head.map(function (x) { return h("th", { text: x }); })))),
          h("tbody", {}, rows.map(function (r, i) { return h("tr", {}, [h("td", { class: "num", text: String(i + 1) }) ].concat(r.map(function (c) { return h("td", { class: "ellip mono", text: c || "–" }); }))); }))])));
      }
      if (!any) wrap.appendChild(UI.emptyState({ art: "runs", title: "No step detail for this run", text: "Steps come from the run's Allure results and its test definition. Runs that stop before any test starts have neither." }));
      return wrap;
    }

    function evidenceTab() {
      var d = cur.detail, wrap = h("div");
      if (!d) { wrap.appendChild(UI.skeleton(4)); return wrap; }
      if (!d.images.length) { wrap.appendChild(UI.emptyState({ art: "image", title: "No screenshots", text: "Turn on “Screenshots” when you set up a browser test and failures leave pictures here." })); return wrap; }
      var grid = h("div", { class: "gallery" });
      d.images.forEach(function (im, i) {
        var b = h("button", { type: "button", class: "shot", "aria-label": "Open screenshot " + (i + 1) + ": " + im.label }, [
          h("img", { src: "/api/runs/" + id + "/evidence/" + encodeURIComponent(im.file), alt: im.label, loading: "lazy" }), h("span", {}, [im.label, im.test ? h("small", { text: im.test }) : null])]);
        b.addEventListener("click", function () { lightbox(id, d.images, i, b); });
        grid.appendChild(b);
      });
      wrap.appendChild(grid);
      return wrap;
    }

    function refresh() {
      if (dead) return;
      UI.api("GET", "/api/runs/" + id).then(function (r) { if (dead) return; var was = cur.run && cur.run.state; cur.run = r; paintHeader(); if (!was || was !== r.state) { paintBody(); } else if (cur.tab === "overview") paintBody(); loadExtras(r); }, function (e) {
        if (dead) return;
        if (!cur.run) { UI.clear(body); body.appendChild(UI.emptyState({ art: "search", title: "Run not found", text: e.message, action: { label: "Back to all runs", href: "#runs" } })); UI.clear(header); UI.clear(tabsEl); }
      }).then(function () { if (!dead && cur.run && UI.isLive(cur.run.state)) timers.push(setTimeout(refresh, 2500)); });
    }
    var extrasFor = null;
    function loadExtras(r) {
      var key = r.state + "|" + (r.finishedAt || "");
      if (extrasFor === key || UI.isLive(r.state)) return; extrasFor = key;
      UI.api("GET", "/api/runs/" + id + "/results").then(function (x) { if (dead) return; cur.results = x; if (cur.tab === "overview") paintBody(); }, function () {});
      UI.api("GET", "/api/runs/" + id + "/detail").then(function (x) { if (dead) return; cur.detail = x; paintHeader(); if (cur.tab === "steps" || cur.tab === "evidence") paintBody(); updateEvidenceTab(x); }, function () { cur.detail = { spec: null, tests: [], images: [] }; if (cur.tab === "steps" || cur.tab === "evidence") paintBody(); });
    }
    function updateEvidenceTab(x) {
      var b = document.getElementById("runtab-evidence");
      if (b) b.textContent = "Evidence" + (x.images.length ? " (" + x.images.length + ")" : "");
    }
    paintHeader(); paintTabs(); paintBody();
    refresh();
  }

  /* ── Log viewer: live tail, level colours, ANSI, search, auto-scroll, copy, download ──────────── */
  function LogViewer(id, live) {
    var lines = [], partial = "", offset = 0, dead = false, timer = 0, auto = true, level = "all", query = "", marks = [], cur = -1;
    var MAX = 6000;
    var body = h("div", { class: "logv-body", tabindex: "0", role: "log", "aria-label": "Run log", "aria-live": "off" });
    var search = h("input", { type: "search", placeholder: "Search log…", "aria-label": "Search in log" });
    var count = h("span", { class: "logv-count", "aria-live": "polite" });
    var prevB = h("button", { class: "btn btn-ghost btn-small", type: "button", "aria-label": "Previous match" }, icon("chevron-left", { size: 14 }));
    var nextB = h("button", { class: "btn btn-ghost btn-small", type: "button", "aria-label": "Next match" }, icon("chevron-right", { size: 14 }));
    var lvl = h("select", { "aria-label": "Filter log by level" }, [["all", "All lines"], ["warn", "Warnings & errors"], ["err", "Errors only"]].map(function (o) { return h("option", { value: o[0], text: o[1] }); }));
    var autoCb = h("input", { type: "checkbox" }); autoCb.checked = true;
    var copyB = h("button", { class: "btn btn-small", type: "button" }, [icon("copy", { size: 13 }), "Copy"]);
    var dlB = h("button", { class: "btn btn-small", type: "button" }, [icon("download", { size: 13 }), "Download"]);
    var bar = h("div", { class: "logv-bar" }, [search, prevB, nextB, count, h("span", { class: "grow" }), lvl, h("label", { class: "switch-label" }, [autoCb, "Auto-scroll"]), copyB, dlB]);
    var el = h("div", { class: "logv" }, [bar, body]);

    function lineNode(text, n) {
      var lv = UI.logLevel(UI.stripAnsi(text)), q = query.toLowerCase();
      var row = h("div", { class: "ll" + (lv ? " ll-" + lv : ""), "data-n": n });
      row.appendChild(h("span", { class: "ll-n", "aria-hidden": "true", text: String(n) }));
      var span = h("span");
      if (q) {
        var plain = UI.stripAnsi(text), low = plain.toLowerCase(), pos = 0, at;
        while ((at = low.indexOf(q, pos)) >= 0) { if (at > pos) span.appendChild(document.createTextNode(plain.slice(pos, at))); span.appendChild(h("mark", { text: plain.slice(at, at + q.length) })); pos = at + q.length; }
        span.appendChild(document.createTextNode(plain.slice(pos)));
      } else span.appendChild(UI.ansi(text || " "));
      row.appendChild(span);
      return row;
    }
    function passes(text) {
      if (level === "all") return true;
      var lv = UI.logLevel(UI.stripAnsi(text));
      return level === "err" ? lv === "err" : lv === "err" || lv === "warn";
    }
    function renderAll() {
      UI.clear(body);
      var shown = 0, frag = document.createDocumentFragment(), start = Math.max(0, lines.length - MAX);
      if (start > 0) frag.appendChild(h("div", { class: "logv-empty", text: "Showing the last " + MAX + " of " + lines.length + " lines. Download the log for everything." }));
      for (var i = start; i < lines.length; i++) { if (passes(lines[i])) { frag.appendChild(lineNode(lines[i], i + 1)); shown++; } }
      if (!shown) frag.appendChild(h("div", { class: "logv-empty", text: lines.length ? "No lines match this filter." : (live ? "Waiting for output…" : "This run wrote no log output.") }));
      body.appendChild(frag); collect();
      if (auto) body.scrollTop = body.scrollHeight;
    }
    function collect() {
      marks = Array.prototype.slice.call(body.querySelectorAll("mark")); cur = -1;
      count.textContent = query ? (marks.length ? marks.length + " match" + (marks.length === 1 ? "" : "es") : "no matches") : "";
    }
    function step(d) {
      if (!marks.length) return;
      if (cur >= 0) marks[cur].classList.remove("is-cur");
      cur = (cur + d + marks.length) % marks.length; marks[cur].classList.add("is-cur"); marks[cur].scrollIntoView({ block: "center" });
      count.textContent = (cur + 1) + " / " + marks.length;
    }
    function append(chunk) {
      var text = partial + chunk, parts = text.split(/\r?\n/); partial = parts.pop();
      if (!parts.length) return;
      var base = lines.length; lines = lines.concat(parts);
      if (query || level !== "all" || lines.length > MAX) { renderAll(); return; }
      var empty = body.querySelector(".logv-empty"); if (empty) empty.remove();
      var frag = document.createDocumentFragment(); parts.forEach(function (t, i) { frag.appendChild(lineNode(t, base + i + 1)); });
      body.appendChild(frag);
      if (auto) body.scrollTop = body.scrollHeight;
    }
    function poll() {
      if (dead) return;
      UI.api("GET", "/api/runs/" + id + "/log?offset=" + offset).then(function (d) {
        if (dead) return;
        if (typeof d.text === "string" && d.text) append(d.text);
        if (typeof d.offset === "number") offset = d.offset;
      }, function () {}).then(function () {
        if (dead) return;
        if (live) timer = setTimeout(poll, 1500);
        else if (partial) { append("\n"); }
      });
    }
    search.addEventListener("input", UI.debounce(function () { query = search.value; renderAll(); if (marks.length) step(1); }, 150));
    search.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); step(e.shiftKey ? -1 : 1); } });
    prevB.addEventListener("click", function () { step(-1); }); nextB.addEventListener("click", function () { step(1); });
    lvl.addEventListener("change", function () { level = lvl.value; renderAll(); });
    autoCb.addEventListener("change", function () { auto = autoCb.checked; if (auto) body.scrollTop = body.scrollHeight; });
    body.addEventListener("wheel", function () { if (auto && body.scrollTop + body.clientHeight < body.scrollHeight - 40) { auto = false; autoCb.checked = false; } }, { passive: true });
    copyB.addEventListener("click", function () { UI.copyText(UI.stripAnsi(lines.concat(partial ? [partial] : []).join("\n"))).then(function (ok) { window.Shell.toast(ok ? "Log copied" : "Couldn't copy the log", ok ? "ok" : "error"); }); });
    dlB.addEventListener("click", function () { UI.download(id + ".log", UI.stripAnsi(lines.concat(partial ? [partial] : []).join("\n")), "text/plain;charset=utf-8"); });
    renderAll(); poll();
    var prevTeardown = teardown;
    teardown = function () { dead = true; clearTimeout(timer); if (prevTeardown) prevTeardown(); };
    return { el: el };
  }

  /* ── Lightbox ─────────────────────────────────────────────────────────────────────────────────── */
  function lightbox(runId, images, index, returnTo) {
    var i = index, zoom = false;
    var img = h("img", { alt: "" }), title = h("span", { class: "grow" });
    var prev = h("button", { class: "icon-btn", type: "button", "aria-label": "Previous screenshot" }, icon("chevron-left", { size: 20 }));
    var next = h("button", { class: "icon-btn", type: "button", "aria-label": "Next screenshot" }, icon("chevron-right", { size: 20 }));
    var dl = h("a", { class: "icon-btn", "aria-label": "Download this screenshot", download: "" }, icon("download", { size: 18 }));
    var close = h("button", { class: "icon-btn", type: "button", "aria-label": "Close" }, icon("x", { size: 20 }));
    var box = h("div", { class: "lightbox", role: "dialog", "aria-modal": "true", "aria-label": "Screenshot viewer" }, [
      h("div", { class: "lightbox-bar" }, [prev, next, title, dl, close]), h("div", { class: "lightbox-stage" }, img)]);
    function show() {
      var im = images[i], url = "/api/runs/" + runId + "/evidence/" + encodeURIComponent(im.file);
      img.src = url; img.alt = im.label; img.className = ""; zoom = false; dl.href = url; dl.setAttribute("download", im.file);
      title.textContent = (i + 1) + " / " + images.length + " — " + im.label + (im.test ? " · " + im.test : "");
      prev.disabled = i === 0; next.disabled = i === images.length - 1;
    }
    function end() { document.removeEventListener("keydown", onKey, true); box.remove(); if (returnTo && document.contains(returnTo)) returnTo.focus(); }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(); }
      else if (e.key === "ArrowLeft" && i > 0) { i--; show(); } else if (e.key === "ArrowRight" && i < images.length - 1) { i++; show(); }
      else if (e.key === "Tab") { var f = [prev, next, dl, close].filter(function (n) { return !n.disabled; }), a = f.indexOf(document.activeElement); e.preventDefault(); f[(a + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); }
    }
    prev.addEventListener("click", function () { if (i > 0) { i--; show(); } }); next.addEventListener("click", function () { if (i < images.length - 1) { i++; show(); } });
    close.addEventListener("click", end);
    img.addEventListener("click", function () { zoom = !zoom; img.className = zoom ? "is-zoom" : ""; });
    box.addEventListener("click", function (e) { if (e.target.classList.contains("lightbox-stage")) end(); });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(box); show(); close.focus();
  }

  /* ── Compare ──────────────────────────────────────────────────────────────────────────────────── */
  function renderCompare(aId, bId) {
    var dead = false; teardown = function () { dead = true; };
    root.appendChild(h("a", { class: "back-link", href: "#runs" }, [icon("arrow-left", { size: 14 }), "All runs"]));
    root.appendChild(h("div", { class: "page-head" }, h("div", {}, [h("h1", { text: "Compare runs" }), h("p", { text: "What changed between a baseline and a newer run. Pass counts, time and the tests that newly fail or got fixed." })])));
    var panel = h("section", { class: "panel" }, UI.skeleton(5)); root.appendChild(panel);
    Promise.all([aId, bId].map(function (id) { return Promise.all([UI.api("GET", "/api/runs/" + id), UI.api("GET", "/api/runs/" + id + "/results").catch(function () { return null; })]); })).then(function (pair) {
      if (dead) return;
      var A = pair[0], B = pair[1];
      if (UI.toDate(A[0].startedAt || A[0].createdAt) > UI.toDate(B[0].startedAt || B[0].createdAt)) { var t = A; A = B; B = t; }   // older run is the baseline
      UI.clear(panel);
      function sum(p) { var r = p[0], res = p[1], c = (res && res.counts) || r.counts || {}; return { r: r, c: c, dur: res && typeof res.durationSeconds === "number" ? res.durationSeconds : durationOf(r), fails: (res && res.failures) || [] }; }
      var a = sum(A), b = sum(B);
      panel.appendChild(h("div", { class: "run-head" }, [h("div", {}, [h("h2", {}, [h("a", { class: "tbl-link", href: "#runs/" + a.r.id, text: a.r.name || a.r.id }), " → ", h("a", { class: "tbl-link", href: "#runs/" + b.r.id, text: b.r.name || b.r.id })]),
        h("div", { class: "run-meta" }, [h("span", {}, [h("b", { text: "Baseline " }), UI.timeEl(a.r.startedAt || a.r.createdAt)]), h("span", {}, [h("b", { text: "Newer " }), UI.timeEl(b.r.startedAt || b.r.createdAt)]), a.r.type !== b.r.type ? h("span", { class: "txt-warn", text: "These are different test types, so differences may not be meaningful." }) : null])])]));
      function cell(label, x, y, goodDown, fmt) {
        var d = typeof x === "number" && typeof y === "number" ? y - x : null, f = fmt || UI.fmtNum;
        var delta = h("span", { class: "d" + (d ? (goodDown ? (d < 0 ? " txt-pass" : " txt-fail") : (d > 0 ? " txt-pass" : " txt-fail")) : " txt-muted"), text: d == null ? "" : d === 0 ? "no change" : (d > 0 ? "+" : "−") + f(Math.abs(d)) });
        return h("div", { class: "cmp-cell" }, [h("small", { text: label }), h("b", { text: f(y) }), delta, h("div", { class: "txt-muted", text: "was " + f(x) })]);
      }
      panel.appendChild(h("div", { class: "cmp-grid" }, [cell("Passed", a.c.passed, b.c.passed, false), cell("Failed", a.c.failed, b.c.failed, true), cell("Skipped", a.c.skipped, b.c.skipped, true), cell("Total", a.c.total, b.c.total, false), cell("Duration", a.dur, b.dur, true, UI.fmtDuration)]));
      function key(f) { return (f.class || "") + "::" + f.test; }
      var inA = {}, inB = {}; a.fails.forEach(function (f) { inA[key(f)] = f; }); b.fails.forEach(function (f) { inB[key(f)] = f; });
      var added = b.fails.filter(function (f) { return !inA[key(f)]; }), fixed = a.fails.filter(function (f) { return !inB[key(f)]; }), still = b.fails.filter(function (f) { return inA[key(f)]; });
      function group(titleText, items, tone) {
        var box = h("div", { class: "pad" }, h("h3", {}, [titleText + " ", h("span", { class: "badge " + tone, text: String(items.length) })]));
        if (!items.length) box.appendChild(h("p", { class: "txt-muted", text: "None." }));
        else box.appendChild(h("ul", { class: "mini-list" }, items.slice(0, 40).map(function (f) { return h("li", {}, [h("span", { class: "grow" }, [f.test, h("span", { class: "sub txt-muted", text: f.class ? "  " + f.class : "" })])]); })));
        return box;
      }
      panel.appendChild(h("div", { class: "grid-3" }, [group("Newly failing", added, "is-fail"), group("Fixed", fixed, "is-pass"), group("Still failing", still, "is-warn")]));
    }, function (e) { if (!dead) { UI.clear(panel); panel.appendChild(UI.emptyState({ art: "search", title: "Couldn't load these runs", text: e.message, action: { label: "Back to all runs", href: "#runs" } })); } });
  }

  // First paint when the page loads straight onto #runs…
  if (route().kind !== "none") { var firstTab = (location.hash || "").slice(1).split("/")[0] === "runs"; if (firstTab) setTimeout(mount, 0); }
  window.ConsoleRuns = { reload: function () { return load().then(function () { if (active && route().kind === "list") renderList(true); }); } };
})();
