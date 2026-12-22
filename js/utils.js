// Pure helpers shared by app.js. Loaded as a classic script in the browser,
// and as a CommonJS module by the tests.

const id = () => Math.random().toString(36).slice(2, 9);
const esc = (s) =>
  String(s == null ? "" : s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
// Time in minutes from hours and minutes fields, or null when both are empty.
const toMinutes = (h, m) => {
  h = String(h ?? "").trim();
  m = String(m ?? "").trim();
  if (h === "" && m === "") return null;
  return Math.max(0, Math.round((+h || 0) * 60 + (+m || 0)));
};

// Format minutes as "1 h 30 min". Empty string for null.
const fmtTime = (mins) =>
  mins == null ? "" : `${Math.floor(mins / 60)} h ${mins % 60} min`;

// Format a byte count, e.g. 512 KB, 12.3 MB, 1.5 GB.
const fmtBytes = (n) =>
  n < 1024 * 1024
    ? Math.max(1, Math.round(n / 1024)) + " KB"
    : n < 1024 ** 3
      ? (n / 1024 ** 2).toFixed(1) + " MB"
      : (n / 1024 ** 3).toFixed(1) + " GB";

// Returns normalized {lines, machines, co, logo?} data from a parsed backup, or null if invalid.
const parseBackup = (j) => {
  if (!j || !Array.isArray(j.lines)) return null;
  const b = {
    lines: j.lines,
    machines: Array.isArray(j.machines) ? j.machines : [],
    parts: Array.isArray(j.parts) ? j.parts : [],
    reports: Array.isArray(j.reports) ? j.reports : [],
  };
  if (typeof j.logo == "string" && j.logo.startsWith("data:image/"))
    b.logo = j.logo;
  if (j.partLists) b.partLists = true;
  b.co = normCo(j.co);
  return b;
};

// Normalize company details to { name, depts: [{id, name}], done? }.
// Older data stored a single department as the string co.dept.
const normCo = (co) => {
  co = co && typeof co == "object" ? co : {};
  const out = { name: String(co.name ?? ""), depts: [] };
  if (Array.isArray(co.depts))
    out.depts = co.depts
      .filter((d) => d && typeof d == "object")
      .map((d) => ({ id: String(d.id || id()), name: String(d.name ?? "") }));
  else if (String(co.dept ?? "").trim())
    out.depts = [{ id: "d1", name: String(co.dept).trim() }];
  if (co.done && out.name.trim()) out.done = true;
  return out;
};

// Department id for a product/machine. Older items (no dept field) use the first one.
const deptOf = (p, co) =>
  p.dept === undefined ? (co.depts[0] || {}).id || "" : p.dept;

// Department name for an id, or "" when none or deleted.
const deptName = (deptId, co) =>
  (co.depts.find((d) => d.id == deptId) || {}).name || "";

// A step or sub-step keeps its first photo in img and any further photos in
// more (an array, left out when empty), so older data stays the same.
const photosOf = (o) =>
  [o && o.img, ...((o && Array.isArray(o.more) && o.more) || [])].filter(
    Boolean,
  );
function setPhotos(o, arr) {
  const a = arr.filter(Boolean);
  o.img = a[0] || "";
  if (a.length > 1) o.more = a.slice(1);
  else delete o.more;
}
// o with img and more passed through f (more only when it is there).
const withPhotos = (o, f, g = f) => ({
  ...o,
  img: f(o.img, 0) || "",
  ...(Array.isArray(o.more)
    ? { more: o.more.map((v, n) => g(v, n + 1)).filter(Boolean) }
    : {}),
});

// File name of a PDF: "Widget A - WA-100-B - Rev 4 - 2026-11-27.pdf", with
// " - DRAFT" when not approved and "REVIEW - " for an approver's review copy.
const pdfName = (p, approved, review, d = new Date()) =>
  (review ? "REVIEW - " : "") +
  [
    safeName(p.name, "Setup procedure"),
    String(p.code || "").trim() && safeName(p.code, ""),
    "Rev " + safeName(p.rev || "1", "1"),
    dateStamp(d),
  ]
    .filter(Boolean)
    .join(" - ") +
  (approved || review ? "" : " - DRAFT") +
  ".pdf";

// Machine settings rows that have a parameter name: p.set = [{ n, v, u }]
// (parameter, value, unit).
const settingsOf = (p) =>
  (p.set || []).filter((x) => x && String(x.n || "").trim());
// The free table of a product: p.tbl = { h: heading, c: [column headings],
// r: [[cell, …], …] }. Returns a clean copy, or null when there is none.
// Products made before 1.14.0 have machine settings (p.set) instead: shown as
// a table, and changed into p.tbl at the first edit (so approvals still match).
const MAX_COLS = 10;
const tableOf = (p) => {
  const s = (v) => String(v ?? ""),
    list = (v) => (Array.isArray(v) ? v : []);
  if (!p.tbl)
    return list(p.set).length
      ? {
          h: "Machine settings",
          c: ["Parameter", "Value", "Unit"],
          r: p.set.map((x) => [s(x.n), s(x.v), s(x.u)]),
        }
      : null;
  const c = list(p.tbl.c).slice(0, MAX_COLS).map(s);
  return {
    h: s(p.tbl.h),
    c,
    r: list(p.tbl.r).map((row) => c.map((_, j) => s(list(row)[j]))),
  };
};
// Cells copied from Excel or Google Sheets (tabs and lines) as rows of text.
// A cell with a line break or tab comes in quotes; a line break becomes a space.
// Empty rows and columns at the end are left out.
function parseCells(text) {
  const rows = [[]],
    re = /(?:"((?:[^"]|"")*)"(?=[\t\r\n]|$)|([^\t\r\n]*))(\t|\r\n|\r|\n|$)/y;
  for (let m; (m = re.exec(text)); ) {
    const v = m[1] === undefined ? m[2] : m[1].replace(/""/g, '"');
    rows[rows.length - 1].push(v.replace(/\s+/g, " ").trim());
    if (!m[3]) break;
    if (m[3] != "\t") rows.push([]);
  }
  while (rows.length && !rows[rows.length - 1].some(Boolean)) rows.pop();
  const w = Math.max(
    0,
    ...rows.map((r) => r.reduce((n, v, j) => (v ? j + 1 : n), 0)),
  );
  return rows.map((r) => Array.from({ length: w }, (_, j) => r[j] || ""));
}
// Put pasted cells in table t (changes it) from row i, column j; i = -1 is the
// column headings. Adds the rows and columns it needs, up to the limits.
// Returns what did not fit: { rows, cols }.
const MAX_PASTE = 200;
function pasteCells(t, i, j, cells) {
  const w = cells.length ? cells[0].length : 0,
    cols = Math.max(0, j + w - MAX_COLS),
    rows = Math.max(0, cells.length - MAX_PASTE);
  while (t.c.length < Math.min(j + w, MAX_COLS)) {
    t.c.push("");
    t.r.forEach((r) => r.push(""));
  }
  cells.slice(0, MAX_PASTE).forEach((row, k) => {
    while (t.r.length <= i + k) t.r.push(t.c.map(() => ""));
    const to = i + k < 0 ? t.c : t.r[i + k];
    row.slice(0, MAX_COLS - j).forEach((v, n) => (to[j + n] = v));
  });
  return { rows, cols };
}
// The table as printed: rows with something in them; null when there are none.
const printTable = (p) => {
  const t = tableOf(p.tbl ? p : { set: settingsOf(p) });
  if (!t) return null;
  const r = t.r
    .map((row) => row.map((v) => v.trim()))
    .filter((row) => row.some(Boolean));
  return r.length ? { h: t.h.trim(), c: t.c.map((v) => v.trim()), r } : null;
};

// Things worth checking before printing a procedure, in plain words ([] = fine).
// kind = "product" / "machine".
function pdfChecks(p, kind) {
  const out = [],
    s = (x) => String(x ?? "").trim(),
    steps = p.steps || [];
  if (!(p.prod || []).length) out.push(`There is no ${kind} photo.`);
  // Hazard signs (keys "w_…") and actions ("m_…") are not equipment.
  if (!(p.ppe || []).some((k) => !/^[wm]_/.test(k)) && !s(p.ppeo))
    out.push("No safety equipment is ticked.");
  if (!(p.tools || []).some((t) => s(t.n))) out.push("No tools are listed.");
  if (!steps.length) out.push("There are no steps.");
  steps.forEach((st, i) => {
    if (!s(st.h) && !s(st.t)) out.push(`Step ${i + 1} has no text.`);
    if (st.warn !== undefined && !s(st.warn))
      out.push(`Step ${i + 1} has an empty warning or note.`);
    (st.subs || []).forEach((u, j) => {
      if (!s(u.t)) out.push(`Step ${i + 1}.${j + 1} has no text.`);
      if (u.warn !== undefined && !s(u.warn))
        out.push(`Step ${i + 1}.${j + 1} has an empty warning or note.`);
    });
  });
  return out;
}

