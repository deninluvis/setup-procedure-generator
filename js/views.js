// Screens and the HTML they are built from: company setup, home, lists,
// the product/machine page, R() (re-render), storage meter, home search
// results and photo shrinking.

// Line icons (inline SVG in the text colour). Text symbols such as ⚠ or ✎
// show as coloured emoji on some phones, so the app draws its own.
const icon = (d) =>
  `<svg class="ic" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">${d}</svg>`;
const IC = {
  x: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  pen: icon('<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.5 6.5l4 4"/>'),
  warn: icon('<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>'),
  info: icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6v.3"/>'),
  left: icon('<path d="M15 5l-7 7 7 7"/>'),
  right: icon('<path d="M9 5l7 7-7 7"/>'),
  up: icon('<path d="M5 15l7-7 7 7"/>'),
  down: icon('<path d="M5 9l7 7 7-7"/>'),
  copy: icon(
    '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  ),
  check: icon('<path d="M5 12.5l4.5 4.5L19 7"/>'),
  gear: icon(
    '<path d="M19.2 9.4 L21.9 9.7 L21.9 14.3 L19.2 14.6 L18.9 15.2 L20.6 17.4 L17.4 20.6 L15.2 18.9 L14.6 19.2 L14.3 21.9 L9.7 21.9 L9.4 19.2 L8.8 18.9 L6.6 20.6 L3.4 17.4 L5.1 15.2 L4.8 14.6 L2.1 14.3 L2.1 9.7 L4.8 9.4 L5.1 8.8 L3.4 6.6 L6.6 3.4 L8.8 5.1 L9.4 4.8 L9.7 2.1 L14.3 2.1 L14.6 4.8 L15.2 5.1 L17.4 3.4 L20.6 6.6 L18.9 8.8Z"/><circle cx="12" cy="12" r="3.2"/>',
  ),
};
// A question in an app-styled box (instead of the browser's confirm()).
// Resolves true for the main button, false for Cancel, Esc or a tap outside.
// o: { title, ok: "Delete", danger: true (red main button), cancel, html, one (OK only),
// input: { label, value, check(v) => error text or "" } }. With input it
// resolves the typed text (trimmed), or false; an error keeps the box open.
// body = more HTML below the message, read(el) = the answer to resolve, or
// null to keep the box open and show the text in need (used by pickBox).
function ask(msg, o = {}) {
  return new Promise((done) => {
    const old = $("#ask");
    if (old) old.remove();
    if ($(".kmenu")) {
      MENU = ""; // close a ⋮ menu still showing under the question
      R(true);
    }
    const prev = document.activeElement,
      el = document.createElement("div");
    el.id = "ask";
    el.setAttribute("role", "alertdialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "askt");
    el.innerHTML = `<div class="askbox">${o.title ? `<h2>${esc(o.title)}</h2>` : ""}<div id="askt">${o.html ? msg : msg ? `<p>${esc(msg)}</p>` : ""}</div>${o.body ? `${o.body}<p class="err" id="askerr" role="alert" hidden></p>` : ""}${o.input ? `<label class="f">${esc(o.input.label)}<input id="askin" value="${esc(o.input.value || "")}" autocomplete="off"></label><p class="err" id="askerr" role="alert" hidden></p>` : ""}<div class="row">${o.one ? "" : `<button class="b2" data-ask="0">${esc(o.cancel || "Cancel")}</button>`}<button class="b${o.danger ? " dng" : ""}" data-ask="1">${esc(o.ok || "OK")}</button></div></div>`;
    const end = (v) => {
      document.removeEventListener("keydown", key, true);
      el.remove();
      if (prev && prev.isConnected) prev.focus({ preventScroll: true });
      done(v);
    };
    const inp = () => el.querySelector("#askin");
    // OK with a name field: check it first; a problem keeps the box open.
    const ok = () => {
      if (o.read) {
        const v = o.read(el);
        if (v !== null) return end(v);
        el.querySelector("#askerr").textContent = o.need;
        el.querySelector("#askerr").hidden = false;
        return;
      }
      if (!o.input) return end(true);
      const v = inp().value.trim(),
        bad = o.input.check ? o.input.check(v) : v ? "" : "Enter a name.";
      if (!bad) return end(v);
      const er = el.querySelector("#askerr");
      er.textContent = bad;
      er.hidden = false;
      inp().focus();
    };
    const key = (e) => {
      if (e.key == "Escape") {
        e.preventDefault();
        e.stopPropagation();
        end(false);
      } else if (e.key == "Enter" && e.target == inp()) {
        e.preventDefault();
        e.stopPropagation();
        ok();
      } else if (e.key == "Tab") {
        // keep the focus inside the box
        const b = [...el.querySelectorAll("input, button")].filter(
            (x) => x.getClientRects().length,
          ),
          k = b.indexOf(document.activeElement);
        e.preventDefault();
        b[(k + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
      }
    };
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-ask]");
      if (b) b.dataset.ask == "1" ? ok() : end(false);
      else if (e.target == el) end(false);
    });
    document.addEventListener("keydown", key, true);
    document.body.append(el);
    (
      el.querySelector("#askin, .pkl input") ||
      el.querySelector('[data-ask="1"]')
    ).focus();
  });
}
// A question box with a list to pick from: tick boxes, or one choice (o.one).
// groups = [{ name, items: [{ v, label, sub }] }]. Resolves the picked v's
// (an array), or false. A long list gets a search box; a group of several
// gets a box that ticks all it shows.
function pickBox(title, msg, groups, o = {}) {
  const long = groups.reduce((n, g) => n + g.items.length, 0) > 8,
    type = o.one ? "radio" : "checkbox",
    row = (x) =>
      `<label class="pk"><input type="${type}" name="pk" value="${esc(x.v)}"><span>${esc(x.label)}${x.sub ? `<span class="m">${esc(x.sub)}</span>` : ""}</span></label>`,
    wait = ask(msg, {
      title,
      ok: o.ok,
      need: o.one ? "Select one." : "Select at least one.",
      read: (el) => {
        const v = [...el.querySelectorAll("[name=pk]:checked")].map(
          (x) => x.value,
        );
        return v.length ? v : null;
      },
      body:
        (long
          ? `<input type="search" class="pkq" placeholder="Search" aria-label="Search this list">`
          : "") +
        `<div class="pkl">${groups
          .map(
            (g) =>
              `<div class="pkg" role="group" aria-label="${esc(g.name)}">${!o.one && g.items.length > 1 ? `<label class="pk pkh"><input type="checkbox" data-all="1" aria-label="All of ${esc(g.name)}"><b>${esc(g.name)}</b></label>` : `<div class="pkh"><b>${esc(g.name)}</b></div>`}${g.items.map(row).join("")}</div>`,
          )
          .join("")}<p class="m" hidden>Nothing matches.</p></div>`,
    }),
    el = $("#ask");
  if (!el) return wait;
  // The rest of the app does not see typing and ticks in this box.
  const shown = (g) =>
      [...g.querySelectorAll("[name=pk]")].filter(
        (x) => !x.closest(".pk").hidden,
      ),
    sync = () =>
      el.querySelectorAll("[data-all]").forEach((a) => {
        const l = shown(a.closest(".pkg")),
          n = l.filter((x) => x.checked).length;
        a.checked = n > 0 && n == l.length;
        a.indeterminate = n > 0 && n < l.length;
      });
  el.addEventListener("change", (e) => {
    e.stopPropagation();
    if (e.target.dataset.all)
      shown(e.target.closest(".pkg")).forEach(
        (x) => (x.checked = e.target.checked),
      );
    el.querySelector("#askerr").hidden = true;
    sync();
  });
  el.addEventListener("input", (e) => {
    e.stopPropagation();
    if (!e.target.classList.contains("pkq")) return;
    const q = e.target.value.trim().toLowerCase();
    let any = false;
    groups.forEach((g, n) => {
      const box = el.querySelectorAll(".pkg")[n],
        all = g.name.toLowerCase().includes(q);
      box.querySelectorAll("[name=pk]").forEach((x, k) => {
        const i = g.items[k];
        x.closest(".pk").hidden = !(
          all || `${i.label} ${i.sub || ""}`.toLowerCase().includes(q)
        );
      });
      box.hidden = !shown(box).length;
      any = any || !box.hidden;
    });
    el.querySelector(".pkl > .m").hidden = any;
    sync();
  });
  return wait;
}
// A search box with a ✕ button that clears it (shown only when there is text).
// k = the input's data attribute (hs, xf, lf or af).
const sbox = (input, k, style = "") =>
  `<span class="sbox"${style ? ` style="${style}"` : ""}>${input}<button type="button" class="sclr" data-a="sClear" data-k="${k}" aria-label="Clear search">${IC.x}</button></span>`;
// ⋮ menus. MENU = id of the open one ("" = none): "t" page title, "s:2"
// step 3, "u:2:0" sub-step 3.1, "user" account. items() builds the options
// only while it is open, so they always match the current state.
let MENU = "";
const kebab = (id, items, label = "More actions", btn = "⋮", cls = "kb") =>
  `<div class="kebab"><button type="button" class="${cls}" data-a="menu" data-m="${id}" aria-haspopup="true" aria-expanded="${MENU == id}" aria-label="${label}">${btn}</button>${MENU == id ? `<div class="kmenu">${items()}</div>` : ""}</div>`;
// Page title with its ⋮ menu on the right (extra: buttons before the ⋮).
// PICK: the title menu shows a list of the other lines to pick from
// ("dup" = duplicate there, "merge" = merge this line into it).
let PICK = "";
const linePicker = (a, q) =>
  `<div class="kinfo"><b>${q}</b></div>` +
  S.lines
    .filter((x) => x.id != V.l)
    .map(
      (x) =>
        `<button data-a="${a}" data-l="${esc(x.id)}">${esc(x.name)}</button>`,
    )
    .join("") +
  `<hr><button data-a="pickBack">← Back</button>`;
const titleMenu = (title, items, extra = "") =>
  `<div class="hrow"><h1>${title}</h1>${extra}${kebab("t", items)}</div>`;
// Revision history section (only when there are saved revisions): each
// approved revision with its PDF and the changes to the next one.
function histHtml(p) {
  const h = p.hist || [];
  if (!h.length) return "";
  const cur = AP_NOW.get(p.id);
  return sec(
    "hist",
    "Revision history",
    count(h.length, "approved revision", "approved revisions"),
    `<p class="m">Each approved revision is kept, with its photos and signed approval.</p>` +
      h
        .map(
          (x, i) =>
            `<div class="hrev"><div><b>Rev ${esc(x.rev || "-")}</b>${cur && cur.st == "approved" && cur.fp == x.fp ? ` <span class="badge ok">In use</span>` : ""}<span class="m">Approved ${esc(fmtDay(String(x.at || "").slice(0, 10)))}${x.by ? " by " + esc(x.by) : ""}</span></div><div class="row"><button class="b2" data-a="histDiff" data-i="${i}">Changes</button><button class="b2" data-a="histPdf" data-i="${i}">PDF</button></div></div>`,
        )
        .join(""),
  );
}
// Templates: products and machines marked "Use as template" (p.tpl = true).
// "＋ New from template…" copies one (everything but name, code and approval).
const tplBadge = (p) =>
  p.tpl ? ` <span class="badge tpl">Template</span>` : "";
const tplList = (mm) =>
  mm
    ? S.machines.filter((x) => x.tpl).map((p) => ({ p, line: "" }))
    : S.lines.flatMap((l) =>
        l.products.filter((x) => x.tpl).map((p) => ({ p, line: l.name })),
      );
const tplItem = (mm) =>
  tplList(mm).length
    ? `<button data-a="pickLine" data-k="tpl">＋ New from template…</button>`
    : "";
const tplPicker = (mm) =>
  `<div class="kinfo"><b>Start from which template?</b></div>` +
  tplList(mm)
    .map(
      ({ p, line }) =>
        `<button data-a="addTpl" data-id="${esc(p.id)}">${esc(p.name || "Untitled")}${line ? ` <span class="m">· ${esc(line)}</span>` : ""}</button>`,
    )
    .join("") +
  `<hr><button data-a="pickBack">← Back</button>`;
// Order of the line, product and machine lists (k = "l", "p", "m"), set in
// the page's ⋮ menu: "Manual" shows them as arranged, "Name A–Z" only changes
// what is shown (the manual order is kept). ORDED = k while "Edit order" is
// on: cards are dragged by their ⠿ handle (or moved with the arrow buttons).
let ORDED = "";
const sortItems = (k, n) =>
  n < 2
    ? ""
    : `<div class="kinfo"><span class="m">Order</span></div>${[
        ["man", "Manual"],
        ["az", "Name A–Z"],
      ]
        .map(
          ([v, t]) =>
            `<button class="kchk" data-a="sortSet" data-k="${k}" data-v="${v}" aria-pressed="${SORT[k] == v}">${SORT[k] == v ? IC.check : ""}${t}</button>`,
        )
        .join("")}<button data-a="ordEdit" data-k="${k}">Edit order…</button>`;
const sorted = (k, arr) => (SORT[k] == "az" ? [...arr].sort(byName) : arr);
// The list's cards: open on tap, or (Edit order) a handle and move buttons.
const ordCards = (k, arr, html) =>
  ORDED == k
    ? `<div class="bkbar ordbar"><span>Drag <b>⠿</b> to change the order.</span><button class="b" data-a="ordDone">Done</button></div><div class="ordlist">${arr
        .map(
          (x, i) =>
            `<div class="card ordcard" data-oid="${x.id}"><span class="odh" data-odrag title="Drag to move" aria-hidden="true">⠿</span><b>${esc(x.name || "Untitled")}</b><span class="ord">${[
              [-1, "up", "Move up", i == 0],
              [1, "down", "Move down", i == arr.length - 1],
            ]
              .map(
                ([d, ic, t, off]) =>
                  `<button class="sm" data-a="ordMv" data-k="${k}" data-id="${x.id}" data-d="${d}" aria-label="${t}: ${esc(x.name)}" title="${t}"${off ? " disabled" : ""}>${IC[ic]}</button>`,
              )
              .join("")}</span></div>`,
        )
        .join("")}</div>`
    : sorted(k, arr).map(html).join("");
// A section of the product/machine page that can be closed (remembered).
const sec = (k, title, sum, body) =>
  `<details class="sec" data-sec="${k}"${SECS.has(k) ? "" : " open"}><summary><span class="stt">${title}</span><span class="m">${sum}</span></summary>${body}</details>`;
// What the photos of kind k belong to: step i, its sub-step j, or the open
// spare part (null for the product/machine galleries).
const photoOwner = (k, i, j) => {
  if (k == "part") return S.parts.find((x) => x.id == PID);
  const st = /^(step|sub)$/.test(k) ? P().steps[i] : null;
  return st && k == "sub" ? (st.subs || [])[j] : st;
};
// Full-screen photo of a step, sub-step or spare part: VIEW = { k, i, j, n }.
let VIEW = null;
function viewerHtml() {
  if (!VIEW) return "";
  const { k, i, j, n } = VIEW,
    o = photoOwner(k, i, j),
    src = o && photosOf(o)[n];
  if (!src) return (VIEW = null), "";
  const at = `data-k="${k}" data-i="${i}"${k == "sub" ? ` data-j="${j}"` : ""} data-n="${n}"`,
    last = photosOf(o).length - 1;
  return `<div id="pv" role="dialog" aria-modal="true" aria-label="Photo ${n + 1} of ${k == "part" ? "the spare part" : k == "step" ? `step ${i + 1}` : `sub-step ${i + 1}.${j + 1}`}" data-a="vClose"><img src="${src}" alt=""><div class="pvbar">${n > 0 ? `<button class="b2" data-a="phMv" data-d="-1" ${at}>${IC.left} Move left</button>` : ""}${n < last ? `<button class="b2" data-a="phMv" data-d="1" ${at}>Move right ${IC.right}</button>` : ""}</div><div class="pvbar"><button class="b2" data-a="mk" ${at}>${IC.pen} Mark up</button><button class="b2 d" data-a="${{ part: "rmPI", step: "rmSI", sub: "rmSubI" }[k]}" ${at}>Remove</button><button class="b" data-a="vClose">Close</button></div></div>`;
}
const gal = (arr, k) =>
  `<div class="g">${arr.map((s, i) => `<div class="th"><img src="${s}" alt=""><button data-a="rmPh" data-k="${k}" data-i="${i}" aria-label="Remove photo">${IC.x}</button><button class="mk" data-a="mk" data-k="${k}" data-i="${i}" aria-label="Mark up photo" title="Mark up">${IC.pen}</button></div>`).join("")}</div><label class="b2">＋ Add photo<input type="file" accept="image/*" multiple hidden data-up="${k}"></label>`;

// Company details (logo, name, department): set once, printed on every PDF.
const logoField = () =>
  S.logo
    ? `<img class="logo" src="${S.logo}" alt="Company logo"><div class="row" style="flex-wrap:wrap"><label class="b2">Change logo<input type="file" accept="image/*" hidden data-logo="1"></label><button class="b d" data-a="rmLogo">Remove logo</button></div>`
    : `<label class="b2">＋ Add logo<input type="file" accept="image/*" hidden data-logo="1"></label>`;
// Company setup screen. First visit: "Welcome" + Continue. Later: edit details.
const CoV = () => {
  const first = !S.co.done;
  return (
    (first ? "" : `<button class="lk" data-a="goSet">← Settings</button>`) +
    `<h1>${first ? "Welcome" : "Company details"}</h1><p class="m">${first ? "Set up your company first. These details appear on every PDF." : "These details appear on every PDF."}</p>
<h2>Company logo</h2>${logoField()}
<label class="f">Company name<input data-co="name" value="${esc(S.co.name)}" placeholder="e.g. ACME Manufacturing"></label>
<span class="f">Departments</span><p class="m">Add each department. You pick one for every product and machine.</p>
${S.co.depts.map((d, i) => `<div class="drow"><input data-dept="${i}" value="${esc(d.name)}" placeholder="e.g. Assembly" aria-label="Department name"><button class="sm" data-a="rmDept" data-i="${i}" aria-label="Remove department">${IC.x}</button></div>`).join("")}
<button class="b2" data-a="addDept">＋ Add department</button>
<p class="err" id="coErr" hidden>Enter the company name to continue.</p>
<div class="row"><button class="b" data-a="coDone">${first ? "Continue" : "Save"}</button></div>
${first ? `<p class="m">Moving from another computer? <label class="lk">Import backup<input type="file" accept=".zip,.json,application/zip,application/json" hidden data-imp="1"></label></p>` : ""}`
  );
};
// Home page: company header, then pick Products or Machines.
const nProducts = () => S.lines.reduce((a, l) => a + l.products.length, 0);
const waiting = () =>
  allItems().filter((x) => x.p.ap && x.p.ap.st == "pending").length;
// "2 waiting · 1 rejected", empty when nothing needs action.
const apNeeds = () => {
  const r = allItems().filter((x) => x.p.ap && x.p.ap.st == "rejected").length;
  return [waiting() && `${waiting()} waiting`, r && `${r} rejected`]
    .filter(Boolean)
    .join(" · ");
};
const HomeV = () =>
  `<h1>${S.logo ? esc(S.co.name) : "Setup procedures"}</h1>
${rpMissing()}${apNeeds() ? `<div class="bkbar" role="status"><span>${apNeeds()}</span><button class="lk" data-a="goAp">Open approvals</button></div>` : ""}
${backupDue(S) ? `<div class="bkbar" role="status"><span>${S.lastBackup ? `Last backup: ${agoText(S.lastBackup)}` : "No backup yet"}</span><button class="lk" data-a="bk">Back up now</button></div>` : ""}
${sbox(`<input type="search" data-hs="1" value="${esc(HS)}" placeholder="Search products, machines, parts" aria-label="Find a product, machine or spare part" aria-controls="hres">`, "hs")}<div id="hres" aria-live="polite">${homeResults()}</div>
<div class="opts"><button class="opt" data-a="tab" data-t="p"><b>Products</b><span class="m">${S.lines.length} line${S.lines.length == 1 ? "" : "s"} · ${nProducts()} product${nProducts() == 1 ? "" : "s"}</span></button><button class="opt" data-a="tab" data-t="m"><b>Machines</b><span class="m">${S.machines.length} machine${S.machines.length == 1 ? "" : "s"}</span></button><button class="opt" data-a="tab" data-t="dr"><b>Daily reports</b><span class="m">${esc(rpHome())}</span></button><button class="opt" data-a="tab" data-t="pt"><b>Spare parts</b><span class="m">${count(S.parts.length, "part", "parts")} · where they are kept</span></button></div>${HS.trim() ? "" : recentHtml()}`;
// "2026-11-27" -> "27 Nov 2026".
const fmtDay = (d) => {
  const [y, m, dd] = String(d).split("-").map(Number);
  return `${dd} ${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[m - 1] || ""} ${y}`;
};
// Settings → Install as an app: what to do on this device.
const installHtml = () =>
  `<h2>Install as an app</h2>${
    isInstalled()
      ? `<p class="m">Installed. The app opens from its own icon and works offline.</p>`
      : !/^https?:$/.test(location.protocol)
        ? `<p class="m">To install, open the app from its web address, not from a file on this computer.</p>`
        : INSTALL_EV
          ? `<p class="m">Open the app from its own icon, without the browser bars. It works offline.</p><button class="b" data-a="install">Install app</button><p class="m">The app uses the same data as this browser.</p>`
          : /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
              (/Macintosh/.test(navigator.userAgent) &&
                navigator.maxTouchPoints > 1)
            ? `<p class="m">In Safari, select <b>Share</b>, then <b>Add to Home Screen</b>.</p><p class="m">NOTE: The Home Screen app keeps its own data. To move your data, export a full backup here and import it in the app.</p>`
            : `<p class="m">Open the browser menu and select <b>Install app</b> or <b>Add to Home screen</b>. In Chrome or Edge on a computer, you can also select the install icon in the address bar.</p>`
  }`;
// Settings (⚙ in the top bar): company, backup, approvals, storage, logs, clear data.
const SetV = () =>
  `<button class="lk" data-a="goHome">← Home</button><h1>Settings</h1>
<h2>Company</h2><div class="cohead">${S.logo ? `<img class="logo" src="${S.logo}" alt="Company logo">` : ""}<div><b>${esc(S.co.name)}</b>${S.co.depts.length ? `<p class="m">${S.co.depts.map((d) => esc(d.name)).join(" · ")}</p>` : ""}</div></div><button class="b2" data-a="editCo">Edit company details</button>
<h2>Backup and sharing</h2><p class="m">Last backup: <b>${agoText(S.lastBackup)}</b>. Choose exactly what to export or import, including single products, lines, machines or a full backup.</p><div class="row" style="flex-wrap:wrap"><button class="b" data-a="goX">Export &amp; import</button><button class="b2" data-a="bk">Quick full backup</button></div>
${dashHtml()}
<h2>Approvals</h2><p class="m">${waiting() ? `${count(waiting(), "procedure", "procedures")} waiting for approval. ` : ""}Import the approval files (.json) that approvers send you.</p><button class="b2" data-a="goAp">Open approvals</button>
<h2>Appearance</h2><div class="radios seg" role="radiogroup" aria-label="Appearance">${[
    ["auto", "Same as the device"],
    ["light", "Light"],
    ["dark", "Dark"],
  ]
    .map(
      ([k, n]) =>
        `<label><input type="radio" name="theme" value="${k}"${THEME == k ? " checked" : ""}> ${n}</label>`,
    )
    .join("")}</div>
${installHtml()}
<h2 class="kbd-only">Keyboard shortcuts</h2><table class="log kbd-only"><tbody><tr><td><kbd>Ctrl</kbd> + <kbd>P</kbd></td><td>Make the PDF of the open product or machine.</td></tr><tr><td><kbd>Ctrl</kbd> + <kbd>Enter</kbd></td><td>Add a step after the step you are in (or at the end).</td></tr><tr><td><kbd>Ctrl</kbd> + <kbd>Z</kbd></td><td>Undo the last removal (when you do not type in a box).</td></tr><tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Shows that your work is saved. The app saves automatically.</td></tr><tr><td><kbd>Esc</kbd></td><td>Close a menu, a photo or a question.</td></tr></tbody></table><p class="m kbd-only">On a Mac, use <kbd>⌘</kbd> instead of <kbd>Ctrl</kbd>.</p>
<h2>About</h2><p>Setup Procedures · Version <b>${esc(APP_VERSION)}</b> · ${esc(fmtDay(APP_DATE))}</p><p class="m">Works offline. Your data stays in this browser.</p><div class="chlog"><h3 class="chv">What's new in this version</h3><ul>${(CHANGES[0] || { items: [] }).items.map((t) => `<li>${mdInline(t)}</li>`).join("")}</ul>${CHLOG_LINK}</div>
<h2>Help</h2><p class="m">Step-by-step instructions for authors, approvers and admins.</p><a class="b2" href="docs/user-guide.pdf" target="_blank" rel="noopener">Open the user guide (PDF)</a>
<h2>Storage</h2><div id="stor"><p class="m">Checking storage…</p></div>
${isAdmin() ? `<h2>Logs</h2><p class="m">For admins: activity (logins, changes, approvals, deletions, exports and imports), the print log (${count((S.log || []).length, "PDF", "PDFs")}) and code usage on this computer.</p><button class="b2" data-a="goLog">Open logs</button>` : ""}
${isAdmin() ? `<h2>Danger zone</h2><button class="b d" data-a="clearAll">Clear all saved data</button>` : ""}`;
// Overview in Settings: procedures by approval state, per line (and machines)
// and per department. Uses the quick list state, like the list badges.
const DASH_COLS = [
  ["approved", "Approved"],
  ["pending", "Waiting"],
  ["rejected", "Rejected"],
  ["draft", "Draft"],
];
function dashHtml() {
  const all = allItems();
  if (!all.length) return "";
  const row = (name, list) => {
    const n = Object.fromEntries(DASH_COLS.map(([k]) => [k, 0]));
    list.forEach((x) => n[apListSt(x.p)]++);
    return `<tr><td>${name}</td>${DASH_COLS.map(([k, t]) => `<td data-l="${t}" class="${n[k] ? "" : "m"}">${n[k]}</td>`).join("")}<td data-l="Total"><b>${list.length}</b></td></tr>`;
  };
  const head = (first) =>
    `<thead><tr><th>${first}</th>${DASH_COLS.map(([, t]) => `<th>${t}</th>`).join("")}<th>Total</th></tr></thead>`;
  const byLine = [
    ...sorted("l", S.lines)
      .filter((l) => l.products.length)
      .map((l) =>
        row(
          esc(l.name || "Untitled"),
          all.filter((x) => x.l == l),
        ),
      ),
    S.machines.length
      ? row(
          "Machines",
          all.filter((x) => x.kind == "machine"),
        )
      : "",
    row("<b>All</b>", all),
  ].join("");
  const depts = S.co.depts.length > 1 ? S.co.depts : [];
  const byDept = depts
    .map((d) =>
      row(
        esc(d.name),
        all.filter((x) => deptOf(x.p, S.co) == d.id),
      ),
    )
    .join("");
  return (
    `<h2>Overview</h2><p class="m">Procedures by approval status. "Draft" includes approved ones changed since.</p>` +
    `<div class="logw"><table class="log dash">${head("Line")}<tbody>${byLine}</tbody></table></div>` +
    (byDept
      ? `<div class="logw"><table class="log dash">${head("Department")}<tbody>${byDept}</tbody></table></div>`
      : "")
  );
}

// The full changelog on GitHub (needs internet; the app itself shows only the newest version).
const CHLOG_LINK = `<p class="m"><a href="https://github.com/deninluvis/setup-procedure-generator/blob/main/CHANGELOG.md" target="_blank" rel="noopener">Earlier versions</a> (opens online)</p>`;

// Changelog entries as HTML (**bold** and `code` from CHANGELOG.md kept).
const mdInline = (t) =>
  esc(t)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/`(.+?)`/g, "<code>$1</code>");
