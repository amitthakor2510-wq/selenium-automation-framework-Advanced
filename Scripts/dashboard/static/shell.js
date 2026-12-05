/*
 * Application shell shared by Console, Test Hub, Control Center and Test Wizard: persistent sidebar (collapsible,
 * drawer on mobile), slim top bar (command palette, run/connection status, notifications, help, theme, user menu),
 * toasts, confirmation dialogs, shortcut help and the global keyboard layer.
 *
 * Pages declare themselves with <body data-page="console|hub|wizard|control"> and a <main id="main"> (plus an optional
 * <footer class="foot">). Anything marked data-shell="top" (banners) is moved under the top bar. Everything else
 * (dialogs, scripts) stays where it is. Requires /ui.js and /theme.js to be loaded first. No innerHTML anywhere.
 */
(function () {
  "use strict";
  var UI = window.UI, h = UI.h, icon = UI.icon;
  var root = document.documentElement;
  var body = document.body;
  var page = body.getAttribute("data-page") || "console";

  var NAV = [
    { group: "Workspace", items: [
      { id: "overview", label: "Overview", ico: "overview", href: "/#overview", page: "console" },
      { id: "runs", label: "Runs", ico: "runs", href: "/#runs", page: "console" },
      { id: "results", label: "Results", ico: "results", href: "/#results", page: "console", badge: "failBadge" } ] },
    { group: "Test", items: [
      { id: "hub", label: "Test Hub", ico: "hub", href: "/hub", page: "hub" },
      { id: "wizard", label: "Test Wizard", ico: "wizard", href: "/wizard", page: "wizard" },
      { id: "control", label: "Control Center", ico: "control", href: "/control", page: "control" } ] },
    { group: "Manage", items: [
      { id: "config", label: "Configuration", ico: "config", href: "/#config", page: "console" },
      { id: "activity", label: "Activity", ico: "activity", href: "/#activity", page: "console" },
      { id: "settings", label: "Settings", ico: "settings", href: "/#settings", page: "console" } ] }
  ];
  var TITLES = { console: "Console", hub: "Test Hub", wizard: "Test Wizard", control: "Control Center" };
  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
  var MOD = isMac ? "⌘" : "Ctrl";

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }

  /* ── Toasts (stacked, live region, click or × to dismiss; errors stay longer) ─────────────────── */
  var toastBox = h("div", { class: "toasts", "aria-live": "polite", "aria-atomic": "false" });
  function toast(message, kind, opts) {
    kind = kind === true ? "ok" : kind === false ? "error" : (kind || "ok");
    opts = opts || {};
    var t = h("div", { class: "toast is-" + kind, role: kind === "error" ? "alert" : "status" });
    t.appendChild(h("span", { class: "t-ico" }, icon(kind === "ok" ? "check-circle" : kind === "error" ? "alert" : "info", { size: 16 })));
    t.appendChild(h("span", { class: "t-msg", text: String(message) }));
    var x = h("button", { class: "t-x", type: "button", "aria-label": "Dismiss notification" }, icon("x", { size: 14 }));
    t.appendChild(x);
    function close() { if (!t.parentNode) return; t.classList.add("is-out"); setTimeout(function () { if (t.parentNode) t.remove(); }, 200); }
    x.addEventListener("click", close);
    toastBox.appendChild(t);
    while (toastBox.children.length > 4) toastBox.firstChild.remove();
    setTimeout(close, opts.ms || (kind === "error" ? 7000 : 3200));
    return { close: close };
  }

  /* ── Dialogs (focus trap, Esc, return focus) + confirm ────────────────────────────────────────── */
  var FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  var dialogStack = [];
  function dialog(o) {
    var returnTo = document.activeElement;
    var titleId = "dlg-" + Math.random().toString(36).slice(2, 8);
    var card = h("div", { class: "modal-card" + (o.narrow ? " modal-narrow" : "") + (o.wide ? " modal-wide" : "") });
    var closeBtn = h("button", { class: "btn btn-ghost btn-small", type: "button", "data-close": "" }, "Close");
    card.appendChild(h("div", { class: "modal-head" }, [h("span", { id: titleId, text: o.title || "" }), h("div", { class: "modal-actions" }, closeBtn)]));
    var content = h("div", { class: o.flush ? "" : "modal-body" }, o.body);
    card.appendChild(content);
    if (o.actions && o.actions.length) card.appendChild(h("div", { class: "modal-foot" }, o.actions));
    var wrap = h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-labelledby": titleId });
    var backdrop = h("div", { class: "modal-backdrop" });
    wrap.appendChild(backdrop); wrap.appendChild(card);
    var closed = false;
    function close(result) {
      if (closed) return; closed = true;
      dialogStack = dialogStack.filter(function (d) { return d !== api; });
      wrap.remove();
      if (returnTo && returnTo.focus && document.contains(returnTo)) returnTo.focus();
      if (o.onClose) o.onClose(result);
    }
    var api = { close: close, el: wrap, content: content };
    backdrop.addEventListener("click", function () { close(false); });
    closeBtn.addEventListener("click", function () { close(false); });
    wrap.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.stopPropagation(); close(false); return; }
      if (e.key !== "Tab") return;
      var f = Array.prototype.filter.call(card.querySelectorAll(FOCUSABLE), function (n) { return n.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    body.appendChild(wrap);
    dialogStack.push(api);
    var focusEl = (o.focus && card.querySelector(o.focus)) || card.querySelector("[data-autofocus]") || card.querySelector(FOCUSABLE);
    if (focusEl) focusEl.focus();
    return api;
  }
  // Promise<boolean>. { title, message (string|Node), confirmLabel, danger }
  function confirmDialog(o) {
    return new Promise(function (resolve) {
      var done = false;
      function finish(v, d) { if (done) return; done = true; resolve(v); if (d) d.close(v); }
      var ok = h("button", { class: "btn " + (o.danger ? "btn-danger" : "btn-primary"), type: "button", "data-autofocus": "", text: o.confirmLabel || "Confirm" });
      var cancel = h("button", { class: "btn", type: "button", text: o.cancelLabel || "Cancel" });
      var d = dialog({ title: o.title || "Are you sure?", narrow: true, body: h("p", { class: "confirm-msg" }, o.message), actions: [cancel, ok], onClose: function () { finish(false); } });
      ok.addEventListener("click", function () { finish(true, d); });
      cancel.addEventListener("click", function () { finish(false, d); });
    });
  }

  // Promise<string|null>: a one-field dialog replacing window.prompt. { title, label, placeholder, value, confirmLabel, maxLength }
  function promptDialog(o) {
    return new Promise(function (resolve) {
      var done = false;
      function finish(v, d) { if (done) return; done = true; resolve(v); if (d) d.close(v); }
      var input = h("input", { type: "text", "data-autofocus": "", autocomplete: "off", spellcheck: "false", maxlength: o.maxLength || 60, placeholder: o.placeholder || "", "aria-label": o.label || o.title || "Value" });
      input.value = o.value || "";
      var ok = h("button", { class: "btn btn-primary", type: "button", text: o.confirmLabel || "Save" });
      var cancel = h("button", { class: "btn", type: "button", text: "Cancel" });
      var d = dialog({ title: o.title || "Enter a value", narrow: true, body: [o.label ? h("p", { class: "confirm-msg", text: o.label }) : null, h("p", {}, input)], actions: [cancel, ok], onClose: function () { finish(null); } });
      input.style.width = "100%";   // CSSOM write: allowed under the CSP (a style attribute is not)
      function submit() { var v = input.value.trim(); if (v) finish(v, d); else input.focus(); }
      ok.addEventListener("click", submit);
      cancel.addEventListener("click", function () { finish(null, d); });
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submit(); } });
    });
  }

  /* ── Command palette ──────────────────────────────────────────────────────────────────────────── */
  var cmdProviders = [];
  var pal = { items: [], shown: [], sel: 0, dlg: null };
  function registerCommands(fn) { cmdProviders.push(fn); }
  function builtinCommands() {
    function go(href) { return function () { if (location.pathname === "/" && href.charAt(0) === "/" && href.indexOf("#") > 0 && href.split("#")[0] === "/") location.hash = href.split("#")[1]; else location.href = href; }; }
    return [
      { g: "Go to", t: "Overview", hint: "G O", run: go("/#overview") }, { g: "Go to", t: "Runs", hint: "G R", run: go("/#runs") },
      { g: "Go to", t: "Results", run: go("/#results") }, { g: "Go to", t: "Configuration", run: go("/#config") },
      { g: "Go to", t: "Activity", run: go("/#activity") }, { g: "Go to", t: "Settings", hint: "G S", run: go("/#settings") },
      { g: "Open", t: "Test Hub", hint: "G H", run: go("/hub") }, { g: "Open", t: "Test Wizard — build a test", hint: "G W", run: go("/wizard") },
      { g: "Open", t: "Control Center", hint: "G C", run: go("/control") },
      { g: "View", t: "Toggle light / dark theme", hint: "T", run: function () { window.ConsoleTheme.toggle(); } },
      { g: "View", t: "Switch density (compact / comfortable)", hint: "D", run: toggleDensity },
      { g: "View", t: "Collapse / expand sidebar", hint: "[", run: toggleSidebar },
      { g: "Help", t: "Keyboard shortcuts", hint: "?", run: function () { openHelp("shortcuts"); } },
      { g: "Help", t: "What's new & help", run: function () { openHelp("new"); } }
    ];
  }
  function renderPalette() {
    var list = pal.dlg.list, input = pal.dlg.input;
    var q = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    pal.shown = pal.items.filter(function (c) { var hay = (c.g + " " + c.t).toLowerCase(); return q.every(function (t) { return hay.indexOf(t) >= 0; }); });
    pal.sel = Math.min(pal.sel, Math.max(0, pal.shown.length - 1));
    UI.clear(list);
    if (!pal.shown.length) { list.appendChild(h("li", { class: "palette-empty", text: "No matching command." })); input.removeAttribute("aria-activedescendant"); return; }
    pal.shown.forEach(function (c, i) {
      var li = h("li", { class: "palette-item", id: "pal-" + i, role: "option", "aria-selected": String(i === pal.sel) }, [h("span", { class: "p-group", text: c.g }), h("span", { text: c.t }), c.hint ? h("span", { class: "p-hint", text: c.hint }) : null]);
      li.addEventListener("mousemove", function () { if (pal.sel !== i) { pal.sel = i; markPalette(); } });
      li.addEventListener("click", function () { runPalette(i); });
      list.appendChild(li);
    });
    input.setAttribute("aria-activedescendant", "pal-" + pal.sel);
  }
  function markPalette() {
    Array.prototype.forEach.call(pal.dlg.list.querySelectorAll(".palette-item"), function (li, i) {
      li.setAttribute("aria-selected", String(i === pal.sel));
      if (i === pal.sel) { li.scrollIntoView({ block: "nearest" }); pal.dlg.input.setAttribute("aria-activedescendant", li.id); }
    });
  }
  function runPalette(i) {
    var c = pal.shown[i]; if (!c) return;
    closePalette();
    setTimeout(function () { try { c.run(); } catch (e) { toast(e.message, "error"); } }, 0);
  }
  function closePalette() { if (pal.dlg) { var d = pal.dlg; pal.dlg = null; d.wrap.remove(); if (d.returnTo && document.contains(d.returnTo)) d.returnTo.focus(); } }
  function openPalette() {
    if (pal.dlg) return;
    dialogStack.slice().forEach(function (d) { d.close(false); });
    var returnTo = document.activeElement;
    var input = h("input", { class: "palette-input", type: "text", placeholder: "Type a command, page or site name…", autocomplete: "off", spellcheck: "false", role: "combobox", "aria-expanded": "true", "aria-controls": "paletteList", "aria-autocomplete": "list", "aria-label": "Command" });
    var list = h("ul", { class: "palette-list", id: "paletteList", role: "listbox", "aria-label": "Commands" });
    var card = h("div", { class: "palette-card" }, [input, list, h("div", { class: "palette-foot" }, [
      h("span", {}, [h("kbd", { text: "↑" }), h("kbd", { text: "↓" }), "navigate"]), h("span", {}, [h("kbd", { text: "Enter" }), "run"]), h("span", {}, [h("kbd", { text: "Esc" }), "close"])])]);
    var wrap = h("div", { class: "modal modal-top", role: "dialog", "aria-modal": "true", "aria-label": "Command palette" }, [h("div", { class: "modal-backdrop" }), card]);
    wrap.firstChild.addEventListener("click", closePalette);
    pal.dlg = { wrap: wrap, input: input, list: list, returnTo: returnTo };
    pal.items = builtinCommands();
    cmdProviders.forEach(function (fn) { try { pal.items = pal.items.concat(fn() || []); } catch (e) { /* a broken provider must not kill the palette */ } });
    pal.sel = 0;
    input.addEventListener("input", function () { pal.sel = 0; renderPalette(); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.stopPropagation(); closePalette(); return; }
      if (!pal.shown.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); pal.sel = (pal.sel + 1) % pal.shown.length; markPalette(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); pal.sel = (pal.sel - 1 + pal.shown.length) % pal.shown.length; markPalette(); }
      else if (e.key === "Enter") { e.preventDefault(); runPalette(pal.sel); }
      else if (e.key === "Tab") { e.preventDefault(); }
    });
    body.appendChild(wrap);
    renderPalette();
    input.focus();
  }

  /* ── Shortcuts + help / what's new ────────────────────────────────────────────────────────────── */
  var shortcuts = [
    [[MOD, "K"], "Open the command palette"], [["/"], "Focus the search on this page"], [["?"], "Show this list"],
    [["G", "then O"], "Go to Overview"], [["G", "then R"], "Go to Runs"], [["G", "then H"], "Go to Test Hub"],
    [["G", "then W"], "Go to Test Wizard"], [["G", "then C"], "Go to Control Center"], [["G", "then S"], "Go to Settings"],
    [["T"], "Toggle light / dark theme"], [["D"], "Toggle compact density"], [["["], "Collapse / expand the sidebar"], [["Esc"], "Close a dialog, menu or the palette"]
  ];
  function addShortcuts(list) { shortcuts = shortcuts.concat(list); }
  var NEWS = [
    ["A new look, one product", "Console, Test Hub, Control Center and Test Wizard now share one navigation, one design system and one set of components."],
    ["Runs", "Every run in one table — filter by status, site, type and date, sort, search, and compare two runs. Open a run for its timeline, steps, live log and screenshots."],
    ["Overview dashboard", "Trend sparklines, pass-rate chart, failure breakdown, slowest and flaky tests, recent runs and the quality gate in one place."],
    ["Settings, density and themes", "Light and dark themes (both contrast-checked), comfortable or compact density, default browser and alert thresholds — saved per login."],
    ["Shortcuts", "Press ? for the full list. Ctrl/⌘ K opens the command palette from any page."]
  ];
  var TIPS = [
    ["Run something", "Test Hub → pick a card → answer a few questions → review → Start. The Wizard builds custom tests step by step."],
    ["Understand a failure", "Open the run → Steps shows where it stopped, Log has coloured levels and search, Evidence shows screenshots."],
    ["Share a result", "On Results use Export (CSV / JSON / PDF via print) or Copy summary for a Markdown note you can paste into a ticket."],
    ["Keep a filter", "Save a filtered Runs or Results view and re-open it from the Views menu or a copied link."]
  ];
  function openHelp(tab) {
    var tabs = [["new", "What's new"], ["help", "Help"], ["shortcuts", "Shortcuts"]];
    var panels = {};
    var list = h("div", { class: "tablist", role: "tablist", "aria-label": "Help sections" });
    var cur = tab || "new";
    function paint() {
      tabs.forEach(function (t) {
        var b = list.querySelector('[data-t="' + t[0] + '"]'); b.setAttribute("aria-selected", String(t[0] === cur)); b.tabIndex = t[0] === cur ? 0 : -1;
        panels[t[0]].hidden = t[0] !== cur;
      });
    }
    tabs.forEach(function (t, i) {
      var b = h("button", { role: "tab", type: "button", "data-t": t[0], id: "helptab-" + t[0], "aria-controls": "helppanel-" + t[0], text: t[1] });
      b.addEventListener("click", function () { cur = t[0]; paint(); });
      b.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        cur = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length][0]; paint(); list.querySelector('[data-t="' + cur + '"]').focus();
      });
      list.appendChild(b);
    });
    function blocks(items) {
      return h("div", { class: "whatsnew" }, items.map(function (n) { return h("div", {}, [h("h3", { text: n[0] }), h("p", { text: n[1] })]); }));
    }
    var sc = h("dl", { class: "shortcut-list" });
    shortcuts.forEach(function (s) {
      sc.appendChild(h("dt", {}, s[0].map(function (k) { return k.indexOf("then") === 0 ? h("span", { class: "txt-muted", text: k }) : h("kbd", { text: k }); })));
      sc.appendChild(h("dd", { text: s[1] }));
    });
    panels["new"] = h("div", { role: "tabpanel", id: "helppanel-new", "aria-labelledby": "helptab-new" }, blocks(NEWS));
    panels.help = h("div", { role: "tabpanel", id: "helppanel-help", "aria-labelledby": "helptab-help" }, blocks(TIPS));
    panels.shortcuts = h("div", { role: "tabpanel", id: "helppanel-shortcuts", "aria-labelledby": "helptab-shortcuts" }, sc);
    var content = h("div", {}, [list, panels["new"], panels.help, panels.shortcuts]);
    dialog({ title: "Help", body: content, flush: true, focus: '[role="tab"][aria-selected="true"]' });
    paint();
    list.querySelector('[data-t="' + cur + '"]').focus();
  }

  /* ── Sidebar / density / theme helpers ────────────────────────────────────────────────────────── */
  function toggleSidebar() {
    if (window.matchMedia("(max-width: 900px)").matches) { setNav(root.getAttribute("data-nav-open") !== "true"); return; }
    var c = root.getAttribute("data-sidebar") === "collapsed";
    root.setAttribute("data-sidebar", c ? "expanded" : "collapsed"); lsSet("dashboard-sidebar", c ? "expanded" : "collapsed");
    var b = document.getElementById("sbCollapse"); if (b) b.setAttribute("aria-expanded", String(c));
  }
  function setNav(open) {
    root.setAttribute("data-nav-open", String(open));
    var t = document.getElementById("navToggle"); if (t) t.setAttribute("aria-expanded", String(open));
    if (open) { var a = document.querySelector('.sidebar .nav-item[aria-current="page"]') || document.querySelector(".sidebar .nav-item"); if (a) a.focus(); }
    else if (t && document.activeElement && document.activeElement.closest && document.activeElement.closest(".sidebar")) t.focus();
  }
  function toggleDensity() {
    var d = window.ConsoleTheme.density() === "compact" ? "comfortable" : "compact";
    window.ConsoleTheme.setDensity(d); toast("Density: " + d, "info", { ms: 1600 });
    window.dispatchEvent(new CustomEvent("console-density-change", { detail: { density: d } }));
  }

  /* ── Build the DOM ────────────────────────────────────────────────────────────────────────────── */
  var mainEl = document.getElementById("main");
  var footEl = document.querySelector("footer.foot");
  var tops = Array.prototype.slice.call(document.querySelectorAll('[data-shell="top"]'));

  function navItem(it) {
    var a = h("a", { class: "nav-item", href: it.href, "data-nav": it.id, title: it.label });
    if (it.page === "console") a.setAttribute("data-tab", it.id);
    a.appendChild(h("span", { class: "nav-ico" }, icon(it.ico, { size: 18 })));
    a.appendChild(h("span", { class: "nav-label", text: it.label }));
    if (it.badge) a.appendChild(h("span", { class: "nav-badge", id: it.badge, hidden: "" }));
    return a;
  }
  var sidebar = h("aside", { class: "sidebar", id: "sidebar", "aria-label": "Primary" });
  sidebar.appendChild(h("a", { class: "sb-brand", href: "/", "aria-label": "Automation Console home" }, [
    h("span", { class: "brand-mark" }, icon("logo", { size: 18, stroke: 3 })),
    h("span", { class: "brand-text" }, [h("span", { class: "brand-name", text: "Automation" }), h("span", { class: "brand-sub", id: "brandSub", text: "Test console" })])]));
  var scroll = h("nav", { class: "sb-scroll", "aria-label": "Sections" });
  NAV.forEach(function (g) {
    var grp = h("div", { class: "sb-group" }, [h("div", { class: "sb-label", text: g.group })]);
    g.items.forEach(function (it) { grp.appendChild(navItem(it)); });
    scroll.appendChild(grp);
  });
  sidebar.appendChild(scroll);
  var collapseBtn = h("button", { class: "nav-item sb-collapse", id: "sbCollapse", type: "button", title: "Collapse sidebar ([)", "aria-expanded": String(root.getAttribute("data-sidebar") !== "collapsed") }, [
    h("span", { class: "nav-ico" }, icon("chevrons-left", { size: 18 })), h("span", { class: "nav-label", text: "Collapse" })]);
  collapseBtn.addEventListener("click", toggleSidebar);
  sidebar.appendChild(h("div", { class: "sb-foot" }, collapseBtn));

  // top bar
  var navToggle = h("button", { class: "icon-btn", id: "navToggle", type: "button", "aria-label": "Toggle navigation", "aria-controls": "sidebar", "aria-expanded": "false" }, icon("menu", { size: 18 }));
  navToggle.addEventListener("click", toggleSidebar);   // drawer on phones, collapse/expand on desktop (it used to do nothing there)
  var crumb = h("span", { class: "tb-crumb", id: "tbCrumb", text: "Automation Console" });
  var pageTitle = h("span", { class: "tb-page", id: "tbPage", text: TITLES[page] });
  var searchBtn = h("button", { class: "tb-search", id: "paletteBtn", type: "button", "aria-haspopup": "dialog", "aria-label": "Search and commands", title: "Search and commands (" + MOD + " K)" }, [
    icon("search", { size: 15 }), h("span", { text: "Search or jump to…" }), h("kbd", { id: "paletteKbd", text: MOD + " K" })]);
  searchBtn.addEventListener("click", openPalette);
  var connPill = h("span", { class: "pill pill-muted", id: "connStatus", role: "status", text: "connecting…" });
  var runnerPill = h("span", { class: "pill pill-muted", id: "runnerPill", text: "runner…", title: "Whether this dashboard may start test runs" });
  var livePill = h("a", { class: "pill pill-ok", id: "liveRuns", href: "/#runs", hidden: "", title: "Runs in progress" });
  var refreshBtn = page === "console" ? h("button", { class: "icon-btn", id: "refreshBtn", type: "button", title: "Reload everything (R)", "aria-label": "Refresh data" }, icon("refresh", { size: 17 })) : null;

  var bell = h("button", { class: "icon-btn", id: "notifBtn", type: "button", "aria-haspopup": "true", "aria-expanded": "false", "aria-label": "Notifications", title: "Activity" }, [icon("bell", { size: 17 }), h("span", { class: "dot-badge", id: "notifDot", hidden: "" })]);
  var bellPop = null;
  var helpBtn = h("button", { class: "icon-btn", id: "helpBtn", type: "button", "aria-label": "Help and what's new", title: "Help (?)" }, icon("help", { size: 17 }));
  helpBtn.addEventListener("click", function () { openHelp("new"); });
  var themeBtn = h("button", { class: "icon-btn", id: "themeToggle", type: "button", title: "Toggle light / dark (T)", "data-theme-toggle": "", "aria-label": "Toggle light/dark theme" }, [icon("sun", { size: 17 })]);
  var userBtn = h("button", { class: "user-btn", id: "userBtn", type: "button", "aria-haspopup": "true", "aria-expanded": "false" }, [h("span", { class: "avatar", id: "avatar", text: "?" }), h("span", { class: "user-name" }, h("span", { id: "whoami", text: "…" }))]);
  var userPop = null;

  var topbar = h("header", { class: "topbar" }, [navToggle, h("div", { class: "tb-title" }, [crumb, pageTitle]), h("span", { class: "tb-spacer" }), searchBtn, h("span", { class: "tb-spacer" }),
    h("div", { class: "tb-right" }, [livePill, connPill, runnerPill, refreshBtn, h("span", { class: "pop-wrap", id: "notifWrap" }, bell), helpBtn, themeBtn, h("span", { class: "pop-wrap", id: "userWrap" }, userBtn)])]);
  if (page === "console") runnerPill.hidden = true;

  function syncThemeIcon() {
    var dark = window.ConsoleTheme.current() === "dark";
    UI.clear(themeBtn); themeBtn.appendChild(icon(dark ? "sun" : "moon", { size: 17 }));
  }

  // popovers: close on outside click / Esc
  var openPop = null;
  function closePop() { if (!openPop) return; openPop.node.remove(); openPop.btn.setAttribute("aria-expanded", "false"); var b = openPop.btn; openPop = null; b.focus(); }
  function togglePop(btn, wrap, build) {
    if (openPop && openPop.btn === btn) { closePop(); return; }
    if (openPop) closePop();
    var node = build(); wrap.appendChild(node); btn.setAttribute("aria-expanded", "true"); openPop = { btn: btn, node: node };
    var first = node.querySelector(FOCUSABLE); if (first) first.focus();
  }
  document.addEventListener("click", function (e) { if (openPop && !openPop.node.contains(e.target) && !openPop.btn.contains(e.target)) { openPop.node.remove(); openPop.btn.setAttribute("aria-expanded", "false"); openPop = null; } });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && openPop && !dialogStack.length && !pal.dlg) { e.preventDefault(); closePop(); } });

  function menuItem(label, ico, fn, href) {
    var n = href ? h("a", { class: "pop-item", href: href }) : h("button", { class: "pop-item", type: "button" });
    n.appendChild(icon(ico, { size: 15 })); n.appendChild(document.createTextNode(label));
    if (fn) n.addEventListener("click", function () { closePopSilently(); fn(); });
    return n;
  }
  function closePopSilently() { if (openPop) { openPop.node.remove(); openPop.btn.setAttribute("aria-expanded", "false"); openPop = null; } }

  userBtn.addEventListener("click", function () {
    togglePop(userBtn, document.getElementById("userWrap"), function () {
      var th = window.ConsoleTheme.mode();
      return h("div", { class: "pop", role: "menu", "aria-label": "Account menu", style: null }, [
        h("div", { class: "pop-head" }, [h("span", { id: "menuWho", text: userBtn.getAttribute("data-who") || "Signed in" })]),
        h("div", { class: "pop-body" }, [
          menuItem("Settings", "settings", null, "/#settings"),
          menuItem("Theme: " + (th === "system" ? "match system" : th) + " — change", "sun", function () { window.ConsoleTheme.setMode(th === "system" ? "light" : th === "light" ? "dark" : "system"); toast("Theme: " + window.ConsoleTheme.mode(), "info", { ms: 1600 }); }),
          menuItem("Density: " + window.ConsoleTheme.density() + " — toggle", "rows", toggleDensity),
          menuItem("Keyboard shortcuts", "keyboard", function () { openHelp("shortcuts"); }),
          menuItem("What's new & help", "help", function () { openHelp("new"); })])]);
    });
  });
  // Roving arrow keys inside popovers
  document.addEventListener("keydown", function (e) {
    if (!openPop || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    var items = Array.prototype.slice.call(openPop.node.querySelectorAll(".pop-item, .feed-item"));
    if (!items.length) return;
    e.preventDefault();
    var i = items.indexOf(document.activeElement);
    items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
  });

  /* ── Assemble ─────────────────────────────────────────────────────────────────────────────────── */
  var appMain = h("div", { class: "app-main" });
  appMain.appendChild(topbar);
  tops.forEach(function (n) { appMain.appendChild(n); });
  if (mainEl) appMain.appendChild(mainEl);
  if (footEl) appMain.appendChild(footEl);
  var app = h("div", { class: "app" }, [sidebar, appMain]);
  var skip = body.querySelector(".skip-link");
  if (skip && skip.nextSibling) body.insertBefore(app, skip.nextSibling); else body.insertBefore(app, body.firstChild);
  body.appendChild(h("div", { class: "sb-backdrop" }));
  body.lastChild.addEventListener("click", function () { setNav(false); });
  body.appendChild(toastBox);
  sidebar.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a.nav-item") && window.matchMedia("(max-width: 900px)").matches) setNav(false); });
  sidebar.addEventListener("keydown", function (e) { if (e.key === "Escape") setNav(false); });
  syncThemeIcon();
  window.addEventListener("console-theme-change", syncThemeIcon);
  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", function () { setTimeout(syncThemeIcon, 0); });
  window.addEventListener("storage", syncThemeIcon);

  /* ── Active nav + title ───────────────────────────────────────────────────────────────────────── */
  function syncNav() {
    var active = page === "console" ? ((location.hash || "#overview").slice(1).split("/")[0] || "overview") : page;
    Array.prototype.forEach.call(document.querySelectorAll(".sidebar .nav-item[data-nav]"), function (a) {
      if (a.getAttribute("data-nav") === active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }
  function setTitle(title, crumbText) {
    pageTitle.textContent = title; crumb.textContent = crumbText || "Automation Console";
    document.title = title + " · Automation Console";
  }
  window.addEventListener("hashchange", syncNav);
  syncNav();
  if (page !== "console") setTitle(mainEl && mainEl.getAttribute("data-title") || TITLES[page], null);

  /* ── Global keyboard layer ────────────────────────────────────────────────────────────────────── */
  var gPending = 0;
  function typing(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || dialogStack.length || pal.dlg) return;
    var k = e.key;
    if (gPending && Date.now() - gPending < 1300) {
      gPending = 0;
      var dest = { o: "/#overview", r: "/#runs", h: "/hub", w: "/wizard", c: "/control", s: "/#settings" }[k.toLowerCase()];
      if (dest) { e.preventDefault(); if (location.pathname === "/" && dest.indexOf("/#") === 0) location.hash = dest.slice(2); else location.href = dest; }
      return;
    }
    if (k === "g") { gPending = Date.now(); return; }
    if (k === "?") { e.preventDefault(); openHelp("shortcuts"); }
    else if (k === "t") window.ConsoleTheme.toggle();
    else if (k === "d") toggleDensity();
    else if (k === "[") toggleSidebar();
    else if (k === "/") {
      var s = document.querySelector('[data-search]:not([hidden]), main input[type="search"]');
      if (s && s.offsetParent !== null) { e.preventDefault(); s.focus(); }
    }
  });

  /* ── Status polling: who am I, runner, live runs, notification feed ───────────────────────────── */
  var feed = { runs: [], seen: Number(lsGet("dashboard-feed-seen") || 0) };
  function stamp(r) { var t = Date.parse(r.finishedAt || r.startedAt || r.createdAt || ""); return isNaN(t) ? 0 : t; }
  function paintFeed() {
    var active = feed.runs.filter(function (r) { return UI.isLive(r.state); });
    livePill.hidden = !active.length;
    if (active.length) { UI.clear(livePill); livePill.appendChild(h("span", { class: "live-dot", "aria-hidden": "true" })); livePill.appendChild(h("span", { class: "lp-n", text: String(active.length) })); livePill.appendChild(h("span", { class: "lp-t", text: " running" })); }
    var unread = feed.runs.filter(function (r) { return !UI.isLive(r.state) && stamp(r) > feed.seen; });
    document.getElementById("notifDot").hidden = !unread.length;
    bell.setAttribute("aria-label", unread.length ? "Notifications, " + unread.length + " new" : "Notifications");
  }
  bell.addEventListener("click", function () {
    togglePop(bell, document.getElementById("notifWrap"), function () {
      var seenBefore = feed.seen;
      var list = h("div", { class: "pop-body" });
      var items = feed.runs.slice(0, 12);
      if (!items.length) list.appendChild(h("div", { class: "dd-empty", text: "No runs yet. Start one from the Test Hub." }));
      items.forEach(function (r) {
        var i = UI.statusInfo(r.verdict || r.state);
        var a = h("a", { class: "feed-item" + (!UI.isLive(r.state) && stamp(r) > seenBefore ? " is-new" : ""), href: "/#runs/" + r.id }, [
          h("span", { class: "badge " + i[1] }, icon(i[2], { size: 12, stroke: 2.4 })),
          h("span", {}, [h("strong", { text: r.name || r.id }), h("small", { text: (r.headline || i[0]) + " · " + UI.relTime(r.finishedAt || r.createdAt) })])]);
        list.appendChild(a);
      });
      feed.seen = Date.now(); lsSet("dashboard-feed-seen", String(feed.seen)); setTimeout(paintFeed, 0);
      return h("div", { class: "pop", role: "dialog", "aria-label": "Recent run activity" }, [h("div", { class: "pop-head" }, [h("span", { text: "Recent runs" }), h("a", { class: "btn btn-ghost btn-small", href: "/#runs", text: "View all" })]), list]);
    });
  });
  var failures = 0;
  function pollStatus() {
    if (document.hidden) return schedule(20000);
    UI.api("GET", "/api/runs").then(function (d) {
      failures = 0; feed.runs = d.runs || []; paintFeed();
      if (page !== "console") { connPill.className = "pill pill-ok"; connPill.textContent = "connected"; }
      window.dispatchEvent(new CustomEvent("console-runs", { detail: { runs: feed.runs, enabled: d.enabled } }));
    }).catch(function (e) {
      failures++;
      if (page !== "console" && (e.network || failures > 1)) { connPill.className = "pill pill-bad"; connPill.textContent = "offline"; }
    }).then(function () { schedule(feed.runs.some(function (r) { return UI.isLive(r.state); }) ? 4000 : 15000); });
  }
  var pollT = 0;
  function schedule(ms) { clearTimeout(pollT); pollT = setTimeout(pollStatus, ms); }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) schedule(300); });
  UI.api("GET", "/api/system").then(function (s) {
    var a = s.auth || {}, who = (a.user || "user") + (a.role ? " (" + a.role + ")" : "");
    userBtn.setAttribute("data-who", who);
    document.getElementById("avatar").textContent = (a.user || "?").slice(0, 2);
    var w = document.getElementById("whoami"); if (w && (w.textContent === "…" || !w.textContent)) w.textContent = a.user || "user";
    var en = !!(s.runner && s.runner.enabled);
    runnerPill.className = "pill " + (en ? "pill-ok" : "pill-muted"); runnerPill.textContent = en ? "runner on" : "runner off";
    runnerPill.title = en ? "This dashboard can start test runs." : "Start the dashboard with Scripts/start-dashboard.sh to enable running tests from here.";
  }).catch(function () { /* the page's own scripts report connection problems */ });
  pollStatus();

  window.Shell = {
    toast: toast, dialog: dialog, confirm: confirmDialog, prompt: promptDialog, registerCommands: registerCommands, openPalette: openPalette, addShortcuts: addShortcuts,
    setTitle: setTitle, syncNav: syncNav, openHelp: openHelp, toggleDensity: toggleDensity, toggleSidebar: toggleSidebar, page: page, mod: MOD
  };
})();
