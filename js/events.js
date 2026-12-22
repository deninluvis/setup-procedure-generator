// The line with this name, matched the way imports match it.
const lineNamed = (n) => S.lines.find((l) => nameKey(l.name) == nameKey(n));
// Download PDF (⋮ menu or Ctrl+P): first the check of missing items, then
// the PDF. btn (optional) shows "Making PDF…" while it works.
async function pdfAction(btn) {
  flushItem(true); // record changes up to this PDF
  const issues = pdfChecks(P(), T == "m" ? "machine" : "product");
  if (
    issues.length &&
    String(P().by || "").trim() &&
    !(await ask(
      `<p>These items look missing:</p><ul>${issues.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p>Make the PDF anyway?</p>`,
      {
        title: "Before printing, please check",
        ok: "Make PDF",
        cancel: "Fix first",
        html: true,
      },
    ))
  )
    return R(true);
  const label = btn && btn.textContent;
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Making PDF…";
  }
  return mkPdf()
    .catch(() =>
      alert("Could not make the PDF. Reload the page and try again."),
    )
    .finally(() => {
      if (btn) {
        btn.disabled = false;
        btn.textContent = label;
      }
      R(true); // closes the ⋮ menu
    });
}

// An empty name box: say so next to it (cleared when typing).
// User actions: clicks (data-a), typing (input), file/select/tick-box
// changes, and Enter shortcuts. Each change is saved, then R() redraws.
document.addEventListener("click", async (e) => {
  if (e.target.closest("#ask")) return; // the question box handles its own clicks
  const t = e.target.closest("[data-a]");
  // A click outside the ⋮ menu closes it (clicks on its options inside do not).
  if (MENU && !e.target.closest(".kebab")) {
    MENU = "";
    PICK = "";
    R(true);
    if (!t) return;
  }
  if (!t) return;
  if (t.dataset.a == "menu") {
    const m = t.dataset.m;
    MENU = MENU == m ? "" : m;
    PICK = "";
    R(true);
    const first = $(
      MENU
        ? ".kmenu button, .kmenu input, .kmenu label"
        : `[data-a=menu][data-m="${m}"]`,
    );
    if (first) first.focus({ preventScroll: true });
    return;
  }
  if (t.closest(".kmenu")) MENU = ""; // an option was chosen
  if (VIEW && !/^(view|phMv)$/.test(t.dataset.a)) VIEW = null; // viewer closes
  if (t.dataset.a != "pickLine") PICK = "";
  const a = t.dataset.a,
    i = +t.dataset.i,
    j = +t.dataset.j;
  let focus = null; // element to focus after re-rendering
  if (!/^ap/.test(a)) {
    APMSG = null; // approval messages and the request form close on other actions
    REQ = false;
  }
  if (a.startsWith("rp")) return rpClick(a, t, i);
  if (a == "home") {
    V = { l: null, p: null };
  } else if (a == "openL") {
    V = { l: t.dataset.id, p: null };
  } else if (a == "openP") {
    V.p = t.dataset.id;
  } else if (a == "addL") {
    ORDED = "";
    const nw = await ask(
      "Use the same line name on every computer: imported products go into the line with the same name.",
      {
        title: "New line",
        ok: "Add",
        input: {
          label: "Line name, for example Line 1",
          check: (v) =>
            !v
              ? "Enter a line name."
              : lineNamed(v)
                ? `There is already a line called "${lineNamed(v).name}".`
                : "",
        },
      },
    );
    if (!nw) return R(true);
    const l = { id: id(), name: nw, products: [] };
    S.lines.push(l);
    logAct("change", `Line "${l.name}" created`);
    V = { l: l.id, p: null };
  } else if (a == "renL") {
    const l = L(),
      v = prompt("New name for this line:", l.name);
    if (v == null || !v.trim() || v.trim() == l.name) return;
    const same = lineNamed(v);
    if (same && same.id != l.id)
      return alert(`There is already a line called "${same.name}".`);
    remember(`Line "${l.name}" renamed`);
    logAct("change", `Line "${l.name}" renamed to "${v.trim()}"`);
    l.name = v.trim();
  } else if (a == "addP") {
    // A new product opens straight away, with the cursor in its name.
    const p = {
      id: id(),
      name: "",
      dept: (S.co.depts.find((d) => d.name.trim()) || {}).id || "",
      code: "",
      rev: "1",
      date: new Date().toISOString().slice(0, 10),
      prod: [],
      pack: [],
      steps: [{ t: "", img: "" }],
      by: (SESSION && SESSION.who) || "",
      appr: "",
    };
    L().products.push(p);
    newItem(p);
    V.p = p.id;
    focus = '[data-f="name"]';
  } else if (a == "delL") {
    if (
      !(await ask(
        `"${L().name}" and its ${count(L().products.length, "product", "products")} will be deleted. You can undo this until you close or reload the page.`,
        { title: "Delete this line?", ok: "Delete line", danger: true },
      ))
    )
      return R(true);
    remember(`Line "${L().name}" deleted`);
    logAct(
      "delete",
      `Line "${L().name}" deleted, with ${count(L().products.length, "product", "products")}${
        L().products.length
          ? ": " +
            L()
              .products.map((p) => p.name)
              .join(", ")
          : ""
      }`,
    );
    S.lines = S.lines.filter((x) => x.id != V.l);
    V = { l: null, p: null };
  } else if (a == "delP") {
    if (
      !(await ask(
        `"${P().name || "Untitled"}" will be deleted. You can undo this until you close or reload the page.`,
        {
          title: `Delete this ${T == "m" ? "machine" : "product"}?`,
          ok: "Delete",
          danger: true,
        },
      ))
    )
      return R(true);
    remember(`${T == "m" ? "Machine" : "Product"} "${P().name}" deleted`);
    flushItem(); // record edits made before deleting
    logAct(
      "delete",
      `Deleted ${itemLabel(P(), T == "m" ? "machine" : "product", T == "m" ? null : L())}, rev ${P().rev || "-"}`,
    );
    if (T == "m") {
      S.machines = S.machines.filter((x) => x.id != MID);
      MID = null;
    } else {
      const l = L();
      l.products = l.products.filter((x) => x.id != V.p);
      V.p = null;
    }
  } else if (a == "pickLine") {
    MENU = "t"; // stay open, now listing the lines
    PICK = t.dataset.k;
    R(true);
    const b = $(".kmenu button");
    if (b) b.focus();
    return;
  } else if (a == "pickBack") {
    MENU = "t";
    R(true);
    return;
  } else if (a == "dupP") {
    // A copy as a new draft (no approval), next to the original, or at the
    // end of another line (data-l). Name: the same if free there, otherwise
    // the first free "X (copy)", "X (copy 2)" …
    flushItem(true);
    const p = P(),
      mm = T == "m",
      to = !mm && t.dataset.l ? S.lines.find((x) => x.id == t.dataset.l) : null,
      list = mm ? S.machines : (to || L()).products,
      taken = (n) => list.some((x) => nameKey(x.name) == nameKey(n));
    let name = to && !taken(p.name) ? p.name : `${p.name} (copy)`;
    for (let n = 2; taken(name); n++) name = `${p.name} (copy ${n})`;
    const c = { ...copyData(p), id: id(), name };
    delete c.ap;
    c.appr = "";
    if (to) list.push(c);
    else list.splice(list.indexOf(p) + 1, 0, c);
    // The copy uses the same spare parts.
    for (const x of partsOfKey(S, itemKey(p, mm))) x.at.push(itemKey(c, mm));
    logAct(
      "change",
      `Duplicated ${itemLabel(p, mm ? "machine" : "product", mm ? null : L())} as "${name}"${to ? ` in line "${to.name}"` : ""}`,
    );
    if (mm) MID = c.id;
    else V = { l: (to || L()).id, p: c.id };
    toast(`Duplicated: you are now editing "${name}"`, false);
    window.scrollTo(0, 0);
  } else if (a == "histPdf") {
    const x = (P().hist || [])[i],
      mm = T == "m";
    if (!x) return;
    t.disabled = true;
    return mkPdf({
      p: x.snap,
      mm,
      line: mm ? "" : L().name,
      coName: S.co.name,
      dept: deptName(deptOf(x.snap, S.co), S.co),
      logo: S.logo,
      hist: true,
    })
      .catch(() => alert("Could not make the PDF."))
      .finally(() => R(true));
  } else if (a == "histDiff") {
    // Changes from this revision to the next newer one (or to now).
    const p = P(),
      h = p.hist || [],
      x = h[i],
      kind = T == "m" ? "machine" : "product";
    if (!x) return;
    const newer = i > 0 ? h[i - 1].snap : p,
      to = i > 0 ? `rev ${h[i - 1].rev || "-"}` : "now",
      d = itemDiff(x.snap, newer, S.co, kind);
    await ask(
      d.length
        ? `<ul>${d.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`
        : `<p>No changes.</p>`,
      {
        title: `Changes from rev ${x.rev || "-"} to ${to}`,
        ok: "Close",
        one: true,
        html: true,
      },
    );
    return R(true);
  } else if (a == "tplSet") {
    const p = P(),
      kind = T == "m" ? "machine" : "product";
    if (p.tpl) delete p.tpl;
    else p.tpl = true;
    logAct(
      "change",
      `${itemLabel(p, kind, T == "m" ? null : L())} ${p.tpl ? "marked as a template" : "no longer a template"}`,
    );
    toast(
      p.tpl
        ? `Template: use ⋮ → ＋ New from template… on the ${T == "m" ? "Machines page" : "line page"}`
        : "No longer a template",
      false,
    );
  } else if (a == "addTpl") {
    // A new product or machine from a template: everything but name, code
    // and approval; revision 1, today's date, Prepared by = you.
    const mm = T == "m",
      src = (mm ? S.machines : S.lines.flatMap((l) => l.products)).find(
        (x) => x.id == t.dataset.id,
      );
    if (!src) return R(true);
    const c = {
      ...copyData(src),
      id: id(),
      name: "",
      code: "",
      rev: "1",
      date: new Date().toISOString().slice(0, 10),
      by: (SESSION && SESSION.who) || "",
      appr: "",
    };
    for (const k of ["ap", "tpl", "hist"]) delete c[k];
    (mm ? S.machines : L().products).push(c);
    // It uses the same spare parts as the template.
    for (const x of partsOfKey(S, itemKey(src, mm))) x.at.push(itemKey(c, mm));
    newItem(c, mm ? "machine" : "product", true);
    if (mm) MID = c.id;
    else V.p = c.id;
    focus = '[data-f="name"]';
    toast(
      `From template "${src.name || "Untitled"}": type the new name`,
      false,
    );
  } else if (a == "mergeL") {
    // Move every product of this line into another line, then remove it.
    const src = L(),
      dst = S.lines.find((x) => x.id == t.dataset.l);
    if (!dst) return;
    if (
      !(await ask(
        `All ${count(src.products.length, "product", "products")} of "${src.name}" move into "${dst.name}", and the line "${src.name}" is removed. Undo is available.`,
        { title: "Merge the lines?", ok: "Merge" },
      ))
    )
      return R(true);
    remember(`Line "${src.name}" merged into "${dst.name}"`);
    const taken = (n) =>
      dst.products.some((x) => nameKey(x.name) == nameKey(n));
    for (const p of src.products) {
      if (taken(p.name)) {
        const base = `${p.name} (${src.name})`;
        let n = 2;
        p.name = base;
        while (taken(p.name)) p.name = `${base} ${n++}`;
      }
      dst.products.push(p);
    }
    S.lines = S.lines.filter((x) => x.id != src.id);
    // The old line's tag on spare parts becomes the tag of the line it merged into.
    for (const x of S.parts)
      if ((x.at || []).includes("l:" + src.id))
        x.at = [
          ...new Set(x.at.map((k) => (k == "l:" + src.id ? "l:" + dst.id : k))),
        ];
    logAct("change", `Line "${src.name}" merged into "${dst.name}"`);
    V = { l: dst.id, p: null };
  } else if (a == "phMv") {
    // Move a photo left or right (the viewer follows it).
    const o = photoOwner(t.dataset.k, i, j),
      arr = photosOf(o),
      n = +t.dataset.n,
      m = n + +t.dataset.d;
    if (m < 0 || m >= arr.length) return;
    [arr[n], arr[m]] = [arr[m], arr[n]];
    setPhotos(o, arr);
    VIEW.n = m;
  } else if (a == "rmPh") {
    remember("Photo removed");
    P()[t.dataset.k].splice(i, 1);
  } else if (a == "addTbl") {
    editTable(P());
    focus = '[data-tb="h"]';
  } else if (a == "addRow") {
    const b = editTable(P());
    b.r.push(b.c.map(() => ""));
    focus = `[data-tb="r"][data-i="${b.r.length - 1}"][data-j="0"]`;
  } else if (a == "addCol") {
    const b = editTable(P());
    b.c.push("");
    b.r.forEach((row) => row.push(""));
    focus = `[data-tb="c"][data-j="${b.c.length - 1}"]`;
  } else if (a == "rmRow") {
    remember(`Table row ${i + 1} removed`);
    editTable(P()).r.splice(i, 1);
  } else if (a == "rmCol") {
    const b = tableOf(P());
    remember(
      `Table column ${b.c[j].trim() ? `"${b.c[j].trim()}"` : j + 1} removed`,
    );
    const e = editTable(P());
    [e.c, ...e.r].forEach((row) => row.splice(j, 1));
  } else if (a == "rmTbl") {
    remember("Table removed");
    delete P().tbl;
    delete P().set;
  } else if (a == "addSet") {
    const p = P();
    p.set = p.set || [];
    p.set.push({ n: "", v: "", u: "" });
    focus = `[data-set="${p.set.length - 1}"][data-sk="n"]`;
  } else if (a == "rmSet") {
    const x = P().set[i];
    remember(`Setting${x.n.trim() ? ` "${x.n.trim()}"` : ""} removed`);
    P().set.splice(i, 1);
  } else if (a == "pdfLine" || a == "pdfMach") {
    const list =
      a == "pdfMach"
        ? sorted("m", S.machines).map((p) => ({ p, mm: true, line: "" }))
        : sorted("p", L().products).map((p) => ({
            p,
            mm: false,
            line: L().name,
          }));
    if (!list.length) {
      R(true);
      return alert("There is nothing to print yet.");
    }
    pdfZip(
      list,
      `${safeName(a == "pdfMach" ? "Machines" : L().name, "PDFs")} - PDFs - ${dateStamp()}.zip`,
      t,
    ).finally(() => R(true));
    return;
  } else if (a == "addTool") {
    const p = P();
    p.tools = p.tools || [];
    p.tools.push({ n: "", s: "" });
    focus = `[data-tool="${p.tools.length - 1}"][data-tk="n"]`;
  } else if (a == "rmTool") {
    const tl = P().tools[i];
    remember(`Tool${tl.n.trim() ? ` "${tl.n.trim()}"` : ""} removed`);
    P().tools.splice(i, 1);
  } else if (a == "addS") {
    P().steps.push({ t: "", img: "" });
    focus = `[data-h="${P().steps.length - 1}"]`;
  } else if (a == "copyS") {
    // Copies of steps from another product or machine, added at the end.
    const p = P(),
      from = await pickBox(
        "Copy steps",
        "Copy from which product or machine?",
        stepSources(p),
        { one: true, ok: "Next" },
      ),
      src = from && exItems().find((it) => it.key == from[0]).p;
    if (!src) return;
    const got = await pickBox(
      "Copy steps",
      "The steps are added at the end, with their notes, photos and sub-steps.",
      [
        {
          name: src.name || "Untitled",
          items: src.steps
            .map((s, n) => {
              const text = String(s.t || "").trim(),
                head = String(s.h || "").trim(),
                subs = (s.subs || []).length,
                pics = photosOf(s).length;
              return {
                v: n,
                blank: isBlankStep(s),
                label: `${n + 1}. ${(head || text || "(no text)").slice(0, 90)}`,
                sub: [
                  head && text.slice(0, 90),
                  subs && count(subs, "sub-step", "sub-steps"),
                  pics && count(pics, "photo", "photos"),
                ]
                  .filter(Boolean)
                  .join(" · "),
              };
            })
            .filter((x) => !x.blank),
        },
      ],
      { ok: "Copy" },
    );
    if (!got) return;
    remember(
      `${count(got.length, "step", "steps")} copied from "${src.name || "Untitled"}"`,
    );
    // A new procedure's empty first step makes room for the copies.
    if (p.steps.every(isBlankStep)) p.steps = [];
    focus = `[data-h="${p.steps.length}"]`;
    p.steps.push(...got.map((n) => copyData(src.steps[n])));
  } else if (a == "insS") {
    P().steps.splice(i + 1, 0, { t: "", img: "" });
    focus = `[data-h="${i + 1}"]`;
  } else if (a == "rmS") {
    const n = (P().steps[i].subs || []).length;
    remember(
      `Step ${i + 1}${n ? ` and its ${count(n, "sub-step", "sub-steps")}` : ""} deleted`,
    );
    P().steps.splice(i, 1);
  } else if (a == "addW") {
    stepOrSub(i, j).warn = "";
    focus = isNaN(j)
      ? `[data-w="${i}"]:not([data-wj])`
      : `[data-w="${i}"][data-wj="${j}"]`;
  } else if (a == "rmW") {
    const o = stepOrSub(i, j),
      where = isNaN(j) ? `step ${i + 1}` : `sub-step ${i + 1}.${j + 1}`;
    remember(`${NOTE_TYPES[noteType(o)].label} removed from ${where}`);
    delete o.warn;
    delete o.wtype;
    focus =
      `[data-a=addW][data-i="${i}"]` +
      (isNaN(j) ? ":not([data-j])" : `[data-j="${j}"]`);
  } else if (a == "addSub") {
    const s = P().steps[i];
    s.subs = s.subs || [];
    s.subs.push({ t: "", img: "" });
    focus = `[data-ss="${i}"][data-sj="${s.subs.length - 1}"]`;
  } else if (a == "rmSub") {
    remember(`Sub-step ${i + 1}.${j + 1} deleted`);
    P().steps[i].subs.splice(j, 1);
  } else if (a == "rmSubI") {
    remember(`Photo removed from sub-step ${i + 1}.${j + 1}`);
    const u = P().steps[i].subs[j];
    setPhotos(
      u,
      photosOf(u).filter((x, n) => n != (+t.dataset.n || 0)),
    );
  } else if (a == "subUp" && j > 0) {
    const u = P().steps[i].subs;
    [u[j - 1], u[j]] = [u[j], u[j - 1]];
    focus = `[data-a=subUp][data-i="${i}"][data-j="${j - 1}"]`;
  } else if (a == "subDn" && j < P().steps[i].subs.length - 1) {
    const u = P().steps[i].subs;
    [u[j + 1], u[j]] = [u[j], u[j + 1]];
    focus = `[data-a=subDn][data-i="${i}"][data-j="${j + 1}"]`;
  } else if (a == "rmSI") {
    remember(`Photo removed from step ${i + 1}`);
    const s = P().steps[i];
    setPhotos(
      s,
      photosOf(s).filter((x, n) => n != (+t.dataset.n || 0)),
    );
  } else if (a == "rmPI") {
    const x = photoOwner("part");
    remember(`Photo removed from part "${x.name}"`);
    setPhotos(
      x,
      photosOf(x).filter((_, n) => n != (+t.dataset.n || 0)),
    );
  } else if (a == "up" && i > 0) {
    const s = P().steps;
    [s[i - 1], s[i]] = [s[i], s[i - 1]];
  } else if (a == "dn" && i < P().steps.length - 1) {
    const s = P().steps;
    [s[i + 1], s[i]] = [s[i], s[i + 1]];
  } else if (a == "sortSet") {
    SORT[t.dataset.k] = t.dataset.v;
    ORDED = "";
    saveView();
  } else if (a == "ordEdit") {
    SORT[t.dataset.k] = "man";
    ORDED = t.dataset.k;
    saveView();
    focus = "[data-a=ordDone]";
  } else if (a == "ordDone") {
    ORDED = "";
  } else if (a == "ordMv") {
    const k = t.dataset.k,
      d = +t.dataset.d;
    moveById(
      k == "l" ? S.lines : k == "m" ? S.machines : L().products,
      t.dataset.id,
      d,
    );
    // Keep the focus on the same button, or on the other one at the end.
    focus = `[data-a=ordMv][data-id="${t.dataset.id}"][data-d="${d}"]:not(:disabled), [data-a=ordMv][data-id="${t.dataset.id}"][data-d="${-d}"]`;
  } else if (a == "rmLogo") {
    remember("Logo removed");
    delete S.logo;
  } else if (a == "tab") {
    T = t.dataset.t;
    MID = null;
    PID = null;
    RID = null;
    RSUM = null;
    V = { l: null, p: null };
  } else if (a == "goHome") {
    T = S.co.done ? "h" : "co";
    MID = null;
    V = { l: null, p: null };
  } else if (a == "editCo") {
    T = "co";
  } else if (a == "addDept") {
    S.co.depts.push({ id: id(), name: "" });
    save();
    R(true);
    const ins = document.querySelectorAll("[data-dept]");
    ins[ins.length - 1].focus();
    return;
  } else if (a == "rmDept") {
    const d = S.co.depts[i],
      used = [...S.machines, ...S.lines.flatMap((l) => l.products)].filter(
        (p) => deptOf(p, S.co) == d.id,
      ).length;
    remember(
      `Department "${d.name || "(empty)"}" removed` +
        (used
          ? `; ${count(used, "item has", "items have")} no department now`
          : ""),
    );
    logAct("delete", `Department "${d.name || "(empty)"}" removed`);
    // Pin older items to their current department before the list changes.
    [...S.machines, ...S.lines.flatMap((l) => l.products)].forEach((p) => {
      if (p.dept === undefined) p.dept = deptOf(p, S.co);
    });
    S.co.depts.splice(i, 1);
  } else if (a == "coDone") {
    if (!S.co.name.trim()) {
      $("#coErr").hidden = false;
      $("[data-co=name]").focus();
      return;
    }
    // Drop empty departments, pinning older items to their department first.
    [...S.machines, ...S.lines.flatMap((l) => l.products)].forEach((p) => {
      if (p.dept === undefined) p.dept = deptOf(p, S.co);
    });
    S.co.depts = S.co.depts.filter((d) => d.name.trim());
    T = S.co.done ? "set" : "h"; // edited from Settings: back there
    S.co.done = true;
    Store.persist();
  } else if (a == "mhome") {
    MID = null;
  } else if (a == "openM") {
    MID = t.dataset.id;
  } else if (a == "addM") {
    const m = {
      id: id(),
      name: "",
      dept: (S.co.depts.find((d) => d.name.trim()) || {}).id || "",
      code: "",
      rev: "1",
      date: new Date().toISOString().slice(0, 10),
      prod: [],
      pack: [],
      steps: [{ t: "", img: "" }],
      by: (SESSION && SESSION.who) || "",
      appr: "",
    };
    S.machines.push(m);
    newItem(m);
    MID = m.id;
    focus = '[data-f="name"]';
  } else if (a == "install") {
    const ev = INSTALL_EV;
    if (ev) {
      ev.prompt();
      const c = await ev.userChoice.catch(() => ({}));
      if (c.outcome == "accepted") INSTALL_EV = null;
    }
  } else if (a == "bk") {
    exportZip(
      planBackup(backupState()),
      `setup-procedures-backup-${dateStamp()}.zip`,
      t,
      () => {
        S.lastBackup = Date.now();
        save();
        if (T == "h") R(true);
      },
    );
    return;
  } else if (a == "exLine") {
    const l = L(),
      list = lineItems(S, l.id);
    if (!list.length) return alert("This line has no products yet.");
    exportZip(
      planItems(list, null, partsForItems(S, list)),
      `${safeName(l.name, "Line")} - line - ${dateStamp()}.zip`,
      t,
    ).then(() => R(true)); // closes the ⋮ menu once the file is saved
    return;
  } else if (a == "goAp") {
    APBACK = T == "h" ? "h" : "set";
    T = "ap";
    APR = null;
  } else if (a == "apReq") {
    REQ = true;
    APMSG = null;
    R(true);
    const el = $('[data-ap="to"]');
    if (el) el.focus();
    return;
  } else if (a == "apReqCancel") {
    REQ = false;
    R(true);
    return;
  } else if (a == "apSend") {
    requestApproval(t);
    return;
  } else if (a == "apSign") {
    signApproval(t);
    return;
  } else if (a == "apPdf") {
    reviewPdf();
    return;
  } else if (a == "apMail") {
    if (APMAIL) openMail(APMAIL.to, APMAIL.subject, APMAIL.body);
    return;
  } else if (a == "ppeAdd") {
    const p = P(),
      on = new Set([...(p.ppe || []), t.dataset.k]);
    p.ppe = PPE.map((x) => x.k).filter((k) => on.has(k));
    save();
    R(true);
    const next = $("[data-a=ppeAdd]") || $("[data-ppq]");
    next.focus({ preventScroll: true });
    return;
  } else if (a == "sClear") {
    const k = t.dataset.k;
    if (k == "hs") HS = "";
    else if (k == "xf") XF = "";
    else if (k == "lf") LF = "";
    else if (k == "pq") PQ = "";
    else if (k == "rq") RQ = "";
    else if (k == "ppq") PPQ = "";
    else AF = "";
    R(true);
    const f = $(`[data-${k}]`);
    if (f) f.focus();
    return;
  } else if (a == "mk") {
    if ($("#pv")) R(true); // close the photo viewer under the editor
    openMarkup(t.dataset.k, i, j, +t.dataset.n || 0);
    return;
  } else if (a == "view") {
    VIEW = { k: t.dataset.k, i, j, n: +t.dataset.n || 0 };
    R(true);
    $("#pv .b").focus();
    return;
  } else if (a == "vClose") {
    R(true);
    return;
  } else if (a == "apInfo") {
    AP_OPEN = !AP_OPEN;
    R(true);
    $("#apbadge").focus();
    return;
  } else if (a == "help") {
    HELPS.item = !HELPS.item;
    saveView();
    R(true);
    return;
  } else if (a == "goSet") {
    T = "set";
    MID = null;
    V = { l: null, p: null };
  } else if (a == "xtab") {
    XTAB = t.dataset.t;
    R(true);
    return;
  } else if (a == "logout") {
    if (
      !(await ask("The next person logs in with their own code.", {
        title: "Log out?",
        ok: "Log out",
      }))
    )
      return;
    logout();
    return;
  } else if (a == "ltab") {
    LTAB = t.dataset.t;
    R(true);
    $(`[data-a=ltab][data-t="${LTAB}"]`).focus();
    return;
  } else if (a == "actCsv") {
    actCsv();
    return;
  } else if (a == "codesCsv") {
    codesCsv();
    return;
  } else if (a == "actClear") {
    if (!isAdmin()) return;
    if (
      !(await ask(
        "All entries are removed. You can undo this until you close or reload the page.",
        { title: "Clear the activity log?", ok: "Clear log", danger: true },
      ))
    )
      return;
    remember("Activity log cleared");
    S.act = [];
    logAct("data", "Activity log cleared");
  } else if (a == "goLog") {
    if (!isAdmin()) return;
    T = "log";
    LTAB = "act";
    LF = "";
    LST = "";
  } else if (a == "logCsv") {
    logCsv();
    return;
  } else if (a == "afClear") {
    AF = "";
    AT = "";
  } else if (a == "lfClear") {
    LF = "";
    LST = "";
  } else if (a == "pinSet") {
    const k = openKey();
    PINS = PINS.includes(k) ? PINS.filter((x) => x != k) : [...PINS, k];
    saveView();
    toast(PINS.includes(k) ? "Pinned to Home" : "Unpinned from Home", false);
  } else if (a == "recClear") {
    RECENT = [];
    RECALL = false;
    saveView();
  } else if (a == "recAll") {
    RECALL = !RECALL;
  } else if (a == "lst") {
    LST = t.dataset.t;
  } else if (a == "logClear") {
    if (
      !(await ask(
        "All entries are removed. You can undo this until you close or reload the page.",
        { title: "Clear the print log?", ok: "Clear log", danger: true },
      ))
    )
      return;
    remember("Print log cleared");
    S.log = [];
    logAct("data", "Print log cleared");
  } else if (a == "goX") {
    T = "x";
    XTAB = "ex";
    EXS = new Set(allKeys("x"));
    IMP = null;
    XMSG = "";
    LASTMISS = [];
    XF = "";
  } else if (a == "tgl") {
    COL.has(t.dataset.g) ? COL.delete(t.dataset.g) : COL.add(t.dataset.g);
    saveView();
    R(true);
    $(`[data-a=tgl][data-g="${CSS.escape(t.dataset.g)}"]`).focus();
    return;
  } else if (a == "openPart") {
    T = "pt";
    PID = t.dataset.id;
    MID = null;
    V = { l: null, p: null };
  } else if (a == "partsHome") {
    PID = null;
  } else if (a == "addPart") {
    const x = {
      id: id(),
      name: "",
      no: "",
      locs: [""],
      note: "",
      at: [],
    };
    S.parts.push(x);
    newItem(x, "part");
    PID = x.id;
    focus = '[data-pf="name"]';
  } else if (a == "addLoc") {
    const x = S.parts.find((y) => y.id == PID);
    x.locs = [...(x.locs && x.locs.length ? x.locs : [""]), ""];
    save();
    R(true);
    $(`[data-ploc="${x.locs.length - 1}"]`).focus();
    return;
  } else if (a == "rmLoc") {
    const x = S.parts.find((y) => y.id == PID),
      v = String((x.locs || [])[i] || "").trim();
    if (v) {
      remember(`Location "${v}" removed`);
      logAct("change", `Spare part "${x.name}" location removed: "${v}"`);
    }
    x.locs = (x.locs || []).filter((_, k) => k != i);
    save();
    return R(true);
  } else if (a == "delPart") {
    const x = S.parts.find((y) => y.id == PID);
    if (
      !(await ask(
        `"${x.name || "Untitled part"}" is removed from the list and from ${count(partUsers(S, x).length, "product or machine", "products and machines")}. You can undo this until you close or reload the page.`,
        { title: "Delete this part?", ok: "Delete part", danger: true },
      ))
    )
      return R(true);
    remember(`Part "${x.name}" deleted`);
    logAct("delete", `Spare part "${x.name}" deleted`);
    S.parts = S.parts.filter((y) => y !== x);
    PID = null;
  } else if (a == "useMany") {
    // The open part gets into the lists of several products at once.
    const x = S.parts.find((y) => y.id == PID),
      got = await pickBox(
        "Add to products",
        `Products on the tagged lines that do not have "${x.name || "Untitled part"}" yet.`,
        partFree(x),
        { ok: "Add" },
      );
    if (!got) return;
    remember(
      `"${x.name || "Untitled part"}" added to ${count(got.length, "product", "products")}`,
    );
    x.at = [...(x.at || []), ...got];
    logAct(
      "change",
      `Spare part "${x.name}" used in ${partUses(S, { at: got }).map(useName).join(", ")}`,
    );
    save();
    return R(true);
  } else if (a == "rmUse") {
    // On a part page: the open part; on a product/machine page: data-id.
    const x = S.parts.find((y) => y.id == (t.dataset.id || PID)),
      k = t.dataset.k,
      u = partUses(S, x).find((v) => v.key == k);
    const tag = k.startsWith("l:");
    remember(
      tag
        ? `Line tag "${u.name}" removed from "${x.name}"`
        : `"${x.name}" removed from ${u ? useName(u) : "the list"}`,
    );
    x.at = (x.at || []).filter((v) => v != k);
    logAct(
      "change",
      `Spare part "${x.name}" ${tag ? "no longer has the line tag" : "no longer used in"} ${useName(u)}`,
    );
    save();
    return R(true);
  } else if (a == "openUse") {
    const k = t.dataset.k,
      key = k.slice(2);
    if (k.startsWith("m:")) {
      T = "m";
      MID = key;
    } else {
      const pr = k.startsWith("p:"),
        l = pr && S.lines.find((x) => x.products.some((p) => p.id == key));
      T = "p";
      V = pr ? { l: l.id, p: key } : { l: key, p: null };
    }
  } else if (a == "partsCsv") {
    csvFile(`spare-parts-${dateStamp()}.csv`, partsRows(S)).then(() => R(true));
    return;
  } else if (a == "openHit") {
    const [kind, hid] = t.dataset.k.split(":");
    if (kind == "m") {
      T = "m";
      MID = hid;
    } else {
      const l = S.lines.find((x) => x.products.some((p) => p.id == hid));
      if (!l) return;
      T = "p";
      V = { l: l.id, p: hid };
    }
  } else if (a == "xfClear") {
    XF = "";
    R(true);
    $("[data-xf]").focus();
    return;
  } else if (a == "xExport") {
    exportSelected(t);
    return;
  } else if (a == "iDo") {
    applyImport();
    return;
  } else if (a == "iCancel") {
    IMP = null;
    R(true);
    return;
  } else if (a == "exItem") {
    const p = P(),
      kind = T == "m" ? "machine" : "product";
    const one = [
      {
        p,
        kind,
        line: kind == "product" ? L().name : "",
        dept: deptName(deptOf(p, S.co), S.co),
      },
    ];
    exportZip(
      planItems(one, null, partsForItems(S, one)),
      `${safeName(p.name, kind)} - ${kind} - ${dateStamp()}.zip`,
      t,
    ).then(() => R(true)); // closes the ⋮ menu once the file is saved
    return;
  } else if (a == "clearAll") {
    if (!isAdmin()) return;
    if (
      !(await ask(
        "All lines, products, machines, steps and photos in this browser are deleted. The logs stay. You can undo this until you close or reload the page.",
        {
          title: "Clear all saved data?",
          ok: "Delete everything",
          danger: true,
        },
      ))
    )
      return;
    remember("All data cleared");
    flushItem();
    // The logs stay: they record what happened, including this.
    S = {
      lines: [],
      machines: [],
      parts: [],
      partLists: true,
      reports: [],
      co: { name: "", depts: [{ id: id(), name: "" }] },
      log: S.log,
      act: S.act,
    };
    logAct("data", "All data cleared");
    T = "co";
    MID = null;
    V = { l: null, p: null };
  } else if (a == "pdf") {
    return pdfAction(t);
  }
  save();
  R(
    /^(sortSet|ordEdit|ordDone|ordMv|rmPh|rmPI|phMv|addS|insS|rmS|rmSI|up|dn|addSub|rmSub|rmSubI|subUp|subDn|addW|rmW|addTool|rmTool|addSet|rmSet|addTbl|rmTbl|addRow|rmRow|addCol|rmCol)$/.test(
      a,
    ),
  );
  if (focus && $(focus)) $(focus).focus();
});