const changesHtml = (list) =>
  list
    .map(
      (c) =>
        `<h3 class="chv">${esc(c.v)} <span class="m">· ${esc(fmtDay(c.d))}</span></h3><ul>${c.items.map((t) => `<li>${mdInline(t)}</li>`).join("")}</ul>`,
    )
    .join("");

// After an update: once per browser, show the changes of the newest version
// (when it is newer than localStorage sp-seen). Nothing on the first visit.
function whatsNew() {
  let seen = null;
  try {
    seen = localStorage.getItem("sp-seen");
    localStorage.setItem("sp-seen", APP_VERSION);
  } catch (e) {
    return;
  }
  if (!seen || !verNewer(APP_VERSION, seen)) return;
  const list = CHANGES.slice(0, 1);
  if (list.length)
    ask(`<div class="chlog">${changesHtml(list)}${CHLOG_LINK}</div>`, {
      title: `What's new in version ${APP_VERSION}`,
      html: true,
      one: true,
    });
}

// "CODE · Department · " prefix for list cards (empty parts skipped).
const cardMeta = (p) =>
  [p.code, deptName(deptOf(p, S.co), S.co)]
    .filter((x) => String(x || "").trim())
    .map((x) => esc(x) + " · ")
    .join("");
// Department picker on the product/machine page.
const deptSel = (p) => {
  const cur = deptOf(p, S.co);
  return `<label class="f">Department<select data-f="dept"><option value="">— No department —</option>${S.co.depts
    .filter((d) => d.name.trim())
    .map(
      (d) =>
        `<option value="${esc(d.id)}"${d.id == cur ? " selected" : ""}>${esc(d.name)}</option>`,
    )
    .join("")}</select></label>`;
};
// One step on the product/machine page, with its sub-steps (3.1, 3.2, …).
// Most photos on one step or sub-step.
const MAX_STEP_PHOTOS = 3;
const maxPhotos = (k) => (k == "part" ? MAX_PART_PHOTOS : MAX_STEP_PHOTOS);
// Photos of a step, sub-step or spare part (o.img, then o.more): each with Mark up and
// Remove; "Add photo" takes one or several at once. at = data-i (and data-j).
// Tap a photo to open it (Mark up, Remove).
const photoBtn = (o, rm, k, at) => {
  const list = photosOf(o),
    many = list.length > 1;
  return (
    (list.length
      ? `<div class="sph${many ? " many" : ""}">${list
          .map(
            (img, n) =>
              `<button class="simgb" data-a="view" data-k="${k}" ${at} data-n="${n}" aria-label="Open photo ${n + 1}"><img class="simg" src="${img}" alt=""></button>`,
          )
          .join("")}</div>`
      : "") +
    `<div class="row acts">${
      list.length >= maxPhotos(k)
        ? `<p class="m">${maxPhotos(k)} photos is the most for one ${k == "part" ? "part" : "step"}. Remove one to add another.</p>`
        : `<label class="b2">＋ ${list.length ? "Add another photo" : "Add photo"}<input type="file" accept="image/*" multiple hidden data-up="${k}" ${at}></label>`
    }</div>`
  );
};
// Warning, Caution or Note on a step or sub-step (o.warn = text, o.wtype = type).
// Same colours on the page and in the PDF.
const NOTE_TYPES = {
  warning: {
    label: "Warning",
    icon: IC.warn,
    tip: "Describe the hazard and what to do, for example: Hot surface. Wear heat-resistant gloves.",
  },
  caution: {
    label: "Caution",
    icon: IC.warn,
    tip: "Describe the risk of damage, for example: Do not overtighten. Maximum 25 Nm.",
  },
  note: {
    label: "Note",
    icon: IC.info,
    tip: "Add a useful tip, for example: The fixture is kept in cabinet B.",
  },
};
const noteType = (o) => (NOTE_TYPES[o.wtype] ? o.wtype : "warning");
// The note box on the page. j is NaN for a step, the sub-step index otherwise.
function noteHtml(o, i, j, where) {
  if (o.warn === undefined) return "";
  const ty = noteType(o),
    nt = NOTE_TYPES[ty],
    jj = isNaN(j) ? "" : ` data-wj="${j}"`,
    jb = isNaN(j) ? "" : ` data-j="${j}"`;
  return `<div class="wbox t-${ty}"><div class="sh"><span class="wi" aria-hidden="true">${nt.icon}</span><select data-wt="${i}"${jj} aria-label="Type of note on ${where}">${Object.entries(
    NOTE_TYPES,
  )
    .map(
      ([k, v]) =>
        `<option value="${k}"${k == ty ? " selected" : ""}>${v.label}</option>`,
    )
    .join(
      "",
    )}</select><span class="sp"></span><button class="sm" data-a="rmW" data-i="${i}"${jb} aria-label="Remove the ${nt.label.toLowerCase()} from ${where}">${IC.x}</button></div><textarea data-w="${i}"${jj} rows="2" placeholder="${esc(nt.tip)}" aria-label="${nt.label} on ${where}">${esc(o.warn)}</textarea></div>`;
}
// A step (j is NaN) or one of its sub-steps.
const stepOrSub = (i, j) => (isNaN(j) ? P().steps[i] : P().steps[i].subs[j]);

