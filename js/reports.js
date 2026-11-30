// Daily reports: what each person did on a day. Work orders completed
// (W/O no., line or machine, description, remarks, time) and other works
// (description, remarks, time). Screen T = "dr"; RID = the open report.
// Each login sees only its own reports; admins see everyone's (filter by name).
// Clicks with data-a="rp…", typing in [data-rw]/[data-ro]/[data-rf] and the
// list filters are handled here, called from events.js.

let RQ = "", // search text
  RFROM = "", // date range "YYYY-MM-DD" (empty = open)
  RTO = "",
  RWHO = "", // admins: show one person's reports ("" = everyone)
  RP_SNAP = null, // { id, json } of the open report, to log edits
  RPO = null; // open "Off days or vacation" form: { day, from, to, note }

const today = () => dateStamp();
// Whose reports: the login code (its hash), so a name typo does not matter.
const ownKey = () => (SESSION && SESSION.id) || "";
const canSee = (r) => isAdmin() || (r.own || "") == ownKey();
const myReport = () => RID && S.reports.find((r) => r.id == RID && canSee(r));
// "Mon 30 Nov 2026"
const fmtDate = (d) => {
  const t = new Date(d + "T12:00:00");
  return isNaN(t)
    ? d || "No date"
    : `${"Sun Mon Tue Wed Thu Fri Sat".split(" ")[t.getDay()]} ${fmtDay(d)}`;
};
// "2 work orders · 1 other work · 2 h 45 min" (empty parts left out);
// "Vacation" for a day off or vacation.
const rpCounts = (r) =>
  [
    DAY_TYPES[r.day],
    (r.wo || []).length && count(r.wo.length, "work order", "work orders"),
    (r.ot || []).length && count(r.ot.length, "other work", "other works"),
    rpTotal(r) != null && fmtDur(rpTotal(r)),
  ]
    .filter(Boolean)
    .join(" · ") || "Nothing written yet";