// The open product's table, ready to change: older machine settings become a
// table here; with none yet, an empty one.
const editTable = (p) => {
  p.tbl = tableOf(p) || {
    h: "",
    c: ["", ""],
    r: [
      ["", ""],
      ["", ""],
    ],
  };
  delete p.set;
  return p.tbl;
};

// Cells copied from Excel, pasted into the product table: they fill it from
// the box they are pasted in. One value pastes as usual.
document.addEventListener("paste", (e) => {
  const d = e.target.dataset;
  if (!d || !/^[cr]$/.test(d.tb) || !e.clipboardData) return;
  const cells = parseCells(e.clipboardData.getData("text/plain"));
  if (!cells.length || (cells.length == 1 && cells[0].length == 1)) return;
  e.preventDefault();
  const n = Math.min(cells.length, MAX_PASTE);
  remember(`${count(n, "row", "rows")} pasted`);
  const cut = pasteCells(editTable(P()), d.tb == "c" ? -1 : +d.i, +d.j, cells);
  save();
  R(true);
  if (cut.cols || cut.rows)
    ask(
      [
        cut.cols &&
          `${count(cut.cols, "column does", "columns do")} not fit: a table can have ${MAX_COLS} columns.`,
        cut.rows &&
          `${count(cut.rows, "row was", "rows were")} left out: you can paste ${MAX_PASTE} rows at a time.`,
      ]
        .filter(Boolean)
        .join(" "),
      { title: "Not everything was pasted", one: true },
    );
});