// A spare part with its photos passed through f (kept like a step's: img, more).
const partImgs = (x, f) => (photosOf(x).length ? withPhotos(x, f) : x);
// Copy of S with every image value passed through fn (product/machine photos,
// packaging/panel photos, step photos and the logo). test picks which values.
const mapImgs = (S, test, fn) => {
  const c = (v) => (test(v) ? fn(v) : v);
  const item = (p) => ({
    ...p,
    prod: (p.prod || []).map(c).filter(Boolean),
    pack: (p.pack || []).map(c).filter(Boolean),
    steps: (p.steps || []).map((s) => ({
      ...withPhotos(s, c),
      ...(Array.isArray(s.subs)
        ? { subs: s.subs.map((u) => withPhotos(u, c)) }
        : {}),
    })),
    // Revision history: each saved revision is a full copy with its photos.
    ...(Array.isArray(p.hist)
      ? {
          hist: p.hist.map((h) =>
            h && h.snap ? { ...h, snap: item(h.snap) } : h,
          ),
        }
      : {}),
  });
  const out = {
    ...S,
    lines: (S.lines || []).map((l) => ({
      ...l,
      products: (l.products || []).map(item),
    })),
    machines: (S.machines || []).map(item),
  };
  if (Array.isArray(S.parts)) out.parts = S.parts.map((x) => partImgs(x, c));
  if (S.logo !== undefined) out.logo = c(S.logo) || undefined;
  if (out.logo === undefined) delete out.logo;
  return out;
};

// ---------- Backup and single-item export (ZIP) ----------

// Local date as YYYY-MM-DD, for file names.
const dateStamp = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Name that is safe as a file or folder name on Windows, macOS and Linux.
const safeName = (s, fallback) =>
  String(s || "")
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .replace(/[. ]+$/, "")
    .slice(0, 60) || fallback;

// File extension for image data, e.g. "jpg" or "png".
const imgExt = (dataUrl) => {
  const m = /^data:image\/([a-z0-9]+)/i.exec(dataUrl || ""),
    t = m ? m[1].toLowerCase() : "jpg";
  return t == "jpeg" ? "jpg" : t;
};

const isImgData = (v) => typeof v == "string" && v.startsWith("data:image/");
// In a ZIP's data.json, an image is a file path instead of image data.
const isImgPath = (v) =>
  typeof v == "string" && v !== "" && !v.startsWith("data:");

// Assigns readable, unique file paths to images. Same image -> same file.
const imgPlanner = () => {
  const files = [],
    used = new Set(),
    byData = new Map();
  const folder = (f) => {
    let q = f,
      n = 2;
    while (used.has(q.toLowerCase())) q = `${f} (${n++})`;
    used.add(q.toLowerCase());
    return q;
  };
  const put = (v, path) => {
    if (!isImgData(v)) return v;
    if (byData.has(v)) return byData.get(v);
    const p = `${path}.${imgExt(v)}`;
    files.push([p, v]);
    byData.set(v, p);
    return p;
  };
  // kinds: names for the two photo groups, e.g. ["product", "packaging"]
  const item = (p, path, kinds) => {
    const f = folder(path);
    return {
      ...p,
      // Earlier approved revisions: photos that did not change share a file.
      ...(Array.isArray(p.hist)
        ? {
            hist: p.hist.map((h, k) =>
              h && h.snap
                ? {
                    ...h,
                    snap: item(
                      h.snap,
                      `${f}/rev-${safeName(h.rev, String(k + 1))}`,
                      kinds,
                    ),
                  }
                : h,
            ),
          }
        : {}),
      prod: (p.prod || []).map((v, i) => put(v, `${f}/${kinds[0]}-${i + 1}`)),
      pack: (p.pack || []).map((v, i) => put(v, `${f}/${kinds[1]}-${i + 1}`)),
      steps: (p.steps || []).map((s, i) => {
        // step-2.jpg, then step-2 (2).jpg, step-2 (3).jpg … for more photos
        const at = (b) => (v, n) => put(v, n ? `${b} (${n + 1})` : b);
        return {
          ...withPhotos(s, at(`${f}/step-${i + 1}`)),
          ...(Array.isArray(s.subs)
            ? {
                subs: s.subs.map((u, j) =>
                  withPhotos(u, at(`${f}/step-${i + 1}-${j + 1}`)),
                ),
              }
            : {}),
        };
      }),
    };
  };
  const part = (x) => {
    if (!photosOf(x).length) return x;
    const f = folder(`photos/Spare parts/${safeName(x.name, "Part")}`);
    return partImgs(x, (v, n) => put(v, `${f}/photo-${n + 1}`));
  };
  return { files, put, item, part };
};
const PROD_KINDS = ["product", "packaging"],
  MACH_KINDS = ["machine", "panel"];

// Full backup -> { data, files }. data goes in data.json with image paths;
// files is [[path, imageData]] for the photos/ folder and the logo.
const planBackup = (S) => {
  const pl = imgPlanner(),
    data = {
      format: "setup-procedures-backup",
      version: 2,
      exported: dateStamp(),
      ...S,
      lines: (S.lines || []).map((l) => ({
        ...l,
        products: (l.products || []).map((p) =>
          pl.item(
            p,
            `photos/${safeName(l.name, "Line")}/${safeName(p.name, "Product")}`,
            PROD_KINDS,
          ),
        ),
      })),
      machines: (S.machines || []).map((m) =>
        pl.item(
          m,
          `photos/Machines/${safeName(m.name, "Machine")}`,
          MACH_KINDS,
        ),
      ),
    };
  if (Array.isArray(S.parts)) data.parts = S.parts.map(pl.part);
  if (S.logo) data.logo = pl.put(S.logo, "logo");
  else delete data.logo;
  return { data, files: pl.files };
};

// Products and machines -> { data, files }, to share with another app.
// list: [{ p, kind: "product" | "machine", line, dept }] (line and dept are names).
// company: optional { co, logo } to include company name, departments and logo.
// parts: optional spare parts for these items, from partsForItems().
const planItems = (list, company, parts) => {
  const pl = imgPlanner();
  const data = {
    format: "setup-procedures-items",
    version: 1,
    partLists: true, // parts say which products use them (see splitParts)
    exported: dateStamp(),
    items: list.map(({ p, kind, line, dept }) => ({
      kind,
      line: line || "",
      dept: dept || "",
      item:
        kind == "machine"
          ? pl.item(
              p,
              `photos/Machines/${safeName(p.name, "Machine")}`,
              MACH_KINDS,
            )
          : pl.item(
              p,
              `photos/${safeName(line, "Products")}/${safeName(p.name, "Product")}`,
              PROD_KINDS,
            ),
    })),
  };
  if (parts && parts.length) data.parts = parts.map(pl.part); // from partsForItems()
  if (company) {
    data.company = {
      name: company.co.name,
      depts: company.co.depts.map((d) => d.name).filter((n) => n.trim()),
    };
    if (company.logo) data.company.logo = pl.put(company.logo, "logo");
  }
  return { data, files: pl.files };
};

const ITEM_FORMATS = ["setup-procedures-item", "setup-procedures-items"];

// Items in a shared file as [{ kind, line, dept, item }], or null if the file
// is not a product/machine export. Reads both the list format and the older
// single-item format.
const itemPacks = (data) => {
  if (!data || typeof data != "object") return null;
  const ok = (x) => x && x.item && typeof x.item == "object";
  const norm = (x) => ({
    ...x,
    kind: x.kind == "machine" ? "machine" : "product",
  });
  if (data.format == "setup-procedures-item")
    return ok(data) ? [norm(data)] : null;
  if (data.format == "setup-procedures-items" && Array.isArray(data.items)) {
    const items = data.items.filter(ok).map(norm);
    return items.length ? items : null;
  }
  return null;
};

// Every product and machine in a department, or in a product line, ready for planItems().
const itemsWhere = (S, keep) =>
  [
    ...S.lines.flatMap((l) =>
      l.products.map((p) => ({
        p,
        kind: "product",
        line: l.name,
        dept: deptName(deptOf(p, S.co), S.co),
      })),
    ),
    ...S.machines.map((p) => ({
      p,
      kind: "machine",
      line: "",
      dept: deptName(deptOf(p, S.co), S.co),
    })),
  ].filter(keep);