const stepHtml = (s, i) => {
  const subs = s.subs || [],
    n = P().steps.length;
  return `<div class="box" data-box="${i}"><div class="sh"><span class="dh" draggable="true" data-drag="${i}" title="Drag to move this step" aria-hidden="true">⠿</span><span class="n">${i + 1}</span><span class="sp"></span>${kebab(
    `s:${i}`,
    () =>
      (i > 0 ? `<button data-a="up" data-i="${i}">Move up</button>` : "") +
      (i < n - 1
        ? `<button data-a="dn" data-i="${i}">Move down</button>`
        : "") +
      `<button data-a="insS" data-i="${i}">Insert step below</button><button data-a="addSub" data-i="${i}">Add sub-step</button>` +
      (s.warn === undefined
        ? `<button data-a="addW" data-i="${i}">Add warning or note</button>`
        : "") +
      `<button class="d" data-a="rmS" data-i="${i}">Delete step</button>`,
    `Step ${i + 1} actions`,
  )}</div>
<input data-h="${i}" placeholder="Step headline (optional)" value="${esc(s.h)}" style="font-weight:600" aria-label="Step ${i + 1} headline">${noteHtml(
    s,
    i,
    NaN,
    `step ${i + 1}`,
  )}<textarea data-s="${i}"  }<textarea data-s="${i}" placeholder="Describe this step" aria-label="Step ${i + 1} description">${esc(s.t)}</textarea>
${photoBtn(s, "rmSI", "step", `data-i="${i}"`)}
${subs
  .map(
    (
      u,
      j,
    ) => `<div class="sub"><div class="sh"><span class="n2">${i + 1}.${j + 1}</span><span class="sp"></span>${kebab(
      `u:${i}:${j}`,
      () =>
        (j > 0
          ? `<button data-a="subUp" data-i="${i}" data-j="${j}">Move up</button>`
          : "") +
        (j < subs.length - 1
          ? `<button data-a="subDn" data-i="${i}" data-j="${j}">Move down</button>`
          : "") +
        (u.warn === undefined
          ? `<button data-a="addW" data-i="${i}" data-j="${j}">Add warning or note</button>`
          : "") +
        `<button class="d" data-a="rmSub" data-i="${i}" data-j="${j}">Delete sub-step</button>`,
      `Sub-step ${i + 1}.${j + 1} actions`,
    )}</div>
${noteHtml(u, i, j, `sub-step ${i + 1}.${j + 1}`)}<textarea data-ss="${i}" data-sj="${j}" rows="2" placeholder="Describe sub-step ${i + 1}.${j + 1}" aria-label="Sub-step ${i + 1}.${j + 1}">${esc(u.t)}</textarea>
${photoBtn(u, "rmSubI", "sub", `data-i="${i}" data-j="${j}"`)}</div>`,
  )
  .join("")}
</div>`;
};

