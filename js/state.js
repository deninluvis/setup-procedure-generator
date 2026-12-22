// App state, navigation, saving and per-browser view settings.
// Loaded after js/utils.js, js/storage.js and js/zip.js; the other app
// files (views, undo, transfer, pdf, events, app) use these globals.
const $ = (s) => document.querySelector(s);
// Screens: T = "co" company setup, "h" home, "p" products, "m" machines,
// "x" export & import, "pt" spare parts (PID = the open part).
let S = { lines: [], machines: [] },
  // Export & import page: tree grouping ("line" or "dept") and filter text
  GRP = "line",
  XF = "",
  HS = "", // home page search text
  SECS = new Set(), // product/machine page sections the person closed
  HELPS = { x: false, item: false }, // help panels open? x = Export & import, item = product/machine page (closed at first)
  LASTMISS = [], // photos missing in the last import, shown with the result
  WM = false, // add a company/department watermark to downloaded PDFs
  PS = "medium", // photo size in the PDF: "small", "medium" or "large"
  PL = true,
  DM = "big", // DRAFT mark on PDFs that are not approved: "big" (across the page), "small" (in the header) or "none"
  // Order of the line, product and machine lists: "man" (as arranged) or "az" (by name)
  SORT = { l: "man", p: "man", m: "man" },
  // Recently opened on Home, newest first: "p:<id>", "m:<id>", "pt:<id>" (this browser only)
  RECENT = [],
  PINS = [], // pinned to Home, in pinned order: same keys as RECENT (this browser only)
  RECALL = false, // Home shows all 10 recently opened, not just 5
  THEME = "auto", // "auto" (follow the device), "light" or "dark"
  V = { l: null, p: null },
  // Export & import page: export ticks, pending import, collapsed tree groups, result message
  EXS = new Set(),
  IMP = null,
  COL = new Set(),
  XMSG = "",
  T = "h",
  MID = null,
  PID = null,
  RID = null, // open daily report
  PQ = ""; // parts page search text
// Set up state from saved data (see the Store.load() call at the end).
function initState(data) {
  S = data && typeof data == "object" ? data : {};
  S.machines = S.machines || [];
  S.lines = S.lines || [];
  S.parts = S.parts || [];
  S.reports = S.reports || [];
  S.co = normCo(S.co);
  splitParts(S);
  if (!S.co.done && !S.co.depts.length) S.co.depts = [{ id: id(), name: "" }];
  T = S.co.done ? "h" : "co";
}

// Saving: every change is saved straight away (photos are stored separately,
// so a save is small). If a save is still running, one more follows it.
// writeNow() saves at once and resolves false if storage is full.
let writing = null,
  dirty = false,
  fullShown = false;
// "Saved" in the top bar: SAVE_ST = "saving", "saved" or "fail". Updated in
// place, so typing is not interrupted.
let SAVE_ST = "saved";
const saveHtml = () =>
  SAVE_ST == "fail"
    ? `${IC.warn}<span>Not saved</span>`
    : SAVE_ST == "saving"
      ? `<span>Saving…</span>`
      : `${IC.check}<span>Saved</span>`;
function showSave(st) {
  SAVE_ST = st;
  const el = document.getElementById("svd");
  if (el) {
    el.className = "svd " + st;
    el.innerHTML = saveHtml();
  }
}
let saveTimer = null;
const writeNow = async () => {
  // "Saving…" only when a save takes a while, so it does not flicker.
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => showSave("saving"), 400);
  try {
    await Store.write(S);
    fullShown = false;
    clearTimeout(saveTimer);
    showSave("saved");
    return true;
  } catch (e) {
    clearTimeout(saveTimer);
    showSave("fail");
    if (!fullShown)
      alert(
        "Storage is full, so the last change was not saved. Export a backup, then remove some photos or products.",
      );
    fullShown = true;
    return false;
  }
};
// EDITS counts changes, so Undo can warn when it would also throw away
// later work. quiet = not a change by the user (e.g. a log entry).
let EDITS = 0;
const save = (quiet) => {
  if (!quiet) EDITS++;
  if (writing) {
    dirty = true;
    return;
  }
  writing = writeNow().finally(() => {
    writing = null;
    if (dirty) {
      dirty = false;
      save(true);
    }
  });
};
const BAD_IMG =
  "This image could not be read. Please use a PNG, JPG or SVG file. (iPhone HEIC photos may need converting first.)";
const L = () => S.lines.find((x) => x.id == V.l),
  P = () => {
    if (T == "m") return S.machines.find((x) => x.id == MID);
    const l = L();
    return l && l.products.find((x) => x.id == V.p);
  };

// Install as an app: INSTALL_EV = the browser's install offer (Chrome, Edge,
// Android), kept by app.js until the person selects Install app.
let INSTALL_EV = null;
const isInstalled = () =>
  !!(
    navigator.standalone ||
    (window.matchMedia && matchMedia("(display-mode: standalone)").matches)
  );

// ---------- View settings ----------
// "Group by" and collapsed groups on the Export & import page are remembered
// in this browser only (a convenience, not part of your data or backups).
const VIEW_KEY = "sp-view";
function loadView() {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) || "{}");
    if (v.grp == "line" || v.grp == "dept") GRP = v.grp;
    if (typeof v.help == "boolean") HELPS.x = v.help; // older setting
    if (typeof v.wm == "boolean") WM = v.wm;
    if (PHOTO_SIZES[v.ps]) PS = v.ps;
    if (typeof v.pl == "boolean") PL = v.pl;
    if (typeof v.dm == "boolean")
      DM = v.dm ? "big" : "none"; // older tick box
    else if (DRAFT_MARKS[v.dm]) DM = v.dm;
    if (Array.isArray(v.rec))
      RECENT = v.rec.filter((x) => typeof x == "string").slice(0, 10);
    if (Array.isArray(v.pin))
      PINS = v.pin.filter((x) => typeof x == "string").slice(0, 20);
    if (v.sort && typeof v.sort == "object")
      for (const k in SORT)
        if (["man", "az"].includes(v.sort[k])) SORT[k] = v.sort[k];
    if (["auto", "light", "dark"].includes(v.theme)) THEME = v.theme;
    if (v.helps && typeof v.helps == "object")
      for (const k in HELPS)
        if (typeof v.helps[k] == "boolean") HELPS[k] = v.helps[k];
    if (Array.isArray(v.sec))
      SECS = new Set(v.sec.filter((x) => typeof x == "string").slice(0, 20));
    if (Array.isArray(v.col))
      COL = new Set(v.col.filter((x) => typeof x == "string").slice(0, 500));
  } catch (e) {}
  // These sections start closed each time the app opens.
  for (const k of ["pack", "ppe", "sign"]) SECS.add(k);
  applyTheme();
}
// Light or dark look: data-theme on <html> overrides the device setting.
function applyTheme() {
  if (THEME == "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = THEME;
}
function saveView() {
  try {
    localStorage.setItem(
      VIEW_KEY,
      JSON.stringify({
        grp: GRP,
        col: [...COL],
        sec: [...SECS],
        helps: HELPS,
        wm: WM,
        ps: PS,
        pl: PL,
        dm: DM,
        sort: SORT,
        rec: RECENT,
        pin: PINS,
        theme: THEME,
      }),
    );
  } catch (e) {}
}