const deptItems = (S, deptId) =>
  itemsWhere(S, (x) => deptOf(x.p, S.co) == deptId);
const lineItems = (S, lineId) => {
  const l = S.lines.find((x) => x.id == lineId);
  return l
    ? itemsWhere(S, (x) => x.kind == "product" && l.products.includes(x.p))
    : [];
};

// Image fields of a whole backup, or of each item (and company logo) in a
// shared file, through fn.
const mapFileImgs = (data, test, fn) => {
  if (!ITEM_FORMATS.includes(data.format)) return mapImgs(data, test, fn);
  const packs = itemPacks(data) || [],
    items = mapImgs({ machines: packs.map((x) => x.item) }, test, fn).machines,
    out =
      data.format == "setup-procedures-item"
        ? { ...data, item: items[0] }
        : {
            ...data,
            items: (data.items || [])
              .filter((x) => x && x.item)
              .map((x, i) => ({ ...x, item: items[i] })),
          };
  if (Array.isArray(data.parts))
    out.parts = data.parts.map((x) =>
      partImgs(x, (v) => (test(v) ? fn(v) : v)),
    );
  if (data.company && data.company.logo !== undefined) {
    const logo = mapImgs({ logo: data.company.logo }, test, fn).logo;
    out.company = { ...data.company };
    if (logo) out.company.logo = logo;
    else delete out.company.logo;
  }
  return out;
};

// Every photo a data.json refers to, with where it belongs, so a missing one
// can be reported clearly: [{ path, item, kind, line, what }].
// kind is "product", "machine", "part" or "logo".
const imgRefs = (data) => {
  const out = [];
  if (!data || typeof data != "object") return out;
  const walk = (p, kind, line) => {
    if (!p || typeof p != "object") return;
    const [a, b] =
        kind == "machine"
          ? ["Machine photo", "Control panel photo"]
          : ["Product photo", "Packaging photo"],
      add = (v, what) =>
        isImgPath(v) &&
        out.push({
          path: v,
          item: String(p.name || "Untitled"),
          kind,
          line: line || "",
          what,
        });
    (p.prod || []).forEach((v, i) => add(v, `${a} ${i + 1}`));
    (p.pack || []).forEach((v, i) => add(v, `${b} ${i + 1}`));
    (p.steps || []).forEach((s, i) => {
      if (!s) return;
      const all = (o, what) =>
        [o.img, ...(Array.isArray(o.more) ? o.more : [])].forEach((v, n) =>
          add(v, n ? `${what} ${n + 1}` : what),
        );
      all(s, `Step ${i + 1} photo`);
      (Array.isArray(s.subs) ? s.subs : []).forEach(
        (u, j) => u && all(u, `Step ${i + 1}.${j + 1} photo`),
      );
    });
  };
  (Array.isArray(data.parts) ? data.parts : []).forEach((x) =>
    photosOf(x).forEach(
      (v, i) =>
        isImgPath(v) &&
        out.push({
          path: v,
          item: String(x.name || "Untitled"),
          kind: "part",
          line: "",
          what: `Photo ${i + 1}`,
        }),
    ),
  );
  const logo = (v) =>
    isImgPath(v) &&
    out.push({
      path: v,
      item: "Company logo",
      kind: "logo",
      line: "",
      what: "Logo",
    });
  if (ITEM_FORMATS.includes(data.format)) {
    (itemPacks(data) || []).forEach((pk) =>
      walk(
        pk.item,
        pk.kind,
        pk.kind == "product" ? String(pk.line || "").trim() || "Imported" : "",
      ),
    );
    if (data.company) logo(data.company.logo);
  } else {
    (data.lines || []).forEach((l) =>
      (l.products || []).forEach((p) => walk(p, "product", l.name)),
    );
    (data.machines || []).forEach((m) => walk(m, "machine", ""));
    logo(data.logo);
  }
  return out;
};

// A file in the ZIP whose name is close to a missing one: same name in another
// letter case or with another image extension, or the same file name in
// another folder. Returns its path, or "".
const similarPath = (path, names) => {
  const base = (p) =>
      p
        .toLowerCase()
        .replace(/\.(jpe?g|png|webp|gif|heic|heif|bmp|tiff?|svg)$/, ""),
    want = base(path),
    file = path.split("/").pop().toLowerCase();
  return (
    names.find((n) => n != path && base(n) == want) ||
    names.find((n) => n != path && n.split("/").pop().toLowerCase() == file) ||
    ""
  );
};

// The image paths a data.json refers to.
const imgPaths = (data) => {
  const want = new Set();
  if (data) mapFileImgs(data, isImgPath, (v) => (want.add(v), v));
  return want;
};

// Put image data back in place of paths. imgs: Map(path -> imageData).
// Returns { data, missing } where missing counts images not found.
const restoreImgs = (data, imgs) => {
  let missing = 0;
  const out = mapFileImgs(data, isImgPath, (v) => {
    const d = imgs.get(v);
    if (!d) missing++;
    return d || "";
  });
  return { data: out, missing };
};

// Backup reminder: whole days since a time, and whether a backup is due.
const DAY = 24 * 60 * 60 * 1000;
const daysSince = (ts, now = Date.now()) => {
  const a = new Date(ts),
    b = new Date(now);
  a.setHours(0, 0, 0, 0);
  b.setHours(0, 0, 0, 0);
  return Math.round((b - a) / DAY);
};
const agoText = (ts, now = Date.now()) => {
  if (!ts) return "never";
  const d = daysSince(ts, now);
  return d <= 0 ? "today" : d == 1 ? "yesterday" : `${d} days ago`;
};
const hasItems = (S) =>
  S.machines.length > 0 || S.lines.some((l) => l.products.length > 0);
const backupDue = (S, now = Date.now(), days = 7) =>
  hasItems(S) && (!S.lastBackup || daysSince(S.lastBackup, now) >= days);

// ---------- Universal import ----------

// Every product and machine of a backup as packs, like a shared file has.
const backupPacks = (b) => [
  ...b.lines.flatMap((l) =>
    (l.products || []).map((p) => ({
      kind: "product",
      line: l.name,
      dept: deptName(deptOf(p, b.co), b.co),
      item: p,
    })),
  ),
  ...b.machines.map((p) => ({
    kind: "machine",
    line: "",
    dept: deptName(deptOf(p, b.co), b.co),
    item: p,
  })),
];

// What an imported file holds: { packs, company, full, parts } or null if not valid.
// parts: spare parts with their links as names (see partsOut).
// full is the whole backup (for "replace everything"); company is
// { name, depts: [names], logo? } or null.
const fileContents = (data) => {
  if (!data || typeof data != "object") return null;
  if (ITEM_FORMATS.includes(data.format)) {
    const packs = itemPacks(data) || [],
      c = data.company && typeof data.company == "object" ? data.company : null,
      company = c
        ? {
            name: String(c.name || ""),
            depts: (Array.isArray(c.depts) ? c.depts : []).map(String),
            logo: c.logo || undefined,
          }
        : null;
    let parts = Array.isArray(data.parts) ? data.parts : [];
    // Older file: a part linked to a line was used by all of its products.
    if (!data.partLists)
      parts = parts.map((x) =>
        x && Array.isArray(x.at)
          ? {
              ...x,
              at: [
                ...x.at,
                ...packs
                  .filter(
                    (pk) =>
                      pk.kind == "product" &&
                      x.at.some(
                        (u) => u && u.line != null && sameLine(u.line, pk.line),
                      ),
                  )
                  .map((pk) => ({ product: pk.item.name, line: pk.line })),
              ],
            }
          : x,
      );
    return packs.length || company
      ? { packs, company, full: null, parts }
      : null;
  }
  const b = parseBackup(data);
  if (!b) return null;
  splitParts(b);
  return {
    packs: backupPacks(b),
    company: {
      name: b.co.name,
      depts: b.co.depts.map((d) => d.name).filter((n) => n.trim()),
      logo: b.logo,
    },
    full: b,
    parts: partsOut(b, b.parts),
    reports: b.reports,
  };
};

// Does a product/machine with this name already exist where it would go?
const findExisting = (S, pk) => {
  const name = String(pk.item.name || "")
      .trim()
      .toLowerCase(),
    same = (x) =>
      String(x.name || "")
        .trim()
        .toLowerCase() == name;
  if (pk.kind == "machine") return S.machines.some(same);
  const ln = (String(pk.line || "").trim() || "Imported").toLowerCase(),
    l = S.lines.find((x) => x.name.trim().toLowerCase() == ln);
  return !!l && l.products.some(same);
};