// Reports shown on the list: own (or the admin's filter), date range, search.
function rpShown() {
  const q = RQ.trim().toLowerCase();
  return S.reports
    .filter(
      (r) =>
        canSee(r) &&
        (!RWHO || nameKey(r.by) == RWHO) &&
        (!RFROM || r.date >= RFROM) &&
        (!RTO || r.date <= RTO) &&
        (!q ||
          [
            r.date,
            fmtDate(r.date),
            r.by,
            SHIFTS[r.shift],
            DAY_TYPES[r.day],
            r.note,
            ...(r.wo || []).flatMap((x) => [x.no, x.d, x.r, atName(S, x.at)]),
            ...(r.ot || []).flatMap((x) => [x.d, x.r]),
          ].some((v) =>
            String(v || "")
              .toLowerCase()
              .includes(q),
          )),
    )
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
// Home card text: today's report of this login.
function rpHome() {
  const r = S.reports.find(
    (x) => x.date == today() && (x.own || "") == ownKey(),
  );
  return r ? "Today: " + rpCounts(r) : "Today: not written yet";
}

// "12 working days · 2 days off · 5 vacation days · 86 h 30 min"
function rpSummary(list) {
  const n = (k) => list.filter((r) => (r.day || "") == k).length,
    mins = list.map(rpTotal).filter((v) => v != null);
  return [
    n("") && count(n(""), "working day", "working days"),
    n("off") && count(n("off"), "day off", "days off"),
    n("vac") && count(n("vac"), "vacation day", "vacation days"),
    mins.length && fmtDur(mins.reduce((a, b) => a + b, 0)),
  ]
    .filter(Boolean)
    .join(" · ");
}
// The form to add days off or a vacation for a range of dates.
const rpOffForm = () =>
  RPO
    ? `<div class="box rpoffbox"><h2>Day off or vacation</h2><div class="radios seg" role="radiogroup" aria-label="Type">${Object.entries(
        DAY_TYPES,
      )
        .map(
          ([k, n]) =>
            `<label><input type="radio" name="rpday" value="${k}"${RPO.day == k ? " checked" : ""}> ${n}</label>`,
        )
        .join(
          "",
        )}</div><div class="two"><label class="f">From<input type="date" data-roff="from" value="${esc(RPO.from)}"></label><label class="f">To<input type="date" data-roff="to" value="${esc(RPO.to)}"></label></div><label class="f">Note (optional)<input data-roff="note" value="${esc(RPO.note)}" placeholder="e.g. Annual leave, approved by the manager"></label><p class="m">One entry is added for each day. Days that already have work written are not changed.</p><div class="row"><button class="b" data-a="rpOffAdd">Add</button><button class="b2" data-a="rpOffX">Cancel</button></div></div>`
    : "";

function RpListV() {
  const list = rpShown(),
    mine = S.reports.filter(canSee),
    names = isAdmin()
      ? [...new Map(mine.map((r) => [nameKey(r.by), r.by])).entries()]
      : [];
  return (
    `<button class="lk" data-a="goHome">← Home</button>${titleMenu("Daily reports", () => `<button data-a="rpCopyAll">Copy the reports shown (for documents)</button><button data-a="rpCsv">Download the reports shown (CSV for Excel)</button>`)}<p class="m">${isAdmin() ? "Reports of everyone who logs in on this computer." : "Your own reports. Other people's reports are not shown."}</p>
<div class="row" style="flex-wrap:wrap"><button class="b" data-a="rpToday">＋ Today's report</button><button class="b2" data-a="rpOff">＋ Day off or vacation</button></div>${rpOffForm()}` +
    (mine.length
      ? `<div class="rpbar">${sbox(`<input type="search" data-rq="1" value="${esc(RQ)}" placeholder="Search W/O no., words, machines" aria-label="Search the reports">`, "rq")}<label class="f">From<input type="date" data-rd="from" value="${esc(RFROM)}"></label><label class="f">To<input type="date" data-rd="to" value="${esc(RTO)}"></label>${
          names.length > 1
            ? `<label class="f">Name<select data-rwho="1"><option value="">Everyone</option>${names.map(([k, n]) => `<option value="${esc(k)}"${k == RWHO ? " selected" : ""}>${esc(n || "(no name)")}</option>`).join("")}</select></label>`
            : ""
        }</div>`
      : "") +
    (!mine.length
      ? `<p class="empty">No reports yet. Press <b>＋ Today's report</b> to write one.</p>`
      : !list.length
        ? `<p class="empty">No report matches. <button class="lk" data-a="rpClearF">Clear filters</button></p>`
        : `<p class="m">${rpSummary(list)}</p>`) +
    list
      .map(
        (r) =>
          `<div class="card${r.day ? " rpoff" : ""}" data-a="rpOpen" data-id="${esc(r.id)}"><b>${esc(fmtDate(r.date))}</b><span class="m">${[isAdmin() && esc(r.by), esc(SHIFTS[r.shift] || ""), esc(rpCounts(r))].filter(Boolean).join(" · ")}</span></div>`,
      )
      .join("")
  );
}

// Hours and minutes boxes of a row. k = "rw" or "ro", i = row.
const rpTime = (x, k, i) =>
  `<div><span class="f">Time</span><div class="hm"><label><input type="number" min="0" inputmode="numeric" data-${k}="${i}" data-rk="h" value="${esc(x.h)}" aria-label="Hours"><span class="m">h</span></label><label><input type="number" min="0" max="59" inputmode="numeric" data-${k}="${i}" data-rk="m" value="${esc(x.m)}" aria-label="Minutes"><span class="m">min</span></label></div></div>`;

function RpV(r) {
  const keys = [
    ...S.lines.map((l) => [
      "l:" + l.id,
      useName({ kind: "line", name: l.name }),
    ]),
    ...S.machines.map((m) => [
      "m:" + m.id,
      useName({ kind: "machine", name: m.name }),
    ]),
  ];
  const tot = rpTotal(r);
  return (
    `<button class="lk" data-a="rpList">← All reports</button>${titleMenu(esc(fmtDate(r.date)), () => `<button data-a="rpPdf">Download PDF</button><button class="d" data-a="rpDel">Delete report</button>`)}
<div class="two"><label class="f">Date<input type="date" data-rf="date" value="${esc(r.date)}"></label><label class="f">Shift<select data-rf="shift"><option value="">—</option>${Object.entries(
      SHIFTS,
    )
      .map(
        ([k, n]) =>
          `<option value="${k}"${r.shift == k ? " selected" : ""}>${n}</option>`,
      )
      .join("")}</select></label></div>
<div class="two"><label class="f">Written by<input data-rf="by" value="${esc(r.by)}"></label><label class="f">Day<select data-rf="day"><option value="">Working day</option>${Object.entries(
      DAY_TYPES,
    )
      .map(
        ([k, n]) =>
          `<option value="${k}"${r.day == k ? " selected" : ""}>${n}</option>`,
      )
      .join("")}</select></label></div>
${DAY_TYPES[r.day] ? `<label class="f">Note<input data-rf="note" value="${esc(r.note)}" placeholder="e.g. Annual leave, approved by the manager"></label>` : ""}
<div class="row"><button class="b2" data-a="rpCopy">${IC.copy} Copy report</button></div>` +
    (DAY_TYPES[r.day] && !r.wo.length && !r.ot.length
      ? `<p class="empty">${DAY_TYPES[r.day]}: no work is written for this day. To write work, set <b>Day</b> to <b>Working day</b>.</p>`
      : rpWork(r, keys, tot))
  );
}
// Work orders and other works of a report page.
function rpWork(r, keys, tot) {
  return (
    `<h2>Work orders completed</h2>` +
    (r.wo.length
      ? ""
      : `<p class="empty">No work orders yet. Press <b>＋ Add work order</b>.</p>`) +
    r.wo
      .map(
        (x, i) =>
          `<div class="box"><div class="sh"><span class="n">${i + 1}</span><span class="sp"></span><button class="sm" data-a="rpRm" data-k="wo" data-i="${i}" aria-label="Remove work order ${i + 1}">${IC.x}</button></div>
<div class="two"><label class="f">W/O no.<input data-rw="${i}" data-rk="no" value="${esc(x.no)}" placeholder="e.g. 45871"></label><label class="f">Line or machine<select data-rw="${i}" data-rk="at"><option value="">—</option>${keys.map(([k, n]) => `<option value="${esc(k)}"${x.at == k ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label></div>
<label class="f">Description<textarea data-rw="${i}" data-rk="d" rows="2" placeholder="What was done">${esc(x.d)}</textarea></label>
<label class="f">Remarks<input data-rw="${i}" data-rk="r" value="${esc(x.r)}" placeholder="e.g. Waiting for parts"></label>
${rpTime(x, "rw", i)}</div>`,
      )
      .join("") +
    `<button class="b2" data-a="rpAdd" data-k="wo">＋ Add work order</button>
<h2>Other works</h2>` +
    (r.ot.length
      ? ""
      : `<p class="empty">No other works yet. Press <b>＋ Add other work</b>.</p>`) +
    r.ot
      .map(
        (x, i) =>
          `<div class="box"><div class="sh"><span class="n">${i + 1}</span><span class="sp"></span><button class="sm" data-a="rpRm" data-k="ot" data-i="${i}" aria-label="Remove other work ${i + 1}">${IC.x}</button></div>
<label class="f">Description<textarea data-ro="${i}" data-rk="d" rows="2" placeholder="e.g. Cleaned the press area">${esc(x.d)}</textarea></label>
<label class="f">Remarks<input data-ro="${i}" data-rk="r" value="${esc(x.r)}"></label>
${rpTime(x, "ro", i)}</div>`,
      )
      .join("") +
    `<button class="b2" data-a="rpAdd" data-k="ot">＋ Add other work</button>
<p class="rptot" id="rptot">${tot == null ? "" : `Total time: <b>${fmtDur(tot)}</b>`}</p>`
  );
}

// Copy reports to the clipboard as a formatted document (tables when pasted
// into Word or an email, plain text elsewhere). Tests replace this.
async function copyRich(html, text) {
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      }),
    ]);
    return true;
  } catch (e) {}
  // Older browsers or no permission: copy a selected, hidden copy.
  const el = document.createElement("div"),
    sel = getSelection(),
    rg = document.createRange();
  el.style.cssText =
    "position:fixed;left:-9999px;top:0;background:#fff;color:#000";
  el.innerHTML = html;
  document.body.append(el);
  rg.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(rg);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (e) {}
  sel.removeAllRanges();
  el.remove();
  return ok;
}
async function rpCopy(list) {
  const doc = rpDoc(S, list);
  if (await window.copyRich(doc.html, doc.text))
    toast(
      `Copied ${list.length == 1 ? "the report" : count(list.length, "report", "reports")}. Paste it into Word, a document or an email.`,
      false,
    );
  else alert("Could not copy. Select Download PDF instead.");
}

// Clicks on data-a="rp…" (from the click handler in events.js).
async function rpClick(a, t, i) {
  const r = myReport();
  if (a == "rpToday") {
    let x = S.reports.find(
      (y) => y.date == today() && (y.own || "") == ownKey(),
    );
    if (!x) {
      x = {
        id: id(),
        date: today(),
        by: (SESSION && SESSION.who) || "",
        own: ownKey(),
        shift: "",
        wo: [{ no: "", d: "", r: "", at: "" }],
        ot: [],
      };
      S.reports.push(x);
      logAct("change", `Daily report ${x.date} created`);
      save();
    }
    RID = x.id;
    R();
    const f = $('[data-rw="0"][data-rk="no"]');
    if (f) f.focus();
    return;
  }
  if (a == "rpOff") {
    RPO = RPO ? null : { day: "vac", from: today(), to: today(), note: "" };
    R(true);
    const f = $('[data-roff="from"]');
    if (f) f.focus();
    return;
  }
  if (a == "rpOffX") {
    RPO = null;
    return R(true);
  }
  if (a == "rpOffAdd") {
    const days = dayRange(RPO.from, RPO.to);
    if (!days.length)
      return alert("Choose a To date on or after the From date.");
    if (dayRange(RPO.from, RPO.to, 93).length > 92)
      return alert("Choose at most 92 days at a time.");
    let added = 0,
      kept = 0;
    for (const date of days) {
      const x = S.reports.find(
        (y) => y.date == date && (y.own || "") == ownKey(),
      );
      if (x && (x.wo.some((w) => w.no || w.d) || x.ot.some((w) => w.d))) {
        kept++;
        continue;
      }
      if (x) Object.assign(x, { day: RPO.day, note: RPO.note, wo: [] });
      else
        S.reports.push({
          id: id(),
          date,
          by: (SESSION && SESSION.who) || "",
          own: ownKey(),
          shift: "",
          day: RPO.day,
          note: RPO.note,
          wo: [],
          ot: [],
        });
      added++;
    }
    const what = DAY_TYPES[RPO.day].toLowerCase();
    logAct(
      "change",
      `Daily reports: ${what} ${days[0]}${days.length > 1 ? " to " + days[days.length - 1] : ""} added`,
    );
    toast(
      `${count(added, "day", "days")} of ${what} added.` +
        (kept
          ? ` ${count(kept, "day has", "days have")} work written and ${kept == 1 ? "was" : "were"} not changed.`
          : ""),
      false,
    );
    RPO = null;
    save();
    return R(true);
  }
  if (a == "rpCopyAll") {
    const list = rpShown().slice().reverse(); // oldest first
    if (!list.length) return R(true), alert("No reports to copy.");
    await rpCopy(list);
    return R(true);
  }
  if (a == "rpOpen") {
    RID = t.dataset.id;
    return R();
  }
  if (a == "rpList") {
    RID = null;
    return R();
  }
  if (a == "rpClearF") {
    RQ = RFROM = RTO = RWHO = "";
    return R(true);
  }
  if (a == "rpCsv") {
    const list = rpShown().slice().reverse(); // oldest first
    if (!list.length) return R(true), alert("No reports to download.");
    const span = list.length
      ? `${list[0].date} to ${list[list.length - 1].date}`
      : today();
    return csvFile(`Daily reports - ${span}.csv`, reportRows(S, list)).then(
      () => R(true),
    );
  }
  if (!r) return;
  if (a == "rpAdd") {
    const k = t.dataset.k;
    r[k].push(k == "wo" ? { no: "", d: "", r: "", at: "" } : { d: "", r: "" });
    save();
    R(true);
    const f = $(
      k == "wo"
        ? `[data-rw="${r.wo.length - 1}"][data-rk="no"]`
        : `[data-ro="${r.ot.length - 1}"][data-rk="d"]`,
    );
    if (f) f.focus();
    return;
  }
  if (a == "rpRm") {
    const k = t.dataset.k,
      x = r[k][i];
    if ([x.no, x.d, x.r, x.h, x.m].some((v) => String(v || "").trim()))
      remember(
        `${k == "wo" ? "Work order" : "Other work"} ${x.no ? `"${x.no}" ` : ""}removed`,
      );
    r[k].splice(i, 1);
    save();
    return R(true);
  }
  if (a == "rpDel") {
    if (
      !(await ask(
        `The report of ${fmtDate(r.date)} is deleted. You can undo this until you close or reload the page.`,
        { title: "Delete this report?", ok: "Delete report", danger: true },
      ))
    )
      return R(true);
    rpFlush();
    remember(`Daily report ${r.date} deleted`);
    logAct("delete", `Daily report ${r.date} of ${r.by || "–"} deleted`);
    S.reports = S.reports.filter((y) => y !== r);
    RID = null;
    save();
    return R();
  }
  if (a == "rpCopy") {
    rpFlush(true);
    return rpCopy([r]);
  }
  if (a == "rpPdf") {
    rpFlush(true);
    return rpPdf(r)
      .catch(() =>
        alert("Could not make the PDF. Reload the page and try again."),
      )
      .finally(() => R(true));
  }
}

// Typing and choosing in the report and the list filters. Returns true when
// the element was one of these.
function rpInput(t) {
  const d = t.dataset;
  if (d.rq) {
    RQ = t.value;
    const pos = t.selectionStart;
    R(true);
    const f = $("[data-rq]");
    f.focus();
    f.setSelectionRange(pos, pos);
    return true;
  }
  if (t.name == "rpday") {
    RPO.day = t.value;
    return true;
  }
  if (d.roff) {
    RPO[d.roff] = t.value;
    return true;
  }
  if (d.rd || d.rwho) {
    if (d.rd == "from") RFROM = t.value;
    else if (d.rd == "to") RTO = t.value;
    else RWHO = t.value;
    R(true);
    return true;
  }
  if (d.rf === undefined && d.rw === undefined && d.ro === undefined)
    return false;
  const r = myReport();
  if (!r) return true;
  if (d.rf) r[d.rf] = t.value;
  else (d.rw !== undefined ? r.wo[+d.rw] : r.ot[+d.ro])[d.rk] = t.value;
  save();
  const tot = rpTotal(r),
    el = $("#rptot");
  if (el)
    el.innerHTML = tot == null ? "" : `Total time: <b>${fmtDur(tot)}</b>`;
  if (d.rf == "day") {
    R(true);
    return true;
  }
  if (d.rf == "date") {
    const h = $("h1");
    if (h) h.textContent = fmtDate(r.date);
  }
  return true;
}

// Activity log: one "edited" entry when a changed report is left (called
// by actTrack on every render and when the tab is hidden).
function rpFlush(keep) {
  if (!RP_SNAP) return;
  const r = S.reports.find((x) => x.id == RP_SNAP.id);
  if (r && stableJson(r) != RP_SNAP.json) {
    logAct("change", `Daily report ${r.date} of ${r.by || "–"} edited`);
    RP_SNAP.json = stableJson(r);
  }
  if (!keep) RP_SNAP = null;
}
function rpTrack() {
  const r = T == "dr" ? myReport() : null;
  if (RP_SNAP && (!r || r.id != RP_SNAP.id)) rpFlush();
  if (r && !RP_SNAP) RP_SNAP = { id: r.id, json: stableJson(r) };
}

// One day's report as an A4 PDF: header, date / name / shift / total time,
// then the two tables.
async function rpPdf(r) {
  const d = new window.jspdf.jsPDF({ unit: "mm", format: "a4" }),
    W = 210,
    M = 18,
    B = 275,
    CW = W - 2 * M;
  let y = M;
  const K = [0, 0, 0],
    G = [110, 110, 110];
  const tc = (c) => d.setTextColor(...c);
  d.setFont("helvetica", "normal");
  d.setFontSize(9);
  tc(G);
  d.text([S.co.name, "Daily report"].filter(Boolean).join("  ·  "), M, y);
  y += 10;
  d.setFont("helvetica", "bold");
  d.setFontSize(20);
  tc(K);
  d.text("Daily report", M, y);
  y += 9;
  const meta = [
    ["Date", fmtDate(r.date)],
    ["Name", r.by || "-"],
    DAY_TYPES[r.day]
      ? ["Status", DAY_TYPES[r.day]]
      : ["Shift", SHIFTS[r.shift] || "-"],
    ["Total time", rpTotal(r) == null ? "-" : fmtDur(rpTotal(r))],
  ];
  meta.forEach(([k, v], c) => {
    const x = M + (CW / 4) * c;
    d.setFont("helvetica", "normal");
    d.setFontSize(8);
    tc(G);
    d.text(k, x, y);
    d.setFont("helvetica", "bold");
    d.setFontSize(10);
    tc(K);
    d.text(d.splitTextToSize(String(v), CW / 4 - 3)[0], x, y + 5);
  });
  y += 10;
  d.setDrawColor(...K);
  d.setLineWidth(0.5);
  d.line(M, y, W - M, y);
  y += 4;
  // A titled table; rows of cell texts (columns cols, widths in mm).
  const table = (title, heads, cols, rows) => {
    if (y + 30 > B) {
      d.addPage();
      y = M;
    }
    y += 5;
    d.setFont("helvetica", "bold");
    d.setFontSize(11);
    tc(K);
    d.text(title, M, y);
    y += 4;
    if (!rows.length) {
      d.setFont("helvetica", "normal");
      d.setFontSize(10);
      tc(G);
      d.text("None", M, y + 4);
      y += 8;
      return;
    }
    const hh = 8,
      header = () => {
        let x = M;
        d.setLineWidth(0.3);
        d.setFont("helvetica", "bold");
        d.setFontSize(9);
        tc(K);
        heads.forEach((h, c) => {
          d.rect(x, y, cols[c], hh);
          d.text(h, x + 2, y + 5.4);
          x += cols[c];
        });
        y += hh;
      };
    header();
    rows.forEach((row) => {
      d.setFont("helvetica", "normal");
      d.setFontSize(10);
      const cells = row.map((v, c) =>
          d.splitTextToSize(String(v || "").trim(), cols[c] - 4),
        ),
        rh = Math.max(
          9,
          Math.max(...cells.map((x) => x.length || 1)) * 4.6 + 4.4,
        );
      if (y + rh > B) {
        d.addPage();
        y = M;
        header();
      }
      let x = M;
      d.setLineWidth(0.3);
      tc(K);
      cells.forEach((lines, c) => {
        d.rect(x, y, cols[c], rh);
        d.setFont(
          "helvetica",
          c == 0 && heads[0] == "W/O no." ? "bold" : "normal",
        );
        lines.forEach((l, k) => d.text(l, x + 2, y + 5.8 + k * 4.6));
        x += cols[c];
      });
      y += rh;
    });
  };
  const time = (x) => fmtHM(rowMins(x));
  if (DAY_TYPES[r.day]) {
    y += 6;
    d.setFont("helvetica", "bold");
    d.setFontSize(14);
    tc(K);
    d.text(DAY_TYPES[r.day], M, y);
    y += 2;
    if (String(r.note || "").trim()) {
      d.setFont("helvetica", "normal");
      d.setFontSize(10);
      for (const l of d.splitTextToSize(String(r.note).trim(), CW)) {
        y += 5;
        d.text(l, M, y);
      }
    }
    y += 4;
  }
  if (!DAY_TYPES[r.day] || r.wo.length || r.ot.length) {
    table(
      "Work orders completed",
      ["W/O no.", "Line / machine", "Description", "Remarks", "Time"],
      [24, 32, CW - 24 - 32 - 40 - 16, 40, 16],
      r.wo.map((x) => [x.no, atName(S, x.at), x.d, x.r, time(x)]),
    );
    table(
      "Other works",
      ["Description", "Remarks", "Time"],
      [CW - 56, 40, 16],
      r.ot.map((x) => [x.d, x.r, time(x)]),
    );
  }
  // Signature line for the person.
  if (y + 24 > B) {
    d.addPage();
    y = M;
  }
  y += 20;
  d.setLineWidth(0.3);
  d.line(M, y, M + 70, y);
  d.setFont("helvetica", "normal");
  d.setFontSize(8);
  tc(G);
  d.text("Signature", M, y + 4);
  const n = d.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    d.setPage(p);
    d.setFontSize(8);
    tc(G);
    d.text(`Daily report ${r.date} · ${r.by || ""}`, M, 290);
    d.text(`Page ${p} of ${n}`, W - M, 290, { align: "right" });
  }
  const file = `Daily report - ${safeName(r.by, "Report")} - ${r.date}.pdf`;
  await dl(file, d.output("blob"));
  toast(`PDF saved: ${file}`, false);
}