// The other products and machines that have steps to copy, by line.
const stepSources = (p) => {
  const by = new Map();
  for (const it of exItems()) {
    const n = it.p.steps.filter((s) => !isBlankStep(s)).length;
    if (it.p === p || !n) continue;
    const g = it.lk || "m";
    if (!by.has(g)) by.set(g, { name: it.line || "Machines", items: [] });
    by.get(g).items.push({
      v: it.key,
      label: it.p.name || "Untitled",
      sub: [it.p.code, count(n, "step", "steps")].filter(Boolean).join(" · "),
    });
  }
  return [...by.values()];
};
// "Tools required" list on the product/machine page. p.tools = [{ n, s, q }]
// (name, size / specification; q = quantity from older versions, no longer
// shown or printed but kept so earlier approvals still match).
function toolsHtml(p) {
  const tools = p.tools || [],
    names = [
      ...new Set(
        [...S.lines.flatMap((l) => l.products), ...S.machines]
          .flatMap((x) => (x.tools || []).map((t) => t.n.trim()))
          .filter(Boolean),
      ),
    ].sort();
  return (
    `<p class="m">List the tools needed for this setup. They print as a table before the procedure.</p>` +
    (tools.length
      ? `<div class="tl tlh" aria-hidden="true"><span>Tool</span><span>Size / specification</span><span></span></div>`
      : "") +
    tools
      .map(
        (t, i) =>
          `<div class="tl"><input class="tn" data-tool="${i}" data-tk="n" list="toolNames" value="${esc(t.n)}" placeholder="e.g. Torque wrench" aria-label="Tool ${i + 1}"><input class="ts" data-tool="${i}" data-tk="s" value="${esc(t.s)}" placeholder="e.g. 10–60 Nm" aria-label="Tool ${i + 1} size or specification"><button class="sm tr2" data-a="rmTool" data-i="${i}" aria-label="Remove tool ${i + 1}">${IC.x}</button></div>`,
      )
      .join("") +
    `<button class="b2" data-a="addTool">＋ Add tool</button><datalist id="toolNames">${names.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>`
  );
}