// Apply imported company details: name and logo (when given) replace the
// current ones; departments that are missing are added.
const mergeCompany = (S, c) => {
  if (c.name && c.name.trim()) S.co.name = c.name;
  if (c.logo) S.logo = c.logo;
  for (const n of c.depts || []) {
    if (
      n.trim() &&
      !S.co.depts.some(
        (d) => d.name.trim().toLowerCase() == n.trim().toLowerCase(),
      )
    )
      S.co.depts.push({ id: id(), name: n.trim() });
  }
};

// Add an imported product or machine to S (changes S). The department and
// product line are matched by name and created if missing. If an item with
// the same name exists there, replace(name, where) decides: true replaces it,
// false keeps both (the new one gets " (imported)").
// Returns { kind, lineId, item, replaced }.
// A name for matching: capitals and extra or special spaces do not count.
const nameKey = (n) =>
  String(n ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const addItem = (S, pk, replace) => {
  const it = { ...pk.item, id: id() };
  const dn = String(pk.dept || "").trim();
  it.dept = "";
  if (dn) {
    let d = S.co.depts.find(
      (x) => x.name.trim().toLowerCase() == dn.toLowerCase(),
    );
    if (!d) S.co.depts.push((d = { id: id(), name: dn }));
    it.dept = d.id;
  }
  let list,
    where,
    lineId = null;
  if (pk.kind == "machine") {
    list = S.machines;
    where = "Machines";
  } else {
    const ln = String(pk.line || "").trim() || "Imported";
    let l = S.lines.find((x) => nameKey(x.name) == nameKey(ln));
    if (!l) S.lines.push((l = { id: id(), name: ln, products: [] }));
    list = l.products;
    where = l.name;
    lineId = l.id;
  }
  const name = String(it.name || "")
      .trim()
      .toLowerCase(),
    i = list.findIndex(
      (x) =>
        String(x.name || "")
          .trim()
          .toLowerCase() == name,
    );
  if (i >= 0 && replace(it.name, where)) {
    it.id = list[i].id;
    list[i] = it;
    return { kind: pk.kind, lineId, item: it, replaced: true };
  }
  if (i >= 0) {
    // Keep both: give the new one a name not used yet in this list.
    const base = it.name,
      used = (n) =>
        list.some(
          (x) =>
            String(x.name || "")
              .trim()
              .toLowerCase() == n.toLowerCase(),
        );
    let n = 1;
    do it.name = base + (n == 1 ? " (imported)" : ` (imported ${n})`);
    while (used(it.name) && ++n);
  }
  list.push(it);
  return { kind: pk.kind, lineId, item: it, replaced: false };
};

// ---------- Spare parts ----------
// S.parts = [{ id, name, no (part number), locs: [location, …], note,
//   img, more (photos, as on a step),
//   at: ["l:<line id>" (line tag: products of that line can add the part),
//        "p:<product id>", "m:<machine id>" (uses the part)] }].
// S.partLists: true once products have their own lists (see splitParts).
const partKeys = (x) => (Array.isArray(x.at) ? x.at : []);
// A part's locations that are filled in.
const partLocs = (x) =>
  (Array.isArray(x.locs) ? x.locs : [])
    .map((v) => String(v ?? "").trim())
    .filter(Boolean);
// What a part is linked to: [{ key, kind: "line" | "product" | "machine",
// name, line (of a product) }]. Links to deleted things are skipped.
const partUses = (S, part) =>
  partKeys(part)
    .map((key) => {
      const k = key.slice(2);
      if (key.startsWith("p:")) {
        for (const l of S.lines) {
          const p = (l.products || []).find((x) => x.id == k);
          if (p) return { key, kind: "product", name: p.name, line: l.name };
        }
        return null;
      }
      const ln = key.startsWith("l:"),
        o = (ln ? S.lines : S.machines).find((x) => x.id == k);
      return o && { key, kind: ln ? "line" : "machine", name: o.name };
    })
    .filter(Boolean);
// Only the line tags, or only the products and machines that use the part.
const partTags = (S, x) => partUses(S, x).filter((u) => u.kind == "line");
const partUsers = (S, x) => partUses(S, x).filter((u) => u.kind != "line");
// "Line 1" / "Machine Press 2" (no "Line Line 1") / "Widget A (Line 1)".
const useName = (u) => {
  if (u.kind == "product") return `${u.name || "Untitled"} (${u.line})`;
  const w = u.kind == "line" ? "Line" : "Machine";
  return nameKey(u.name).startsWith(w.toLowerCase())
    ? u.name
    : `${w} ${u.name}`;
};
// Parts with a link: line tag "l:<id>", or used by "p:<id>" / "m:<id>".
const partsOfKey = (S, key) =>
  (S.parts || []).filter((x) => partKeys(x).includes(key));
// The link key of a product or machine.
const itemKey = (p, machine) => (machine ? "m:" : "p:") + p.id;
// Older data linked parts to whole lines: give every product of such a line
// the part once, so nothing it shows or prints changes (changes S).
const splitParts = (S) => {
  if (S.partLists) return;
  for (const x of S.parts || [])
    x.at = [
      ...new Set([
        ...partKeys(x),
        ...S.lines
          .filter((l) => partKeys(x).includes("l:" + l.id))
          .flatMap((l) => (l.products || []).map((p) => "p:" + p.id)),
      ]),
    ];
  S.partLists = true;
};
// Parts for a file: links as names ({line}, {machine} or {product, line}),
// because imported lines, products and machines get new ids.
const partsOut = (S, parts) =>
  (parts || []).map((x) => {
    const o = {
      name: String(x.name || ""),
      no: String(x.no || ""),
      locs: partLocs(x),
      note: String(x.note || ""),
      at: partUses(S, x).map((u) => ({
        [u.kind]: u.name,
        ...(u.kind == "product" ? { line: u.line } : {}),
      })),
    };
    if (photosOf(x).length) setPhotos(o, photosOf(x));
    return o;
  });
// Parts used by exported items (list as for planItems).
const partsForItems = (S, list) => {
  const keys = new Set(
    list.map(({ p, kind }) => itemKey(p, kind == "machine")),
  );
  return partsOut(
    S,
    (S.parts || []).filter((x) => partKeys(x).some((k) => keys.has(k))),
  );
};
const sameLine = (a, b) => {
  const k = (n) => nameKey(n) || "imported"; // the line addItem uses for ""
  return k(a) == k(b);
};
// Parts in a file that the imported items use. packs: the chosen packs, each
// with key = itemKey of the item it became. Links to these items become
// {key}; line tags stay as names; links to other items are left out.
const partsForPacks = (parts, packs) =>
  (parts || []).flatMap((x) => {
    if (!x || !Array.isArray(x.at)) return [];
    const use = packs.filter((pk) =>
      x.at.some(
        (u) =>
          u &&
          (pk.kind == "machine"
            ? u.machine != null && nameKey(u.machine) == nameKey(pk.item.name)
            : u.product != null &&
              nameKey(u.product) == nameKey(pk.item.name) &&
              sameLine(u.line, pk.line)),
      ),
    );
    return use.length
      ? [
          {
            ...x,
            at: [
              ...x.at.filter((u) => u && u.line != null && u.product == null),
              ...use.map((pk) => ({ key: pk.key })),
            ],
          },
        ]
      : [];
  });
// Most photos on one spare part.
const MAX_PART_PHOTOS = 5;
// Add imported parts (from partsForPacks) to S. A part with the same part
// number (or, without one, the same name) is the same part: its links are
// added, and its locations, note and photos are kept (filled in only when
// empty). Line tags go to lines with that name. Returns how many were new.
const mergeParts = (S, parts) => {
  S.parts = S.parts || [];
  const str = (v) => String(v ?? "");
  let added = 0;
  for (const x of Array.isArray(parts) ? parts : []) {
    if (!x || typeof x != "object") continue;
    const no = nameKey(x.no),
      nm = nameKey(x.name);
    if (!no && !nm) continue;
    let p = S.parts.find((y) =>
      no ? nameKey(y.no) == no : !nameKey(y.no) && nameKey(y.name) == nm,
    );
    if (!p) {
      S.parts.push(
        (p = {
          id: id(),
          name: str(x.name),
          no: str(x.no),
          locs: partLocs(x),
          note: str(x.note),
          at: [],
        }),
      );
      added++;
    } else {
      if (!partLocs(p).length) p.locs = partLocs(x);
      if (!str(p.note).trim()) p.note = str(x.note);
    }
    const ph = photosOf(x).filter(isImgData).slice(0, MAX_PART_PHOTOS);
    if (ph.length && !photosOf(p).length) setPhotos(p, ph);
    for (const u of Array.isArray(x.at) ? x.at : []) {
      if (!u || typeof u != "object") continue;
      const l =
          u.line != null &&
          u.product == null &&
          S.lines.find((l) => nameKey(l.name) == nameKey(u.line)),
        k = u.key || (l && "l:" + l.id);
      if (k && !partKeys(p).includes(k)) p.at = [...partKeys(p), k];
    }
  }
  return added;
};
// Parts list as CSV rows (header first).
const partsRows = (S) => [
  ["Part", "Part number", "Locations", "Line tags", "Used in", "Note"],
  ...(S.parts || []).map((x) => [
    x.name,
    x.no,
    partLocs(x).join("; "),
    partTags(S, x).map(useName).join("; "),
    partUsers(S, x).map(useName).join("; "),
    x.note,
  ]),
];

// ---------- Daily reports ----------
// S.reports = [{ id, date: "YYYY-MM-DD", by (name), own (login code hash),
//   shift, day ("" | "off" | "vac"), note, wo: [{ no, d, r, at, h, m }] (work orders completed: number,
//   description, remarks, line or machine key, hours, minutes),
//   ot: [{ d, r, h, m }] (other works) }]
const SHIFTS = { morning: "Morning", afternoon: "Afternoon", night: "Night" };
// r.day: "" = work day, or one of these. A vacation has a description
// (r.note); a day off has nothing. Work rows of such a day are kept (in case
// it is switched back) but not shown, counted or printed.
const DAY_TYPES = { off: "Day off", vac: "Vacation" };
const rpRows = (r) =>
  DAY_TYPES[r.day] ? { wo: [], ot: [] } : { wo: r.wo || [], ot: r.ot || [] };
// Minutes of a row, or null when no time is filled in.
const rowMins = (x) => toMinutes(x.h, x.m);
// Total minutes of a report, or null when no row has a time.
const rpTotal = (r) => {
  const t = [...rpRows(r).wo, ...rpRows(r).ot]
    .map(rowMins)
    .filter((v) => v != null);
  return t.length ? t.reduce((a, b) => a + b, 0) : null;
};
// "1:05" (hours:minutes) for Excel; "" for null.
const fmtHM = (mins) =>
  mins == null
    ? ""
    : `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")}`;
// The line or machine of a work order ("l:<id>" / "m:<id>"), as "Line 1" /
// "Machine Press 2"; "" when none or deleted.
const atName = (S, k) => {
  const u = k ? partUses(S, { at: [k] })[0] : null;
  return u ? useName(u) : "";
};
// Reports as CSV rows: one row per work order or other work.
const reportRows = (S, list) => [
  [
    "Date",
    "Name",
    "Shift",
    "Type",
    "W/O no.",
    "Line / machine",
    "Description",
    "Remarks",
    "Time (h:mm)",
  ],
  ...list.flatMap((r) => {
    const head = [r.date, r.by, (!r.day && SHIFTS[r.shift]) || ""];
    return [
      ...(DAY_TYPES[r.day]
        ? [
            [
              ...head,
              DAY_TYPES[r.day],
              "",
              "",
              r.day == "vac" ? r.note || "" : "",
              "",
              "",
            ],
          ]
        : []),
      ...rpRows(r).wo.map((x) => [
        ...head,
        "Work order",
        x.no,
        atName(S, x.at),
        x.d,
        x.r,
        fmtHM(rowMins(x)),
      ]),
      ...rpRows(r).ot.map((x) => [
        ...head,
        "Other work",
        "",
        "",
        x.d,
        x.r,
        fmtHM(rowMins(x)),
      ]),
    ];
  }),
];

// Sort order of reports: by date (newest first, or oldest first when asc);
// the same date by name, then shift (morning, afternoon, night, none).
const rpOrder = (asc) => (a, b) => {
  const sh = (r) => ["morning", "afternoon", "night"].indexOf(r.shift) >>> 0;
  return (
    (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) * (asc ? 1 : -1) ||
    nameKey(a.by).localeCompare(nameKey(b.by)) ||
    sh(a) - sh(b)
  );
};
// Imported reports to add: not already here (same id), and not a second
// report for a person and date already written (kept: the one here).
// Returns { add, skipped }.
const rpImport = (have, list) => {
  const key = (r) => (r.own || "") + "|" + r.date,
    ids = new Set(have.map((r) => r.id)),
    days = new Set(have.map(key)),
    add = [];
  let skipped = 0;
  for (const r of Array.isArray(list) ? list : []) {
    if (!r || !r.id || !Array.isArray(r.wo) || ids.has(r.id)) continue;
    if (days.has(key(r))) {
      skipped++;
      continue;
    }
    ids.add(r.id);
    days.add(key(r));
    add.push({ ...r, ot: r.ot || [] });
  }
  return { add, skipped };
};
// "1 h 30 min", "45 min", "2 h"; "" for null.
const fmtDur = (mins) =>
  mins == null
    ? ""
    : [
        Math.floor(mins / 60) && Math.floor(mins / 60) + " h",
        (mins % 60 || !mins) && (mins % 60) + " min",
      ]
        .filter(Boolean)
        .join(" ");
// "Monday, 30 November 2026"
const longDate = (d) => {
  const t = new Date(d + "T12:00:00");
  return isNaN(t)
    ? String(d || "")
    : t.toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
};
// Reports as a formal document to paste into Word or an email:
// { text, html }. html uses inline styles and plain tables so word
// processors keep the layout; text is the same as plain text.
const rpDoc = (S, list) => {
  const T = [],
    H = [],
    cell =
      "border:1px solid #000;padding:4px 6px;vertical-align:top;text-align:left",
    tbl = (heads, rows, w) =>
      `<table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:10pt;margin:4px 0 12px">` +
      `<tr>${heads.map((h, i) => `<th style="${cell};background:#eee;${w[i] ? "width:" + w[i] : ""}">${esc(h)}</th>`).join("")}</tr>` +
      rows
        .map(
          (r) =>
            `<tr>${r.map((v) => `<td style="${cell}">${esc(v).replace(/\n/g, "<br>")}</td>`).join("")}</tr>`,
        )
        .join("") +
      `</table>`;
  for (const r of list) {
    const { wo, ot } = rpRows(r),
      tot = rpTotal(r),
      meta = [
        ["Date", longDate(r.date)],
        ["Name", r.by || ""],
        ["Company", (S.co && S.co.name) || ""],
        ["Shift", (!r.day && SHIFTS[r.shift]) || ""],
        ["Status", DAY_TYPES[r.day] || "Work day"],
      ].filter(([, v]) => String(v).trim());
    // Plain text
    const t = ["DAILY WORK REPORT", ""];
    meta.forEach(([k, v]) => t.push(`${(k + ":").padEnd(12)} ${v}`));
    const desc = r.day == "vac" ? String(r.note || "").trim() : "";
    if (desc) t.push(`${"Description:".padEnd(12)} ${desc}`);
    const sec = (n, title, rows) => {
      t.push("", `${n}. ${title}`);
      if (!rows.length) t.push("   None.");
      rows.forEach((x, i) => {
        t.push(`${n}.${i + 1}  ${x.head}`);
        if (String(x.d || "").trim())
          t.push(`     Description: ${String(x.d).trim()}`);
        if (String(x.r || "").trim())
          t.push(`     Remarks: ${String(x.r).trim()}`);
      });
    };
    const woRows = wo.map((x) => ({
        head: [
          x.no ? "W/O " + x.no : "W/O –",
          atName(S, x.at),
          fmtDur(rowMins(x)),
        ]
          .filter(Boolean)
          .join(" · "),
        d: x.d,
        r: x.r,
      })),
      otRows = ot.map((x) => ({
        head: [
          String(x.d || "")
            .trim()
            .split("\n")[0] || "–",
          fmtDur(rowMins(x)),
        ]
          .filter(Boolean)
          .join(" · "),
        r: x.r,
      }));
    const work = !DAY_TYPES[r.day];
    if (work) {
      sec(1, "WORK ORDERS COMPLETED", woRows);
      sec(2, "OTHER WORKS", otRows);
      t.push("", `TOTAL WORKING TIME: ${tot == null ? "–" : fmtDur(tot)}`);
    }
    T.push(t.join("\n"));
    // HTML
    let h =
      `<div style="font-family:Arial,sans-serif;font-size:10pt"><p style="font-size:14pt;font-weight:bold;margin:0 0 6px">Daily Work Report</p>` +
      `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;margin-bottom:10px">${meta
        .map(
          ([k, v]) =>
            `<tr><td style="padding:2px 12px 2px 0;font-weight:bold">${esc(k)}</td><td style="padding:2px 0">${esc(v)}</td></tr>`,
        )
        .join("")}${
        desc
          ? `<tr><td style="padding:2px 12px 2px 0;font-weight:bold">Description</td><td style="padding:2px 0">${esc(desc)}</td></tr>`
          : ""
      }</table>`;
    if (work) {
      h +=
        `<p style="font-weight:bold;margin:8px 0 2px">1. Work orders completed</p>` +
        (wo.length
          ? tbl(
              [
                "No.",
                "W/O no.",
                "Line / machine",
                "Description",
                "Remarks",
                "Time",
              ],
              wo.map((x, i) => [
                `1.${i + 1}`,
                x.no,
                atName(S, x.at),
                x.d,
                x.r,
                fmtDur(rowMins(x)),
              ]),
              ["7%", "12%", "16%", "", "22%", "10%"],
            )
          : `<p style="margin:0 0 12px">None.</p>`) +
        `<p style="font-weight:bold;margin:8px 0 2px">2. Other works</p>` +
        (ot.length
          ? tbl(
              ["No.", "Description", "Remarks", "Time"],
              ot.map((x, i) => [`2.${i + 1}`, x.d, x.r, fmtDur(rowMins(x))]),
              ["7%", "", "30%", "10%"],
            )
          : `<p style="margin:0 0 12px">None.</p>`) +
        `<p style="font-weight:bold;margin:8px 0">Total working time: ${esc(tot == null ? "–" : fmtDur(tot))}</p>`;
    }
    H.push(h + `</div>`);
  }
  return {
    text: T.join("\n\n" + "-".repeat(48) + "\n\n"),
    html: H.join(
      `<hr style="border:0;border-top:1px solid #999;margin:16px 0">`,
    ),
  };
};
// Monthly summary of reports (list: one person's, or the ones shown) for
// "YYYY-MM": day counts, work orders and other works with their time, time
// per line or machine, and the days up to now (YYYY-MM-DD) with no report.
const rpMonth = (S, list, ym, now) => {
  const days = list.filter((r) => String(r.date).slice(0, 7) == ym),
    n = (k) => days.filter((r) => (r.day || "") == k).length,
    by = new Map(),
    st = { wo: 0, ot: 0, woMin: 0, otMin: 0 };
  for (const r of days) {
    const { wo, ot } = rpRows(r);
    st.wo += wo.length;
    st.ot += ot.length;
    for (const x of wo) {
      const m = rowMins(x) || 0,
        k = atName(S, x.at) || "Not chosen",
        e = by.get(k) || { name: k, n: 0, min: 0 };
      e.n++;
      e.min += m;
      st.woMin += m;
      by.set(k, e);
    }
    for (const x of ot) st.otMin += rowMins(x) || 0;
  }
  const [y, m] = ym.split("-").map(Number),
    last = new Date(y, m, 0).getDate(),
    written = new Set(days.map((r) => r.date)),
    missing = [];
  for (let d = 1; d <= last; d++) {
    const ds = `${ym}-${String(d).padStart(2, "0")}`;
    if (ds > now) break;
    if (!written.has(ds)) missing.push(ds);
  }
  return {
    ...st,
    work: n(""),
    off: n("off"),
    vac: n("vac"),
    total: st.woMin + st.otMin,
    by: [...by.values()].sort(
      (a, b) => b.min - a.min || a.name.localeCompare(b.name),
    ),
    missing,
  };
};
// Days of a month as "1–9, 12, 14–15" (dates "YYYY-MM-DD", in order).
const dayRanges = (dates) => {
  const n = dates.map((d) => +String(d).slice(8, 10)),
    out = [];
  for (let i = 0; i < n.length; i++) {
    let j = i;
    while (j + 1 < n.length && n[j + 1] == n[j] + 1) j++;
    out.push(j > i ? `${n[i]}–${n[j]}` : `${n[i]}`);
    i = j;
  }
  return out.join(", ");
};
// "November 2026"
const monthName = (ym) => {
  const [y, m] = String(ym).split("-").map(Number);
  return m >= 1 && m <= 12
    ? `${"January February March April May June July August September October November December".split(" ")[m - 1]} ${y}`
    : String(ym);
};
// The monthly summary as a document to paste: { text, html }.
// who: the person's name, or "Everyone".
const rpMonthDoc = (S, st, ym, who) => {
  const meta = [
      ["Month", monthName(ym)],
      ["Name", who],
      ["Company", (S.co && S.co.name) || ""],
    ].filter(([, v]) => String(v || "").trim()),
    days = [
      ["Working days", st.work],
      ["Days off", st.off],
      ["Vacation days", st.vac],
      ...(who == "Everyone" ? [] : [["Days not written", st.missing.length]]),
    ],
    work = [
      ["Work orders completed", st.wo, fmtDur(st.woMin) || "–"],
      ["Other works", st.ot, fmtDur(st.otMin) || "–"],
    ],
    tot = fmtDur(st.total) || "–";
  const t = ["MONTHLY WORK SUMMARY", ""];
  meta.forEach(([k, v]) => t.push(`${(k + ":").padEnd(12)} ${v}`));
  t.push("", "1. DAYS");
  days.forEach(([k, v]) => t.push(`   ${(k + ":").padEnd(20)} ${v}`));
  t.push("", "2. WORK");
  work.forEach(([k, v, m]) =>
    t.push(`   ${(k + ":").padEnd(24)} ${v}  (${m})`),
  );
  t.push(`   ${"Total working time:".padEnd(24)} ${tot}`);
  t.push("", "3. TIME PER LINE OR MACHINE");
  if (!st.by.length) t.push("   None.");
  st.by.forEach((e) =>
    t.push(
      `   ${(e.name + ":").padEnd(24)} ${e.n} work order${e.n == 1 ? "" : "s"}  (${fmtDur(e.min) || "–"})`,
    ),
  );
  const cell =
      "border:1px solid #000;padding:4px 6px;text-align:left;vertical-align:top",
    tbl = (heads, rows) =>
      `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;margin:4px 0 12px;min-width:60%">` +
      `<tr>${heads.map((h) => `<th style="${cell};background:#eee">${esc(h)}</th>`).join("")}</tr>` +
      rows
        .map(
          (r) =>
            `<tr>${r.map((v) => `<td style="${cell}">${esc(v)}</td>`).join("")}</tr>`,
        )
        .join("") +
      `</table>`;
  const html =
    `<div style="font-family:Arial,sans-serif;font-size:10pt"><p style="font-size:14pt;font-weight:bold;margin:0 0 6px">Monthly Work Summary</p>` +
    `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:10pt;margin-bottom:10px">${meta
      .map(
        ([k, v]) =>
          `<tr><td style="padding:2px 12px 2px 0;font-weight:bold">${esc(k)}</td><td style="padding:2px 0">${esc(v)}</td></tr>`,
      )
      .join("")}</table>` +
    `<p style="font-weight:bold;margin:8px 0 2px">1. Days</p>` +
    tbl(["Days", "Number"], days) +
    `<p style="font-weight:bold;margin:8px 0 2px">2. Work</p>` +
    tbl(
      ["Work", "Number", "Time"],
      [...work, ["Total working time", "", tot]],
    ) +
    `<p style="font-weight:bold;margin:8px 0 2px">3. Time per line or machine</p>` +
    (st.by.length
      ? tbl(
          ["Line / machine", "Work orders", "Time"],
          st.by.map((e) => [e.name, e.n, fmtDur(e.min) || "–"]),
        )
      : `<p style="margin:0 0 12px">None.</p>`) +
    `</div>`;
  return { text: t.join("\n"), html };
};

// ---------- Access codes ----------
// SHA-256 of a text, as 64 hex characters. Plain JavaScript, so it also works
// when the app is opened as a file (where crypto.subtle may be missing).
function sha256(text) {
  const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
      0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
      0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
      0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
      0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
      0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
      0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
      0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
      0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ],
    H0 = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
      0x1f83d9ab, 0x5be0cd19,
    ],
    bytes = [...new TextEncoder().encode(text)],
    bits = bytes.length * 8;
  let H = H0;
  bytes.push(0x80);
  while (bytes.length % 64 != 56) bytes.push(0);
  for (let i = 7; i >= 0; i--)
    bytes.push(Math.floor(bits / 2 ** (i * 8)) & 255);
  const rot = (x, n) => (x >>> n) | (x << (32 - n)),
    w = new Array(64);
  for (let o = 0; o < bytes.length; o += 64) {
    for (let i = 0; i < 16; i++)
      w[i] =
        (bytes[o + i * 4] << 24) |
        (bytes[o + i * 4 + 1] << 16) |
        (bytes[o + i * 4 + 2] << 8) |
        bytes[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3),
        s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 =
          (h +
            (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) +
            ((e & f) ^ (~e & g)) +
            K[i] +
            w[i]) |
          0,
        t2 =
          ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) +
            ((a & b) ^ (a & c) ^ (b & c))) |
          0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    H = H.map((x, i) => (x + [a, b, c, d, e, f, g, h][i]) | 0);
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}