document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset.hs) {
    HS = t.value;
    $("#hres").innerHTML = homeResults();
    fillThumbs();
    return;
  }
  if (t.dataset.lf) {
    LF = t.value;
    const pos = t.selectionStart;
    R(true);
    const f = $("[data-lf]");
    f.focus();
    f.setSelectionRange(pos, pos);
    return;
  }
  if (t.dataset.xf) {
    XF = t.value;
    const pos = t.selectionStart;
    R(true);
    const f = $("[data-xf]");
    f.focus();
    f.setSelectionRange(pos, pos);
    return;
  }
  if (rpInput(t)) return;
  if (t.dataset.ppq) return ppeSearch(t.value);
  if (t.dataset.pq) {
    PQ = t.value;
    const pos = t.selectionStart;
    R(true);
    const f = $("[data-pq]");
    f.focus();
    f.setSelectionRange(pos, pos);
    return;
  }
  if (t.dataset.pf || t.dataset.ploc !== undefined) {
    const x = S.parts.find((y) => y.id == PID);
    if (!x) return;
    if (t.dataset.pf) x[t.dataset.pf] = t.value;
    else {
      x.locs = x.locs && x.locs.length ? x.locs : [""];
      x.locs[+t.dataset.ploc] = t.value;
    }
    save();
    return;
  }
  if (t.dataset.co) {
    S.co[t.dataset.co] = t.value;
    save();
    return;
  }
  if (t.dataset.dept !== undefined) {
    S.co.depts[+t.dataset.dept].name = t.value;
    save();
    return;
  }
  const p = P();
  if (!p) return;
  if (t.dataset.f) p[t.dataset.f] = t.value;
  else if (t.dataset.s !== undefined) p.steps[+t.dataset.s].t = t.value;
  else if (t.dataset.h !== undefined) p.steps[+t.dataset.h].h = t.value;
  else if (t.dataset.w !== undefined)
    stepOrSub(+t.dataset.w, +t.dataset.wj).warn = t.value;
  else if (t.dataset.tool !== undefined)
    p.tools[+t.dataset.tool][t.dataset.tk] = t.value;
  else if (t.dataset.tb) {
    const b = editTable(p),
      j = +t.dataset.j;
    if (t.dataset.tb == "h") b.h = t.value;
    else (t.dataset.tb == "c" ? b.c : b.r[+t.dataset.i])[j] = t.value;
  } else if (t.dataset.set !== undefined)
    p.set[+t.dataset.set][t.dataset.sk] = t.value;
  else if (t.dataset.ss !== undefined)
    p.steps[+t.dataset.ss].subs[+t.dataset.sj].t = t.value;
  else return;
  // Keep the "3 tools" / "2 settings" counts on the section titles current.
  const sum = (k, txt) => {
    const el = $(`[data-sec="${k}"] > summary .m`);
    if (el) el.textContent = txt;
  };
  if (t.dataset.tool !== undefined)
    sum(
      "tools",
      count(
        p.tools.filter((x) => String(x.n || "").trim()).length,
        "tool",
        "tools",
      ),
    );
  if (t.dataset.tb) sum("tbl", tableSum(p));
  if (t.dataset.set !== undefined)
    sum("set", count(settingsOf(p).length, "setting", "settings"));
  save();
});