// "Table" on the product page: a heading, column headings and rows (p.tbl).
function tableHtml(p) {
  const t = tableOf(p),
    x = (a, at, label) =>
      `<button class="sm" data-a="${a}" ${at} aria-label="${label}">${IC.x}</button>`;
  if (!t)
    return `<p class="m">A table with your own heading, columns and rows, for example machine settings. It prints before the procedure. You can also paste cells from Excel into it.</p><button class="b2" data-a="addTbl">＋ Add table</button>`;
  return (
    `<label class="f">Table heading<input data-tb="h" value="${esc(t.h)}" placeholder="e.g. Machine settings"></label>
<div class="tbw"><table class="tb"><thead><tr>${t.c.map((v, j) => `<th><div><input data-tb="c" data-j="${j}" value="${esc(v)}" placeholder="Column ${j + 1}" aria-label="Heading of column ${j + 1}">${t.c.length > 1 ? x("rmCol", `data-j="${j}"`, `Remove column ${j + 1}`) : ""}</div></th>`).join("")}<td></td></tr></thead><tbody>${t.r.map((row, i) => `<tr>${row.map((v, j) => `<td><input data-tb="r" data-i="${i}" data-j="${j}" value="${esc(v)}" aria-label="Row ${i + 1}, column ${j + 1}"></td>`).join("")}<td>${x("rmRow", `data-i="${i}"`, `Remove row ${i + 1}`)}</td></tr>`).join("")}</tbody></table></div>` +
    `<p class="m">To paste from Excel: copy the cells there, select the first box here, then paste. Rows and columns are added.</p>` +
    `<div class="row acts"><button class="b2" data-a="addRow">＋ Add row</button>${t.c.length < MAX_COLS ? `<button class="b2" data-a="addCol">＋ Add column</button>` : ""}<button class="b2 d" data-a="rmTbl">Remove table</button></div>` +
    (t.c.length < MAX_COLS
      ? ""
      : `<p class="m">${MAX_COLS} columns is the most that fits on the PDF.</p>`)
  );
}
const tableSum = (p) =>
  count((printTable(p) || { r: [] }).r.length, "row", "rows");
// "Machine settings" on the machine page: p.set = [{ n, v, u }].
function settingsHtml(p) {
  const rows = p.set || [];
  return (
    `<p class="m">Settings to enter on the machine, such as temperatures, speeds, pressures or the program number. They print as a table before the procedure.</p>` +
    (rows.length
      ? `<div class="tl stl tlh" aria-hidden="true"><span>Parameter</span><span>Value</span><span>Unit</span><span></span></div>`
      : "") +
    rows
      .map(
        (x, i) =>
          `<div class="tl stl"><input class="tn" data-set="${i}" data-sk="n" value="${esc(x.n)}" placeholder="e.g. Mould temperature" aria-label="Setting ${i + 1}"><input class="ts" data-set="${i}" data-sk="v" value="${esc(x.v)}" placeholder="e.g. 220" aria-label="Setting ${i + 1} value"><input class="tq" data-set="${i}" data-sk="u" value="${esc(x.u)}" placeholder="Unit" aria-label="Setting ${i + 1} unit"><button class="sm tr2" data-a="rmSet" data-i="${i}" aria-label="Remove setting ${i + 1}">${IC.x}</button></div>`,
      )
      .join("") +
    `<button class="b2" data-a="addSet">＋ Add setting</button>`
  );
}

const MV = () =>
  `<button class="lk" data-a="goHome">← Home</button>${titleMenu("Machines", () => (PICK == "tpl" ? tplPicker(true) : `<button data-a="addM">＋ New machine</button>${tplItem(true)}<button data-a="pdfMach">Download all PDFs (ZIP)</button>${S.machines.length > 1 ? "<hr>" + sortItems("m", S.machines.length) : ""}`))}<p class="m">Pick a machine, or add one (⋮ → New machine).</p>` +
  (S.machines.length
    ? ""
    : `<p class="empty">No machines yet. Press <b>＋ New machine</b> (also in ⋮) to add one.</p>`) +
  ordCards(
    "m",
    S.machines,
    (m) =>
      `<div class="card" data-a="openM" data-id="${m.id}"><b>${esc(m.name || "Untitled")} ${apBadge(m)}${tplBadge(m)}</b><span class="m">${cardMeta(m)}${m.steps.length} step${m.steps.length == 1 ? "" : "s"}</span></div>`,
  ) +
  // With no machines yet, the button also shows here.
  (S.machines.length
    ? ""
    : `<button class="b2" data-a="addM">＋ New machine</button>`);
// ---------- Spare parts ----------
const partHit = (x, q) =>
  [
    x.name,
    x.no,
    ...partLocs(x),
    x.note,
    ...partUses(S, x).map((u) => u.name),
  ].some((v) =>
    String(v || "")
      .toLowerCase()
      .includes(q),
  );
const partLine = (x) =>
  [
    x.no,
    partLocs(x).length &&
      (partLocs(x).length > 1 ? "Locations: " : "Location: ") +
        partLocs(x).join("; "),
  ]
    .filter((v) => String(v || "").trim())
    .map(esc)
    .join(" · ");
// A small photo of a part for the lists. The small copies are made once
// (fillThumbs, after drawing) and kept in memory, so long lists stay fast.
// box = keep the space when the part has no photo, so the names line up.
const THUMBS = new Map(); // full photo → small copy ("" = unreadable)
const partPic = (x, box) => {
  const f = photosOf(x)[0],
    t = f && THUMBS.get(f);
  return f && t !== ""
    ? `<img class="pth" alt="" ${t ? `src="${t}"` : `data-th="${esc(x.id)}"`}>`
    : box
      ? `<span class="pth"></span>`
      : "";
};
const smallPic = (src) =>
  new Promise((done) => {
    const i = new Image(),
      n = 112; // shown at 48 px, sharp on phones
    i.onerror = () => done("");
    i.onload = () => {
      if (!i.width || !i.height) return done("");
      const c = document.createElement("canvas"),
        g = c.getContext("2d"),
        k = Math.max(n / i.width, n / i.height);
      c.width = c.height = n;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, n, n);
      g.drawImage(
        i,
        (n - i.width * k) / 2,
        (n - i.height * k) / 2,
        i.width * k,
        i.height * k,
      );
      done(c.toDataURL("image/jpeg", 0.8));
    };
    i.src = src;
  });