// Access codes ignore case, spaces and dashes: "ab12-cd34" = "AB12 CD34".
const normCode = (c) =>
  String(c || "")
    .toUpperCase()
    .replace(/[\s-]+/g, "");
// What is stored in js/access.js: the scrambled code, never the code itself.
const codeHash = (c) => sha256("setup-procedures-access:" + normCode(c));

// Reference printed on PDFs: the first 6 characters of the scrambled code.
// It shows which access code made a PDF without revealing the code.
const codeRef = (hash) =>
  String(hash || "")
    .slice(0, 6)
    .toUpperCase();

// Tracking dots: the reference as 28 bits = 6 hex digits (4 bits each, most
// significant first) + a check digit (sum of the digits, mod 16).
const refBits = (ref) => {
  const digits = [...String(ref).toUpperCase()].map((c) => parseInt(c, 16));
  if (digits.length != 6 || digits.some(isNaN)) return [];
  digits.push(digits.reduce((a, b) => a + b, 0) % 16);
  return digits.flatMap((v) => [8, 4, 2, 1].map((m) => (v & m ? 1 : 0)));
};
// Back from 28 bits (or a text of 0s and 1s, spaces ignored) to the
// reference; "" if the count or the check digit is wrong.
const bitsRef = (bits) => {
  const b = typeof bits == "string" ? [...bits.replace(/\s+/g, "")] : bits;
  if (b.length != 28 || b.some((x) => x != 0 && x != 1)) return "";
  const v = [];
  for (let i = 0; i < 28; i += 4)
    v.push(b.slice(i, i + 4).reduce((a, x) => a * 2 + +x, 0));
  const check = v.pop();
  if (v.reduce((a, x) => a + x, 0) % 16 != check) return "";
  return v.map((x) => x.toString(16).toUpperCase()).join("");
};