document.addEventListener("change", async (e) => {
  const t = e.target;
  if (t.dataset.logo) {
    const f = t.files[0];
    if (!f) return;
    const d = await comp(f, true, 1000);
    t.value = "";
    if (!d) return alert(BAD_IMG);
    const prev = S.logo;
    if (prev) remember("Logo changed");
    S.logo = d;
    if (!(await writeNow())) {
      S.logo = prev;
      if (prev) UNDO.pop();
    }
    R(true);
    return;
  }
  if (t.dataset.imp) {
    const files = [...t.files];
    t.value = "";
    if (files.length) await loadImport(files);
    return;
  }
  // Tree tick boxes: a single item (data-k) or a whole group (data-g).
  if (t.dataset.ck || t.dataset.cg) {
    const m = t.dataset.ck || t.dataset.cg,
      set = m == "x" ? EXS : IMP.sel,
      keys = t.dataset.ck
        ? [t.dataset.k]
        : (m == "x" ? exGroup : impGroup)(t.dataset.g),
      sel = t.dataset.ck
        ? `[data-ck="${m}"][data-k="${CSS.escape(t.dataset.k)}"]`
        : `[data-cg="${m}"][data-g="${CSS.escape(t.dataset.g)}"]`;
    keys.forEach((k) => (t.checked ? set.add(k) : set.delete(k)));
    R(true);
    const el = $(sel);
    if (el) el.focus();
    return;
  }
  if (t.dataset.wm) {
    WM = t.checked;
    logAct("change", `Watermark on PDFs: ${WM ? "on" : "off"}`);
    save();
    saveView();
    return;
  }
  if (t.dataset.ps) {
    const was = PHOTO_SIZES[PS].label;
    PS = t.value;
    logAct("change", `Photo size in PDFs: ${was} → ${PHOTO_SIZES[PS].label}`);
    save();
    saveView();
    return;
  }
  if (t.dataset.dm) {
    const was = DRAFT_MARKS[DM] || DRAFT_MARKS.big;
    DM = t.value;
    logAct(
      "change",
      `DRAFT mark on PDFs: ${was.label} → ${DRAFT_MARKS[DM].label}`,
    );
    save();
    saveView();
    return;
  }
  if (t.dataset.pl) {
    PL = t.checked;
    logAct("change", `Spare part locations on PDFs: ${PL ? "on" : "off"}`);
    save();
    saveView();
    return;
  }
  // A part's location was changed (the activity log keeps where it was).
  if (t.dataset.ploc !== undefined && t.value.trim() != t.defaultValue.trim()) {
    const x = S.parts.find((y) => y.id == PID),
      was = t.defaultValue.trim(),
      now = t.value.trim();
    if (x)
      logAct(
        "change",
        was
          ? `Spare part "${x.name}" location changed from "${was}" to "${now || "(empty)"}"`
          : `Spare part "${x.name}" location added: "${now}"`,
      );
    t.defaultValue = t.value;
    return;
  }
  // Link a part: a line tag or a machine on the part page (data-use, value =
  // key), or on a product/machine page (data-addpart = key, value = part id).
  if (t.dataset.use || t.dataset.addpart) {
    const k = t.dataset.addpart || t.value,
      x = S.parts.find((y) => y.id == (t.dataset.addpart ? t.value : PID));
    if (!x || !k) return;
    x.at = [...(x.at || []), k];
    const u = partUses(S, x).find((v) => v.key == k);
    logAct(
      "change",
      `Spare part "${x.name}" ${u.kind == "line" ? "has the line tag" : "used in"} ${useName(u)}`,
    );
    save();
    R(true);
    const el = $(
      t.dataset.use ? `[data-use="${t.dataset.use}"]` : "[data-addpart]",
    );
    if (el) el.focus();
    return;
  }
  // Safety equipment tick boxes: kept in the fixed PPE order.
  if (t.dataset.ppe) {
    const p = P(),
      on = new Set(p.ppe || []);
    t.checked ? on.add(t.dataset.ppe) : on.delete(t.dataset.ppe);
    p.ppe = PPE.map((x) => x.k).filter((k) => on.has(k));
    save();
    R(true);
    const el = $(`[data-ppe="${t.dataset.ppe}"]`);
    if (el) el.focus({ preventScroll: true });
    return;
  }
  if (t.name == "theme") {
    THEME = t.value;
    applyTheme();
    saveView();
    return;
  }
  if (t.name == "grp") {
    GRP = t.value;
    saveView();
    R(true);
    $(`input[name="grp"][value="${t.value}"]`).focus();
    return;
  }
  if (t.name == "imode" || t.name == "iclash") {
    IMP[t.name == "imode" ? "mode" : "clash"] = t.value;
    R(true);
    $(`input[name="${t.name}"][value="${t.value}"]`).focus();
    return;
  }
  if (t.dataset.wt !== undefined) {
    const i = +t.dataset.wt,
      j = +t.dataset.wj;
    stepOrSub(i, j).wtype = t.value;
    save();
    R(true);
    const el = $(
      `[data-wt="${i}"]` + (isNaN(j) ? ":not([data-wj])" : `[data-wj="${j}"]`),
    );
    if (el) el.focus();
    return;
  }
  if (!t.dataset.up) return;
  const p = P(),
    k = t.dataset.up,
    si = +t.dataset.i,
    sj = +t.dataset.j,
    o = photoOwner(k, si, sj);
  let files = [...t.files];
  t.value = "";
  // A step, sub-step or spare part holds only a few photos.
  if (o) {
    const max = maxPhotos(k),
      room = Math.max(0, max - photosOf(o).length);
    if (files.length > room) {
      alert(
        `A ${k == "part" ? "part" : "step"} can have up to ${max} photos. ${room ? `Only the first ${count(room, "photo", "photos")} you picked ${room == 1 ? "was" : "were"} added.` : "Remove one to add another."}`,
      );
      files = files.slice(0, room);
    }
  }
  // Add and save photos one at a time; if storage fills up, keep the ones
  // that fit and undo the one that did not.
  for (const f of files) {
    const d = await comp(f);
    if (!d) {
      alert(BAD_IMG);
      continue;
    }
    // Added after the ones already there.
    const before = o && photosOf(o);
    if (o) setPhotos(o, [...before, d]);
    else p[k].push(d);
    if (!(await writeNow())) {
      if (o) setPhotos(o, before);
      else p[k].pop();
      break;
    }
  }
  R(true);
});