let thumbing = false;
async function fillThumbs() {
  if (thumbing) return; // the running loop also finds new ones
  thumbing = true;
  for (let el; (el = $("img[data-th]")); ) {
    const f = photosOf(S.parts.find((x) => x.id == el.dataset.th))[0];
    if (f && !THUMBS.has(f)) THUMBS.set(f, await smallPic(f));
    el.removeAttribute("data-th");
    if (f && THUMBS.get(f)) el.src = THUMBS.get(f);
  }
  thumbing = false;
}
// Parts list: search, one card per part, "＋ New part".
function PartsV() {
  const q = PQ.trim().toLowerCase(),
    list = S.parts.filter((x) => !q || partHit(x, q)),
    pics = S.parts.some((x) => photosOf(x).length);
  return (
    `<button class="lk" data-a="goHome">← Home</button>${titleMenu("Spare parts", () => `<button data-a="partsCsv">Download the list (CSV for Excel)</button>`)}<p class="m">Where each spare part is kept, and the products and machines that use it.</p>` +
    (S.parts.length
      ? sbox(
          `<input type="search" data-pq="1" value="${esc(PQ)}" placeholder="Search parts, numbers, locations" aria-label="Search spare parts">`,
          "pq",
        )
      : "") +
    (!S.parts.length
      ? `<p class="empty">No spare parts yet. Press <b>＋ New part</b> to add one.</p>`
      : !list.length
        ? `<p class="empty">No part matches "${esc(PQ.trim())}". <button class="lk" data-a="sClear" data-k="pq">Clear search</button></p>`
        : "") +
    list
      .map((x) => {
        const tags = partTags(S, x),
          uses = partUsers(S, x),
          np = uses.filter((u) => u.kind == "product").length,
          sub = [
            tags.length && "Line tags: " + tags.map(useName).join(", "),
            np && "Used in " + count(np, "product", "products"),
            uses.length - np &&
              "Used in " + count(uses.length - np, "machine", "machines"),
          ].filter(Boolean);
        return `<div class="card${pics ? " pc" : ""}" data-a="openPart" data-id="${esc(x.id)}">${partPic(x, pics)}<b>${esc(x.name || "Untitled part")}</b><span class="m">${partLine(x) || "No location yet"}${sub.length ? `<br>${esc(sub.join(" · "))}` : ""}</span></div>`;
      })
      .join("") +
    `<button class="b2" data-a="addPart">＋ New part</button>`
  );
}
// The products that can get part x: on a tagged line and without the part yet.
const partFree = (x) => {
  const have = new Set(x.at || []);
  return sorted("l", S.lines)
    .filter((l) => have.has("l:" + l.id))
    .map((l) => ({
      name: l.name,
      items: sorted("p", l.products)
        .filter((p) => !have.has("p:" + p.id))
        .map((p) => ({
          v: "p:" + p.id,
          label: p.name || "Untitled",
          sub: p.code,
        })),
    }))
    .filter((g) => g.items.length);
};
// One part: name, number, photos, locations, note, line tags, and the
// products and machines that use it.
function PartV(x) {
  const tags = partTags(S, x),
    uses = partUsers(S, x),
    have = new Set(x.at || []),
    locs = [...new Set(S.parts.flatMap(partLocs))].sort(),
    chips = (list) =>
      `<div class="uses">${list.map((u) => `<span class="use"><button class="lk" data-a="openUse" data-k="${esc(u.key)}">${esc(useName(u))}</button><button class="sm" data-a="rmUse" data-k="${esc(u.key)}" aria-label="Remove ${esc(useName(u))}">${IC.x}</button></span>`).join("")}</div>`,
    // Lines or machines not linked yet.
    add = (label, pre, kind, all) => {
      const free = all.filter((o) => !have.has(pre + o.id));
      return free.length
        ? `<label class="f">${label}<select data-use="${kind}"><option value="">Choose…</option>${free.map((o) => `<option value="${esc(pre + o.id)}">${esc(useName({ kind, name: o.name }))}</option>`).join("")}</select></label>`
        : "";
    };
  return (
    `<button class="lk" data-a="partsHome">← All parts</button>${titleMenu("Spare part", () => `${pinBtn()}<button class="d" data-a="delPart">Delete part</button>`)}
<label class="f">Part name<input data-pf="name" value="${esc(x.name)}"></label>
<label class="f">Part number<input data-pf="no" value="${esc(x.no)}" placeholder="e.g. SKF 6204-2RS"></label>
<span class="f">Photos</span><p class="m">Up to ${MAX_PART_PHOTOS} photos. They do not print on PDFs.</p>${photoBtn(x, "rmPI", "part", "")}
<span class="f">Locations</span><p class="m">Add each place where this part is kept.</p>${(x.locs && x.locs.length ? x.locs : [""]).map((v, i) => `<div class="drow"><input data-ploc="${i}" list="partLocs" value="${esc(v)}" placeholder="${i ? "e.g. Line 1 cabinet, drawer 2" : "e.g. Store 2, rack B, shelf 3"}" aria-label="Location ${i + 1}"><button class="sm" data-a="rmLoc" data-i="${i}" aria-label="Remove location ${i + 1}">${IC.x}</button></div>`).join("")}<button class="b2" data-a="addLoc">＋ Add location</button><datalist id="partLocs">${locs.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
<label class="f">Note<textarea data-pf="note" rows="2" placeholder="e.g. Order from the supplier when 2 are left">${esc(x.note)}</textarea></label>
<h2>Line tags</h2><p class="m">Products on these lines can add this part to their list. Machines do not need a tag.</p>` +
    (tags.length ? chips(tags) : `<p class="empty">No line tags yet.</p>`) +
    (S.lines.length
      ? add("Add a line tag", "l:", "line", S.lines)
      : `<p class="m">Add product lines first.</p>`) +
    `<h2>Used in</h2><p class="m">The products and machines that have this part in their list.</p>` +
    (uses.length ? chips(uses) : `<p class="empty">Not used yet.</p>`) +
    (partFree(x).length
      ? `<button class="b2" data-a="useMany">＋ Add to products…</button>`
      : `<p class="m">${!tags.length ? "To add this part to products, first add a line tag." : "All products of the tagged lines have this part."}</p>`) +
    add("Add a machine", "m:", "machine", S.machines)
  );
}
// "Spare parts" section on a product or machine page: its own list. A product
// can add parts with its line's tag; a machine can add any part.
function itemPartsHtml(p, mm) {
  const key = itemKey(p, mm),
    list = partsOfKey(S, key),
    pics = list.some((x) => photosOf(x).length),
    can = mm ? S.parts : partsOfKey(S, "l:" + L().id),
    free = can.filter((x) => !list.includes(x)),
    page = `<button class="lk" data-a="tab" data-t="pt">Spare parts</button> page`,
    where = mm ? "this machine" : "this product";
  return (
    `<p class="m">Spare parts for ${where}, and where they are kept. ${mm ? "You can add any spare part." : `You can add the parts tagged with the line "${esc(L().name)}".`}</p>` +
    list
      .map(
        (x) =>
          `<div class="prow${pics ? " pc" : ""}">${partPic(x, pics)}<button class="lk" data-a="openPart" data-id="${esc(x.id)}"><b>${esc(x.name || "Untitled part")}</b></button><span class="m">${partLine(x) || "No location yet"}</span><button class="sm" data-a="rmUse" data-id="${esc(x.id)}" data-k="${esc(key)}" aria-label="Remove ${esc(x.name)} from ${where}">${IC.x}</button></div>`,
      )
      .join("") +
    (free.length
      ? `<label class="f">Add a spare part<select data-addpart="${esc(key)}"><option value="">Choose…</option>${free.map((x) => `<option value="${esc(x.id)}">${esc(x.name || "Untitled part")}${x.no ? " · " + esc(x.no) : ""}</option>`).join("")}</select></label>`
      : !S.parts.length
        ? `<p class="m">No spare parts yet. Create them on the ${page}.</p>`
        : can.length
          ? `<p class="m">All ${mm ? "spare parts" : "parts of this line"} are added.</p>`
          : `<p class="m">No spare part has this line's tag. Add the line tag to a part on the ${page}.</p>`)
  );
}
// A selector for an element in #app built from its data-* attributes, so the
// same field can be found again after the page is re-drawn.
const selectorOf = (el) => {
  const attrs = [...el.attributes]
    .filter((a) => a.name.startsWith("data-") && a.name != "data-ind")
    .map((a) => `[${a.name}="${CSS.escape(a.value)}"]`)
    .join("");
  return attrs
    ? el.tagName.toLowerCase() + attrs
    : el.id
      ? "#" + CSS.escape(el.id)
      : null;
};

// ---------- Browser Back and Forward ----------
// Every screen is an entry in the browser's history: { i: its number, nav:
// the screen, y: scroll position }. The page address does not change.
const navNow = () => ({
  T,
  l: T == "p" ? V.l : null,
  p: T == "p" ? V.p : null,
  m: T == "m" ? MID : null,
  pt: T == "pt" ? PID : null,
  r: T == "dr" ? RID : null,
  s: T == "dr" && !RID ? RSUM : null,
});
let NAV = null, // the screen of the current history entry, as text
  NAVI = 0; // and its number