// ---------- Approvals ----------
// An approver code is turned into an Ed25519 signing key: only the matching
// public key is listed in js/approvers.js. An approval file is signed with it,
// so it cannot be made or changed without the code. Uses the built-in Web
// Crypto (browser and Node); crypto.subtle is null where it is missing.
const subtle = () =>
  (typeof globalThis != "undefined" &&
    globalThis.crypto &&
    globalThis.crypto.subtle) ||
  null;
const hexToBytes = (h) =>
  new Uint8Array((String(h).match(/../g) || []).map((x) => parseInt(x, 16)));
const bytesToHex = (b) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const b64urlToBytes = (s) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
// JSON with keys in a fixed order, so the same data always gives the same text.
const stableJson = (v) =>
  Array.isArray(v)
    ? "[" + v.map(stableJson).join(",") + "]"
    : v && typeof v == "object"
      ? "{" +
        Object.keys(v)
          .filter((k) => v[k] !== undefined)
          .sort()
          .map((k) => JSON.stringify(k) + ":" + stableJson(v[k]))
          .join(",") +
        "}"
      : JSON.stringify(v === undefined ? null : v);

// What an approval covers: everything printed in the procedure (photos as a
// hash of their bytes, from imgHash), but not "Approved by" or the approval
// itself. kind = "product" / "machine"; dept = department name.
const apContent = (p, kind, dept, imgHash) => {
  const s = (x) => String(x ?? "").trim(),
    img = (x) => (x ? imgHash(x) : ""),
    // First photo as img; further photos (if any) as more.
    pics = (o) => {
      const a = photosOf(o).map(img);
      return a.length > 1
        ? { img: a[0], more: a.slice(1) }
        : { img: a[0] || "" };
    },
    note = (o) =>
      o.warn === undefined
        ? {}
        : { warn: s(o.warn), wtype: s(o.wtype) || "warning" };
  return {
    kind,
    dept: s(dept),
    name: s(p.name),
    code: s(p.code),
    rev: s(p.rev),
    date: s(p.date),
    prod: (p.prod || []).map(img),
    pack: (p.pack || []).map(img),
    ppe: (p.ppe || []).map(s),
    ppeo: s(p.ppeo),
    tools: (p.tools || [])
      .filter((t) => s(t.n))
      // q: quantity from older versions (no longer shown); kept so earlier
      // approvals still match.
      .map((t) => ({ n: s(t.n), s: s(t.s), q: s(t.q) })),
    // Notes, table and machine settings only when there are some, so older
    // approvals still match.
    ...(s(p.note) ? { note: s(p.note) } : {}),
    ...(p.tbl && printTable(p) ? { tbl: printTable(p) } : {}),
    ...(settingsOf(p).length
      ? {
          set: settingsOf(p).map((x) => ({ n: s(x.n), v: s(x.v), u: s(x.u) })),
        }
      : {}),
    steps: (p.steps || []).map((st) => ({
      h: s(st.h),
      t: s(st.t),
      ...pics(st),
      ...note(st),
      subs: (st.subs || []).map((u) => ({
        t: s(u.t),
        ...pics(u),
        ...note(u),
      })),
    })),
    th: s(p.th),
    tm: s(p.tm),
    tech: s(p.tech),
    by: s(p.by),
  };
};
// Images in an item (data URLs), for hashing before apContent.
const apImages = (p) =>
  [
    ...(p.prod || []),
    ...(p.pack || []),
    ...(p.steps || []).flatMap((st) => [
      ...photosOf(st),
      ...(st.subs || []).flatMap(photosOf),
    ]),
  ].filter(Boolean);