// Escape closes the ⋮ menu.
document.addEventListener("keydown", (e) => {
  if (e.key == "Escape" && VIEW) {
    VIEW = null;
    R(true);
    return;
  }
  if (e.key == "Escape" && MENU) {
    const m = MENU;
    MENU = "";
    PICK = "";
    R(true);
    const b = $(`[data-a=menu][data-m="${m}"]`);
    if (b) b.focus({ preventScroll: true });
  }
});

// Enter in a tool row moves to the next row; in the home search it opens
// the first match.
document.addEventListener("keydown", (e) => {
  if (
    e.key == "Enter" &&
    e.target.dataset &&
    e.target.dataset.tool !== undefined
  ) {
    e.preventDefault();
    const i = +e.target.dataset.tool,
      next = $(`[data-tool="${i + 1}"][data-tk="n"]`);
    if (next) next.focus();
    else $("[data-a=addTool]").click();
    return;
  }
  if (
    e.key == "Enter" &&
    e.target.dataset &&
    e.target.dataset.set !== undefined
  ) {
    e.preventDefault();
    const next = $(`[data-set="${+e.target.dataset.set + 1}"][data-sk="n"]`);
    if (next) next.focus();
    else $("[data-a=addSet]").click();
    return;
  }
  // Enter in the table: the cell below, or a new row.
  if (
    e.key == "Enter" &&
    e.target.dataset &&
    /^[cr]$/.test(e.target.dataset.tb)
  ) {
    e.preventDefault();
    const { tb, i, j } = e.target.dataset,
      next = $(
        `[data-tb="r"][data-i="${tb == "c" ? 0 : +i + 1}"][data-j="${j}"]`,
      );
    if (next) next.focus();
    else $("[data-a=addRow]").click();
    return;
  }
  // Enter in a location box: the next one, or a new one.
  if (
    e.key == "Enter" &&
    e.target.dataset &&
    e.target.dataset.ploc !== undefined
  ) {
    e.preventDefault();
    const next = $(`[data-ploc="${+e.target.dataset.ploc + 1}"]`);
    if (next) next.focus();
    else $("[data-a=addLoc]").click();
    return;
  }
  if (e.key == "Enter" && e.target.dataset && e.target.dataset.hs) {
    const first = $("#hres .hit");
    if (first) {
      e.preventDefault();
      first.click();
    }
  }
});