// Called by R(): a new screen gets its own entry.
function navSync() {
  if (!DATA_READY) return;
  const nav = navNow(),
    k = JSON.stringify(nav);
  if (k == NAV) return;
  PPQ = "";
  try {
    if (NAV === null) {
      history.scrollRestoration = "manual";
      NAVI = (history.state && history.state.i) || 0; // after a reload
      history.replaceState({ i: NAVI, nav }, "");
    } else {
      history.replaceState({ ...history.state, y: window.scrollY }, "");
      history.pushState({ i: ++NAVI, nav }, "");
    }
  } catch (e) {} // no history here: only Back is missing
  NAV = k;
}
// Go to a screen from the history; deleted things show their list instead.
function navTo(n) {
  const l = S.lines.find((x) => x.id == n.l);
  T = S.co.done ? n.T : "co";
  V = {
    l: l ? n.l : null,
    p: l && l.products.some((x) => x.id == n.p) ? n.p : null,
  };
  MID = S.machines.some((x) => x.id == n.m) ? n.m : null;
  PID = S.parts.some((x) => x.id == n.pt) ? n.pt : null;
  RID = S.reports.some((x) => x.id == n.r) ? n.r : null;
  RSUM = n.s;
}
addEventListener("popstate", (e) => {
  const st = e.state;
  if (!DATA_READY || !st || !st.nav) return;
  const dir = st.i < NAVI ? -1 : 1;
  // Something is open on top of the screen: close that and stay here.
  const box = $("#ask");
  if (box || $("#mk") || VIEW || MENU) {
    history.pushState({ i: (NAVI = st.i + 1), nav: JSON.parse(NAV) }, "");
    if (box) box.querySelector("[data-ask]").click();
    else if ($("#mk")) toast("Select Save or Cancel first.", false);
    else {
      VIEW = null;
      MENU = PICK = "";
      R(true);
    }
    return;
  }
  // Leave the field first, so its last change is kept.
  if (document.activeElement) document.activeElement.blur();
  const before = NAV;
  navTo(st.nav);
  NAVI = st.i;
  NAV = JSON.stringify(navNow());
  // The same screen again (e.g. after deleting an item): go one further.
  if (NAV == before && NAVI > 0) return history.go(dir);
  APMSG = null;
  REQ = false;
  R();
  window.scrollTo(0, st.y || 0);
});

function R(keep) {
  // Remember what was opened, for "Recently opened" on Home.
  const rk = openKey();
  if (rk && RECENT[0] != rk) {
    RECENT = [rk, ...RECENT.filter((k) => k != rk)].slice(0, 10);
    saveView();
  }
  // "Edit order" ends when you leave its list.
  if (
    ORDED &&
    ORDED !=
      (T == "m" && !MID
        ? "m"
        : T == "p" && !V.l
          ? "l"
          : T == "p" && !V.p
            ? "p"
            : "")
  )
    ORDED = "";
  // When re-drawing the same page (keep), put the cursor back where it was,
  // e.g. if a photo finishes processing while you are typing.
  const ae = document.activeElement,
    app = $("#app"),
    fsel =
      keep && ae && ae != document.body && app && app.contains(ae)
        ? selectorOf(ae)
        : null,
    caret =
      fsel && typeof ae.selectionStart == "number"
        ? [ae.selectionStart, ae.selectionEnd]
        : null;
  let h = "";
  // Approvers only see the Approvals page; the print log is for admins.
  if (isApprover()) T = "ap";
  else if (T == "log" && !isAdmin()) {
    T = "h";
    toast("Only admins can open the logs.", false);
  }
  actTrack();
  navSync();
  if (T == "x") {
    h = XV();
  } else if (T == "log") {
    h = LogsV();
  } else if (T == "ap") {
    h = ApV();
  } else if (T == "co") {
    h = CoV();
  } else if (T == "h") {
    h = HomeV();
  } else if (T == "set") {
    h = SetV();
  } else if (T == "dr") {
    const r = myReport();
    h = r ? RpV(r) : RSUM ? RpSumV() : RpListV();
  } else if (T == "pt") {
    const x = PID && S.parts.find((y) => y.id == PID);
    h = x ? PartV(x) : PartsV();
  } else if (T == "m" && !MID) {
    h = MV();
  } else if (T == "p" && !V.l) {
    h =
      `<button class="lk" data-a="goHome">← Home</button>${titleMenu("Products", () => `<button data-a="addL">＋ New line</button>${S.lines.length > 1 ? "<hr>" + sortItems("l", S.lines.length) : ""}`)}<p class="m">Pick a product line, or add one (⋮ → New line).</p>` +
      (S.lines.length
        ? ""
        : `<p class="empty">No product lines yet. Press <b>＋ New line</b> (also in ⋮) to add one, for example "Line 1".</p>`) +
      ordCards(
        "l",
        S.lines,
        (l) =>
          `<div class="card" data-a="openL" data-id="${l.id}"><b>${esc(l.name)}</b><span class="m">${l.products.length} product${l.products.length == 1 ? "" : "s"}</span></div>`,
      ) +
      // With no lines yet, the button also shows here.
      (S.lines.length
        ? ""
        : `<button class="b2" data-a="addL">＋ New line</button>`);
  } else if (T == "p" && !V.p) {
    const l = L();
    h =
      `<button class="lk" data-a="home">← All lines</button>${titleMenu(
        esc(l.name),
        () =>
          PICK == "tpl"
            ? tplPicker(false)
            : PICK
              ? linePicker("mergeL", `Merge "${esc(l.name)}" into which line?`)
              : `<button data-a="addP">＋ New product</button>${tplItem(false)}<button data-a="pdfLine">Download all PDFs (ZIP)</button><button data-a="renL">Rename line</button>${S.lines.length > 1 ? `<button data-a="pickLine" data-k="merge">Merge into another line…</button>` : ""}<button data-a="exLine">Export this line</button><button class="d" data-a="delL">Delete this line</button>${l.products.length > 1 ? "<hr>" + sortItems("p", l.products.length) : ""}`,
      )}<p class="m">Pick a product, or add one (⋮ → New product).</p>` +
      (l.products.length
        ? ""
        : `<p class="empty">No products in this line yet. Press <b>＋ New product</b> (also in ⋮) to add one.</p>`) +
      ordCards(
        "p",
        l.products,
        (p) =>
          `<div class="card" data-a="openP" data-id="${p.id}"><b>${esc(p.name || "Untitled")} ${apBadge(p)}${tplBadge(p)}</b><span class="m">${cardMeta(p)}${p.steps.length} step${p.steps.length == 1 ? "" : "s"}</span></div>`,
      ) +
      // With no products yet, the button also shows here.
      (l.products.length
        ? ""
        : `<button class="b2" data-a="addP">＋ New product</button>`);
  } else {
    const p = P(),
      mm = T == "m";
    h =
      (mm
        ? `<button class="lk" data-a="mhome">← All machines</button>`
        : `<button class="lk" data-a="openL" data-id="${V.l}">← ${esc(L().name)}</button>`) +
      titleMenu(
        esc(p.name) || (mm ? "New machine" : "New product"),
        () =>
          PICK
            ? linePicker("dupP", "Duplicate into which line?")
            : `<div class="kopt">${wmBox(p)}${dmBox(p)}${psBox()}${plBox(p, mm)}</div><button data-a="pdf">Download PDF</button><hr>${apMenu(p)}${apMenu(p) ? "<hr>" : ""}<button data-a="dupP">Duplicate</button>${pinBtn()}<button data-a="tplSet">${p.tpl ? "Stop using as template" : "Use as template"}</button>${!mm && S.lines.length > 1 ? `<button data-a="pickLine" data-k="dup">Duplicate to another line…</button>` : ""}<button data-a="exItem">Export this ${mm ? "machine" : "product"}</button><button class="d" data-a="delP">Delete ${mm ? "machine" : "product"}</button>`,
        `<button class="apb" id="apbadge" data-a="apInfo" aria-expanded="${AP_OPEN}" aria-controls="apbox" title="Approval status">${apBadgeNow(p)}</button><button class="kb hb" data-a="help" aria-expanded="${HELPS.item}" aria-label="How to fill in this ${mm ? "machine" : "product"}" title="Help">?</button>`,
      ) +
      `${apBox(p)}${HELPS.item ? itemHelp(mm) : ""}
<label class="f">${mm ? "Machine name" : "Product name"}<input data-f="name" value="${esc(p.name)}"></label>
${deptSel(p)}
<div class="two"><label class="f">${mm ? "Machine ID / asset no." : "Product code"}<input data-f="code" value="${esc(p.code)}"></label><label class="f">Revision<input data-f="rev" value="${esc(p.rev)}"></label></div>${mm ? "" : `<label class="f">Notes<textarea data-f="note" rows="3">${esc(p.note)}</textarea></label>`}
${sec("prod", mm ? "Machine photos" : "Product photos", count(p.prod.length, "photo", "photos"), gal(p.prod, "prod"))}
${sec("pack", mm ? "Control panel / nameplate photos" : "Packaging photos", count(p.pack.length, "photo", "photos"), gal(p.pack, "pack"))}
${sec("ppe", "Safety signs", count((p.ppe || []).length + (String(p.ppeo || "").trim() ? 1 : 0), "sign", "signs"), ppeHtml(p))}
${sec("tools", "Tools required", count((p.tools || []).filter((t) => String(t.n || "").trim()).length, "tool", "tools"), toolsHtml(p))}
${mm ? sec("set", "Machine settings", count(settingsOf(p).length, "setting", "settings"), settingsHtml(p)) : sec("tbl", "Table", tableSum(p), tableHtml(p))}
${sec("parts", "Spare parts", count(partsOfKey(S, itemKey(p, mm)).length, "part", "parts"), itemPartsHtml(p, mm))}
${sec(
  "steps",
  "Steps",
  count(p.steps.length, "step", "steps"),
  (p.steps.length
    ? ""
    : `<p class="empty">No steps yet. Press <b>Add step</b> to write the first one.</p>`) +
    p.steps.map((s, i) => stepHtml(s, i)).join("") +
    `<div class="row acts"><button class="b2" data-a="addS">＋ Add step</button>${stepSources(p).length ? `<button class="b2" data-a="copyS">Copy steps from…</button>` : ""}</div>`,
)}
<details class="sec" data-sec="sign"${SECS.has("sign") ? "" : " open"}><summary><span class="stt">Sign-off</span><span class="m">${esc(p.by ? "Prepared by " + p.by : "")}</span></summary><div class="two"><div><span class="f">Time required</span><div class="hm"><label><input type="number" min="0" inputmode="numeric" data-f="th" aria-label="Time required, hours" value="${esc(p.th)}"><span class="m">Hours</span></label><label><input type="number" min="0" max="59" inputmode="numeric" data-f="tm" aria-label="Time required, minutes" value="${esc(p.tm)}"><span class="m">Minutes</span></label></div></div><label class="f">Technicians required<input type="number" min="0" inputmode="numeric" data-f="tech" value="${esc(p.tech)}"></label></div>
<p class="m">Leave empty to fill in by hand.</p>
<div class="two"><label class="f">Prepared by<input data-f="by" value="${esc(p.by)}"></label><div><span class="f">Approved by</span><p class="apby">${(() => {
        const r = AP_NOW.get(p.id);
        return r && r.st == "approved"
          ? `<b>${esc(r.name)}</b> <span class="m">(${apDay(r.at)}, signature checked)</span>`
          : `<span class="m">Filled in when approved.</span>`;
      })()}</p></div></div>
<label class="f">Date<input type="date" data-f="date" value="${esc(p.date)}"></label></details>
${histHtml(p)}
<p class="m">Download PDF, approval, duplicate, export and delete: in the <b>⋮</b> menu at the top right.</p>`;
  }
  const ppeTop = keep && $(".ppe") ? $(".ppe").scrollTop : 0;
  $("#app").innerHTML = userBar() + h + (VIEW ? viewerHtml() : "");
  document
    .querySelectorAll("[data-ind]")
    .forEach((e) => (e.indeterminate = true));
  if (ppeTop && $(".ppe")) $(".ppe").scrollTop = ppeTop; // its own scroll position
  if (!keep) window.scrollTo(0, 0);
  if (fsel) {
    const el = $(fsel);
    if (el) {
      el.focus({ preventScroll: true });
      if (caret)
        try {
          el.setSelectionRange(caret[0], caret[1]);
        } catch (e) {}
    }
  }
  if (T == "set") showStorage();
  fillThumbs();
  if ((T == "p" && V.p) || (T == "m" && MID)) apRefresh();
}