// SHA-256 of an image's bytes (the part after "base64,"), as hex.
const imgDigest = async (dataUrl) => {
  const b64 = String(dataUrl).slice(String(dataUrl).indexOf(",") + 1);
  return bytesToHex(
    await subtle().digest("SHA-256", new TextEncoder().encode(b64)),
  );
};
// Fingerprint of an item's content. cache: optional Map(dataUrl -> hash).
async function apFingerprint(p, kind, dept, cache = new Map()) {
  for (const x of apImages(p))
    if (!cache.has(x)) cache.set(x, await imgDigest(x));
  return sha256(stableJson(apContent(p, kind, dept, (x) => cache.get(x))));
}

const ED_PKCS8 = "302e020100300506032b657004220420";
// Signing key and public key (hex) for an approver code.
async function apKeys(code) {
  const seed = sha256("setup-procedures-approver:" + normCode(code)),
    priv = await subtle().importKey(
      "pkcs8",
      hexToBytes(ED_PKCS8 + seed),
      { name: "Ed25519" },
      true,
      ["sign"],
    ),
    jwk = await subtle().exportKey("jwk", priv);
  return { priv, pub: bytesToHex(b64urlToBytes(jwk.x)) };
}
const apSign = async (priv, payload) =>
  bytesToHex(
    await subtle().sign(
      { name: "Ed25519" },
      priv,
      new TextEncoder().encode(stableJson(payload)),
    ),
  );