// Drag and drop to reorder steps (computers): drag a step by its ⠿ handle and
// drop it on another step; the top half puts it before, the bottom half after.
// Phones and keyboards use Move up / Move down in the step's ⋮.
let DRAG = null; // index of the step being dragged
const dropAt = (e) => {
  const box = e.target.closest && e.target.closest("[data-box]");
  if (!box) return null;
  const r = box.getBoundingClientRect();
  return { box, i: +box.dataset.box, after: e.clientY > r.top + r.height / 2 };
};
const clearDrop = () =>
  document
    .querySelectorAll(".drop-b, .drop-a, .dragging")
    .forEach((x) => x.classList.remove("drop-b", "drop-a", "dragging"));
document.addEventListener("dragstart", (e) => {
  const h = e.target.closest && e.target.closest("[data-drag]");
  if (!h) return;
  DRAG = +h.dataset.drag;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", String(DRAG));
  const box = h.closest("[data-box]");
  e.dataTransfer.setDragImage(box, 20, 20);
  box.classList.add("dragging");
});
document.addEventListener("dragover", (e) => {
  if (DRAG === null) return;
  const d = dropAt(e);
  if (!d) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  document
    .querySelectorAll(".drop-b, .drop-a")
    .forEach((x) => x.classList.remove("drop-b", "drop-a"));
  d.box.classList.add(d.after ? "drop-a" : "drop-b");
});
document.addEventListener("drop", (e) => {
  if (DRAG === null) return;
  const d = dropAt(e);
  e.preventDefault();
  const from = DRAG;
  DRAG = null;
  clearDrop();
  if (!d) return;
  let to = d.i + (d.after ? 1 : 0);
  if (from < to) to--; // the list is one shorter once the step is taken out
  if (to == from) return;
  const s = P().steps;
  s.splice(to, 0, s.splice(from, 1)[0]);
  save();
  R(true);
  toast(`Step ${from + 1} moved to position ${to + 1}`, false);
});
document.addEventListener("dragend", () => {
  DRAG = null;
  clearDrop();
});