// Storage meter on the home page.
async function showStorage() {
  const s = await Store.info(S),
    el = $("#stor");
  if (!el) return;
  const pct = Math.min(
      100,
      Math.max(1, Math.round((s.used / (s.used + s.free)) * 100)),
    ),
    low = s.big ? s.free < 50 * 1024 * 1024 : s.free < 1024 * 1024;
  el.innerHTML =
    `<p class="m">Your data: <b>${fmtBytes(s.used)}</b> · Free space: <b>${fmtBytes(s.free)}</b></p><div class="meter" role="img" aria-label="${pct}% of storage used"><span style="width:${pct}%"></span></div>` +
    (low
      ? `<p class="err">Storage is almost full. Export a backup, then remove some photos or products.</p>`
      : "") +
    (s.big
      ? ""
      : `<p class="m">This browser only allows about 5 MB here. For much more space, use Chrome or Edge, or open the app from a web address instead of a file.</p>`);
}

// Shrink an image file to fit max px. PNG keeps transparency (used for the logo).
// Resolves null when the browser cannot read the image (e.g. HEIC in Chrome).
// Photos: up to 2000 px, high-quality JPEG, so the PDF stays sharp when zoomed.
const comp = (f, png = false, max = 2000) =>
  new Promise((r) => {
    const u = URL.createObjectURL(f),
      i = new Image();
    i.onerror = () => {
      URL.revokeObjectURL(u);
      r(null);
    };
    i.onload = () => {
      if (!i.width || !i.height) return i.onerror();
      const k = Math.min(1, max / Math.max(i.width, i.height)),
        c = document.createElement("canvas");
      c.width = i.width * k;
      c.height = i.height * k;
      const g = c.getContext("2d");
      if (!png) {
        // JPEG has no transparency: use white instead of black behind it.
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
      }
      g.drawImage(i, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      r(png ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85));
    };
    i.src = u;
  });

// ---------- Home page search ----------

// Matching products and machines as buttons that open them. Up to 50 shown.
// Home: the last 5 products, machines and parts opened in this browser that
// still exist (deleted ones are skipped).
// Home key of the open product, machine or spare part ("" elsewhere).
const openKey = () =>
  T == "p" && V.p
    ? "p:" + V.p
    : T == "m" && MID
      ? "m:" + MID
      : T == "pt" && PID
        ? "pt:" + PID
        : "";
const pinBtn = () => {
  const k = openKey();
  return k
    ? `<button data-a="pinSet">${PINS.includes(k) ? "Unpin from Home" : "Pin to Home"}</button>`
    : "";
};

// A Home button for a "p:"/"m:"/"pt:" key, or "" when it no longer exists.
function homeBtn(k, items) {
  if (k.startsWith("pt:")) {
    const x = S.parts.find((y) => "pt:" + y.id == k);
    return x
      ? `<button class="rec" data-a="openPart" data-id="${esc(x.id)}"><b>${esc(x.name || "Untitled part")}</b><span class="m">Spare part</span></button>`
      : "";
  }
  const it = items.find((y) => y.key == k);
  return it
    ? `<button class="rec" data-a="openHit" data-k="${esc(it.key)}"><b>${esc(it.p.name || "Untitled")}</b><span class="m">${it.kind == "machine" ? "Machine" : "Product · " + esc(it.line)}</span></button>`
    : "";
}

// Pinned, then Recently opened (without the pinned ones), under the Home cards.
function recentHtml() {
  const items = exItems(),
    pins = PINS.map((k) => homeBtn(k, items)).filter(Boolean),
    rec = RECENT.filter((k) => !PINS.includes(k))
      .map((k) => homeBtn(k, items))
      .filter(Boolean),
    shown = RECALL ? rec : rec.slice(0, 5);
  return pins.length || rec.length
    ? `<section class="recw">` +
        (pins.length
          ? `<h2 class="rech">Pinned</h2><div class="recs">${pins.join("")}</div>`
          : "") +
        (rec.length
          ? `<div class="rechr"><h2 class="rech">Recently opened</h2><button class="lk" data-a="recClear">Clear</button></div><div class="recs">${shown.join("")}</div>` +
            (rec.length > 5
              ? `<button class="lk" data-a="recAll">${RECALL ? "Show fewer" : `Show all (${rec.length})`}</button>`
              : "")
          : "") +
        `</section>`
    : "";
}
function homeResults() {
  const q = HS.trim().toLowerCase();
  if (!q) return "";
  const hits = exItems().filter((it) =>
    [it.p.name, it.p.code, it.line, it.dept].some((v) =>
      String(v || "")
        .toLowerCase()
        .includes(q),
    ),
  );
  const parts = S.parts.filter((x) => partHit(x, q));
  if (!hits.length && !parts.length)
    return `<p class="m">Nothing matches "${esc(HS.trim())}".</p>`;
  return (
    `<p class="m">${count(hits.length + parts.length, "match", "matches")}${hits.length > 50 ? ", showing the first 50 products and machines" : ""}. Press Enter to open the first one.</p>` +
    hits
      .slice(0, 50)
      .map(
        (it) =>
          `<button class="card hit" data-a="openHit" data-k="${it.key}"><b>${esc(it.p.name || "Untitled")}</b><span class="m">${[
            it.kind == "machine" ? "Machine" : "Product · " + it.line,
            it.p.code,
            it.dept,
          ]
            .filter((x) => String(x || "").trim())
            .map(esc)
            .join(" · ")}</span></button>`,
      )
      .join("") +
    parts
      .slice(0, 50)
      .map(
        (x) =>
          `<button class="card hit${photosOf(x).length ? " pc" : ""}" data-a="openPart" data-id="${esc(x.id)}">${partPic(x)}<b>${esc(x.name || "Untitled part")}</b><span class="m">${["Spare part", partLine(x)].filter(Boolean).join(" · ")}</span></button>`,
      )
      .join("")
  );
}