async function apVerify(pub, payload, sig) {
  try {
    const key = await subtle().importKey(
      "raw",
      hexToBytes(pub),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    return await subtle().verify(
      { name: "Ed25519" },
      key,
      hexToBytes(sig),
      new TextEncoder().encode(stableJson(payload)),
    );
  } catch (e) {
    return false;
  }
}
// Check an approval file against the approvers list ([[name, pub]]).
// -> { ok, why, name, slot, payload }
async function apCheck(file, approvers) {
  if (
    !file ||
    file.format != "setup-procedures-approval" ||
    !file.payload ||
    typeof file.pub != "string" ||
    typeof file.sig != "string"
  )
    return { ok: false, why: "This is not an approval file." };
  const a = approvers.find((x) => x[1] === file.pub);
  if (!a)
    return {
      ok: false,
      why: "This approval was signed with an approver code that is not (or no longer) on the list of approvers.",
    };
  if (!(await apVerify(file.pub, file.payload, file.sig)))
    return {
      ok: false,
      why: "This approval file has been changed since it was signed, so it cannot be trusted.",
    };
  // name: the name the approver typed when signing (signed with the decision);
  // slot: the approver code's name in the list (e.g. "Approver 1").
  const typed = String(file.payload.signer || "").trim();
  return { ok: true, name: typed || a[0], slot: a[0], payload: file.payload };
}

// ---------- Change history ----------
// What changed between two copies of a product/machine, in plain words, for
// the activity log. co = company (for department names); kind = "machine" or
// "product". The approval fields (ap, appr) are left out: approvals are
// logged on their own.
function itemDiff(a, b, co, kind) {
  const out = [],
    s = (x) => String(x ?? "").trim(),
    same = (x, y) => stableJson(x ?? null) == stableJson(y ?? null),
    field = (k, label) => {
      if (s(a[k]) != s(b[k]))
        out.push(
          s(a[k]) && s(b[k])
            ? `${label} "${s(a[k])}" → "${s(b[k])}"`
            : s(b[k])
              ? `${label} set to "${s(b[k])}"`
              : `${label} cleared`,
        );
    },
    photos = (k, label) => {
      const x = a[k] || [],
        y = b[k] || [];
      if (!same(x, y))
        out.push(
          x.length != y.length
            ? `${label} ${x.length} → ${y.length}`
            : `${label} changed`,
        );
    },
    mm = kind == "machine";
  field("name", "Name");
  field("code", mm ? "Asset ID" : "Product code");
  field("rev", "Revision");
  field("date", "Date");
  if (
    deptName(deptOf(a, co), co) != deptName(deptOf(b, co), co) &&
    (a.dept || b.dept)
  )
    out.push(
      `Department "${deptName(deptOf(a, co), co)}" → "${deptName(deptOf(b, co), co)}"`,
    );
  photos("prod", mm ? "Machine photos" : "Product photos");
  photos("pack", mm ? "Control panel photos" : "Packaging photos");
  if (!same(a.ppe || [], b.ppe || []) || s(a.ppeo) != s(b.ppeo))
    out.push("Safety signs");
  const tools = (p) =>
    (p.tools || []).filter((t) => s(t.n) || s(t.s) || s(t.q));
  if (!same(tools(a), tools(b))) out.push("Tools required");
  if (String(a.note || "") != String(b.note || "")) out.push("Notes");
  if (kind == "machine") {
    if (!same(settingsOf(a), settingsOf(b))) out.push("Machine settings");
  } else if (!same(printTable(a), printTable(b))) out.push("Table");
  const as = a.steps || [],
    bs = b.steps || [];
  if (as.length != bs.length) out.push(`Steps ${as.length} → ${bs.length}`);
  const changed = [];
  for (let i = 0; i < Math.min(as.length, bs.length); i++)
    if (!same(as[i], bs[i])) changed.push(i + 1);
  if (changed.length)
    out.push(
      `${changed.length == 1 ? "Step" : "Steps"} ${changed.join(", ")} changed`,
    );
  if (s(a.th) != s(b.th) || s(a.tm) != s(b.tm) || s(a.tech) != s(b.tech))
    out.push("Time / technicians required");
  field("by", "Prepared by");
  return out;
}

const isBlankStep = (s) =>
  !String(s.t || "").trim() &&
  !String(s.h || "").trim() &&
  !photosOf(s).length &&
  s.warn === undefined &&
  !(s.subs || []).length;
// Nothing filled in yet? (a product or machine just made with "＋ New …":
// the app removes it again when you leave it like this)
const isBlankItem = (p) =>
  !String(p.name || "").trim() &&
  !String(p.code || "").trim() &&
  !(p.prod || []).length &&
  !(p.pack || []).length &&
  !(p.ppe || []).length &&
  !String(p.ppeo || "").trim() &&
  !(p.tools || []).some(
    (t) => String(t.n || "").trim() || String(t.s || "").trim(),
  ) &&
  !String(p.note || "").trim() &&
  !(p.tbl && [p.tbl.h, ...p.tbl.c, ...p.tbl.r.flat()].some((v) => v.trim())) &&
  !(p.set || []).some(
    (x) => String(x.n || "").trim() || String(x.v || "").trim(),
  ) &&
  !String(p.th || "").trim() &&
  !String(p.tm || "").trim() &&
  !String(p.tech || "").trim() &&
  !String(p.appr || "").trim() &&
  !p.ap &&
  (p.steps || []).every(isBlankStep);
// The same for a spare part.
const isBlankPart = (x) =>
  !String(x.name || "").trim() &&
  !String(x.no || "").trim() &&
  !partLocs(x).length &&
  !String(x.note || "").trim() &&
  !(x.at || []).length &&
  !photosOf(x).length;
// Sort by name, as people read it: "Line 2" before "Line 10", case ignored.
const byName = (a, b) =>
  String(a.name || "").localeCompare(String(b.name || ""), undefined, {
    numeric: true,
    sensitivity: "base",
  });
// Put arr in the order of ids (after a drag); entries not listed stay at the end.
function reorderByIds(arr, ids) {
  const at = new Map(ids.map((id, n) => [String(id), n]));
  const pos = (x) => (at.has(String(x.id)) ? at.get(String(x.id)) : ids.length);
  const out = arr
    .map((x, n) => [x, n])
    .sort((a, b) => pos(a[0]) - pos(b[0]) || a[1] - b[1]);
  arr.splice(0, arr.length, ...out.map((x) => x[0]));
  return arr;
}
// Move the entry with this id one place (d = -1 up, 1 down). false = cannot.
function moveById(arr, id, d) {
  const i = arr.findIndex((x) => x.id == id),
    j = i + d;
  if (i < 0 || j < 0 || j >= arr.length) return false;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  return true;
}

// CHANGELOG.md → [{ v, d, items: [text] }], newest first ("## 1.2.0 · 2026-01-31"
// headings, "- " items; an item's wrapped lines are joined). Used by
// scripts/changes.js to write js/changes.js, which the app shows in Settings.
function parseChangelog(md) {
  const out = [];
  let cur = null;
  for (const line of String(md).split(/\r?\n/)) {
    const h = line.match(/^## (\d+\.\d+\.\d+) · (\d{4}-\d{2}-\d{2})/);
    if (h) out.push((cur = { v: h[1], d: h[2], items: [] }));
    else if (cur && /^- /.test(line)) cur.items.push(line.slice(2).trim());
    else if (cur && /^\s+\S/.test(line) && cur.items.length)
      cur.items[cur.items.length - 1] += " " + line.trim();
  }
  return out;
}
// Is version a newer than b? ("1.10.0" > "1.9.2")
function verNewer(a, b) {
  const x = String(a).split(".").map(Number),
    y = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++)
    if ((x[i] || 0) != (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

if (typeof module !== "undefined")
  module.exports = {
    parseChangelog,
    verNewer,
    byName,
    isBlankItem,
    parseCells,
    pasteCells,
    isBlankPart,
    moveById,
    reorderByIds,
    pdfName,
    settingsOf,
    tableOf,
    printTable,
    pdfChecks,
    nameKey,
    photosOf,
    setPhotos,
    itemDiff,
    stableJson,
    apContent,
    apImages,
    apFingerprint,
    apKeys,
    apSign,
    apVerify,
    apCheck,
    bytesToHex,
    refBits,
    bitsRef,
    codeRef,
    sha256,
    normCode,
    codeHash,
    id,
    esc,
    parseBackup,
    partUses,
    partTags,
    partUsers,
    splitParts,
    partLocs,
    useName,
    partsOfKey,
    itemKey,
    partsOut,
    partsForItems,
    partsForPacks,
    mergeParts,
    partsRows,
    rpTotal,
    fmtHM,
    reportRows,
    rpDoc,
    rpOrder,
    rpMonth,
    rpMonthDoc,
    monthName,
    dayRanges,
    rpImport,
    fmtDur,
    toMinutes,
    fmtTime,
    normCo,
    deptOf,
    deptName,
    fmtBytes,
    mapImgs,
    dateStamp,
    safeName,
    imgExt,
    planBackup,
    planItems,
    imgRefs,
    similarPath,
    fileContents,
    findExisting,
    mergeCompany,
    backupPacks,
    itemPacks,
    deptItems,
    lineItems,
    daysSince,
    agoText,
    backupDue,
    imgPaths,
    restoreImgs,
    addItem,
  };