// Keyboard shortcuts on a computer (listed in Settings): Ctrl/⌘+P makes the
// PDF of the open procedure, Ctrl/⌘+Enter adds a step after the step being
// edited (or at the end), Ctrl/⌘+S says that work is saved automatically.
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || $("#ask") || $("#mk")) return;
  const k = e.key.toLowerCase(),
    item = (T == "p" && V.p) || (T == "m" && MID);
  if (k == "s") {
    e.preventDefault();
    toast("Saved. The app saves your work automatically.", false);
  } else if (k == "p" && item) {
    e.preventDefault(); // not the browser's print
    MENU = "";
    pdfAction(null);
  } else if (e.key == "Enter" && item) {
    e.preventDefault();
    const box =
        document.activeElement &&
        document.activeElement.closest &&
        document.activeElement.closest("[data-box]"),
      steps = P().steps,
      at = box ? +box.dataset.box + 1 : steps.length;
    steps.splice(at, 0, { t: "", img: "" });
    SECS.delete("steps"); // make sure the new step can be seen
    save();
    R(true);
    const h = $(`[data-h="${at}"]`);
    if (h) {
      h.focus();
      h.scrollIntoView({ block: "center" });
    }
  }
});

// "Edit order" on the line, product and machine lists: drag a card by its ⠿
// handle with a mouse, pen or finger (pointer events, so it also works on
// phones, where HTML drag and drop does not). Near the top or bottom of the
// window the page scrolls.
let ODRAG = null;
const ordList = () =>
  ORDED == "l" ? S.lines : ORDED == "m" ? S.machines : L().products;
document.addEventListener("pointerdown", (e) => {
  const h = e.target.closest && e.target.closest("[data-odrag]");
  if (!h || !ORDED) return;
  e.preventDefault();
  const card = h.closest(".ordcard");
  h.setPointerCapture(e.pointerId);
  card.classList.add("dragging");
  ODRAG = { card, pid: e.pointerId };
});
document.addEventListener("pointermove", (e) => {
  if (!ODRAG || e.pointerId != ODRAG.pid) return;
  if (e.clientY < 60) scrollBy(0, -12);
  else if (e.clientY > innerHeight - 60) scrollBy(0, 12);
  for (const c of document.querySelectorAll(".ordcard")) {
    if (c == ODRAG.card) continue;
    const r = c.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom) continue;
    c.parentNode.insertBefore(
      ODRAG.card,
      e.clientY < r.top + r.height / 2 ? c : c.nextSibling,
    );
    break;
  }
});
const ordDrop = (e) => {
  if (!ODRAG || e.pointerId != ODRAG.pid) return;
  ODRAG = null;
  const ids = [...document.querySelectorAll(".ordcard")].map(
    (c) => c.dataset.oid,
  );
  const arr = ordList(),
    before = arr.map((x) => x.id).join();
  reorderByIds(arr, ids);
  if (arr.map((x) => x.id).join() != before) save();
  R(true);
};
document.addEventListener("pointerup", ordDrop);
document.addEventListener("pointercancel", ordDrop);
