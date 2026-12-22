// Browser tests: drive the real app in Chromium with Playwright.
// Run: npm run test:e2e   (needs the "playwright" package and Chromium; see README)
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium } = require("playwright");
const { codeHash, apKeys } = require("../../js/utils.js");

const ROOT = path.resolve(__dirname, "../..");
const APP = "file://" + path.join(ROOT, "index.html");
const PHOTO = path.join(ROOT, "tests/fixtures/photo.jpg");
const PHOTO2 = path.join(ROOT, "tests/fixtures/photo2.jpg");
// A valid access code (scrambled), so tests start past the access code screen.
const ACCESS =
  (fs
    .readFileSync(path.join(ROOT, "js/access.js"), "utf8")
    .match(/"([0-9a-f]{64})"/) || [])[1] || "";
const ADMIN =
  (fs
    .readFileSync(path.join(ROOT, "js/admins.js"), "utf8")
    .match(/"([0-9a-f]{64})"/) || [])[1] || "";
let browser;

before(async () => {
  browser = await chromium.launch();
});
after(async () => {
  await browser.close();
});

// A fresh browser (empty storage). Any request to the internet is blocked and
// recorded, so every test also checks that the app works offline.
async function open(url = APP, opts = {}) {
  const ctx = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: opts.width || 900, height: 1000 },
  });
  const external = [];
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => {
    external.push(r.request().url());
    return r.abort();
  });
  // Logged in as an author (older, plain format) or, with role "admin", as
  // the first admin code.
  if (opts.access !== false)
    await ctx.addInitScript(
      (v) => localStorage.setItem("sp-access", v),
      JSON.stringify(
        opts.role == "admin"
          ? { r: "admin", id: ADMIN, who: "Test User" }
          : { r: "author", id: ACCESS, who: "Test User" },
      ),
    );
  // App-styled questions (ask() in views.js): answer them like the browser's
  // dialogs were, and keep what was asked in ASKED. ASK_ANSWER = "0" cancels.
  await ctx.addInitScript(() => {
    window.ASKED = [];
    new MutationObserver(() => {
      const box = document.querySelector("#ask");
      // Boxes with a name field (e.g. New line) are filled in by the test.
      if (
        !box ||
        box.dataset.seen ||
        window.ASK_MANUAL ||
        box.querySelector("#askin")
      )
        return;
      box.dataset.seen = 1;
      window.ASKED.push(box.querySelector("#askt").textContent);
      const b = box.querySelector(`[data-ask="${window.ASK_ANSWER || "1"}"]`);
      b.click(); // right away, like an accepted browser dialog
    }).observe(document, { childList: true, subtree: true });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.goto(url);
  return { ctx, page, errors, external };
}

// Log in on the login screen: code, then name.
async function enterCode(page, code, name = "Test User") {
  await page.waitForSelector("#lockCode");
  await page.fill("#lockCode", code);
  await page.click("#lock button");
  await page.waitForSelector("#lockName");
  await page.fill("#lockName", name);
  await page.click("#lock button");
  await page.waitForSelector("#lockName", { state: "detached" });
}

async function setupCompany(page) {
  await page.fill("[data-co=name]", "ACME Ltd");
  await page.fill('[data-dept="0"]', "Press Shop");
  await page.click("[data-a=coDone]");
}

async function newProduct(page, name = "Widget A") {
  await page.click("[data-a=tab][data-t=p]");
  await addNew(page, "addL", "Line 1");
  await addNew(page, "addP", name);
}

// Open a section that starts closed.
async function openSec(page, k) {
  if (!(await page.locator(`[data-sec=${k}][open]`).count()))
    await page.click(`[data-sec=${k}] > summary`);
}
async function fillBy(page, name) {
  await openSec(page, "sign");
  await page.fill("[data-f=by]", name);
}
async function tickPpe(page, key) {
  await openSec(page, "ppe");
  await page.check(`[data-ppe="${key}"]`);
}

// Save a download and return its bytes as a latin1 string (jsPDF writes
// text uncompressed, so printed text can be searched for directly).
async function download(page, click) {
  const [dl] = await Promise.all([page.waitForEvent("download"), click()]);
  const file = await dl.path();
  return { name: dl.suggestedFilename(), bytes: fs.readFileSync(file) };
}

// The ⋮ menu at the top of a line, product or machine page.
async function openMenu(page, m = "t") {
  if (
    !(await page
      .locator(`[data-a=menu][data-m="${m}"][aria-expanded=true]`)
      .count())
  )
    await page.click(`[data-a=menu][data-m="${m}"]`);
}
async function menuClick(page, sel) {
  await openMenu(page);
  await page.click(`.kmenu ${sel}`);
}
// An option in a step's ⋮ (sub-step: m = "u:i:j").
async function stepMenu(page, i, sel, m = `s:${i}`) {
  await openMenu(page, m);
  await page.click(`.kmenu ${sel}`);
}
// Open a step photo full screen (k = "step" or "sub"), e.g. to remove it.
async function viewPhoto(page, i, n, k = "step", j = 0) {
  await page.click(
    `[data-a=view][data-k=${k}][data-i="${i}"]${k == "sub" ? `[data-j="${j}"]` : ""}[data-n="${n}"]`,
  );
  await page.waitForSelector("#pv");
}
async function logoutClick(page) {
  await openMenu(page, "user");
  await page.click(".kmenu [data-a=logout]");
}
// Settings (⚙ in the top bar), then one of its buttons.
async function settings(page, sel) {
  await page.click("[data-a=goSet]");
  if (sel) await page.click(sel);
}

// Type a name into the "＋ New line / product / machine" box (opens it first).
async function addNew(page, a, name) {
  // "＋ New …" is on the page while the list is empty, else in its ⋮ menu.
  if (!(await page.locator(`#app [data-a=${a}]`).count())) await openMenu(page);
  await page.click(`[data-a=${a}]`);
  if (a == "addL") {
    // New line: a pop-up asks for the name; the new line opens.
    await page.fill("#askin", name);
    await page.click('#ask [data-ask="1"]');
    await page.waitForSelector("#ask", { state: "detached" });
  }
  // New product / machine / part: its page opens with the cursor in the name.
  else
    await page.fill(a == "addPart" ? "[data-pf=name]" : "[data-f=name]", name);
}

const pdfText = (bytes) => bytes.toString("latin1");
const pageCount = (s) => (s.match(/\/Type \/Page\b/g) || []).length;

test("first visit asks for company details, then shows the home page", async () => {
  const { ctx, page, errors } = await open();
  assert.match(await page.textContent("h1"), /Welcome/);
  await setupCompany(page);
  assert.match(await page.textContent("#app"), /ACME Ltd/);
  assert.ok(await page.isVisible("[data-a=tab][data-t=p]"));
  assert.ok(await page.isVisible("[data-a=tab][data-t=m]"));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a full product prints to PDF with PPE signs, tools, steps and notes, without internet", async () => {
  const { ctx, page, errors, external } = await open();
  await setupCompany(page);
  await newProduct(page);
  await page.fill("[data-f=code]", "WA-1");
  await page.setInputFiles('[data-up="prod"]', PHOTO);
  await page.waitForSelector(".g img");

  // Safety equipment
  await tickPpe(page, "glasses");
  await tickPpe(page, "gloves");
  await tickPpe(page, "shoes");
  await tickPpe(page, "m_lockout");
  await tickPpe(page, "w_elec");
  await page.fill("[data-f=ppeo]", "Cut-resistant sleeves");
  assert.equal(await page.locator(".pp.on").count(), 5);

  // Tools
  await page.click("[data-a=addTool]");
  await page.keyboard.type("Torque wrench");
  await page.keyboard.press("Tab");
  await page.keyboard.type("10-60 Nm");

  // Steps, sub-step, warning
  await page.fill('[data-h="0"]', "Fit the die");
  await page.fill('[data-s="0"]', "Tighten the clamps to 25 Nm.");
  await page.setInputFiles('[data-up="step"][data-i="0"]', PHOTO);
  await page.waitForSelector('[data-a=view][data-k=step][data-i="0"]');
  await stepMenu(page, 0, "[data-a=addW]");
  await page.fill(
    '[data-w="0"]:not([data-wj])',
    "Keep hands clear of the press.",
  );
  await stepMenu(page, 0, "[data-a=addSub]");
  await page.fill('[data-ss="0"][data-sj="0"]', "Check the clamp pressure.");
  await page.click("[data-a=addS]");
  await page.fill('[data-s="1"]', "Run one test part.");

  await fillBy(page, "Alex");
  await openMenu(page);
  await page.check("[data-wm]");
  await page.selectOption("[data-ps]", "large");
  await page.selectOption("[data-ps]", "medium");
  assert.deepEqual(
    await page.evaluate(() => S.act.slice(0, 3).map((x) => x.text)),
    [
      "Photo size in PDFs: Large → Medium",
      "Photo size in PDFs: Medium → Large",
      "Watermark on PDFs: on",
    ],
  );
  const { name, bytes } = await download(page, () =>
    menuClick(page, "[data-a=pdf]"),
  );
  const s = pdfText(bytes);
  assert.match(
    name,
    /^Widget A - WA-1 - Rev 1 - \d{4}-\d{2}-\d{2} - DRAFT\.pdf$/,
  );
  assert.ok(s.startsWith("%PDF"));
  for (const t of [
    "Widget A",
    "Safety equipment required",
    "Safety actions required",
    "Lock out the", // "power" is on the next line
    "Hazards",
    "Electrical hazard",
    "Safety glasses",
    "Gloves",
    "Safety shoes",
    "Also required: Cut-resistant sleeves",
    "Tools required",
    "Torque wrench",
    "Fit the die",
    "Keep hands clear of the press.",
    "Check the clamp pressure.",
    "Run one test part.",
  ])
    assert.ok(s.includes(t), `PDF should contain "${t}"`);
  assert.ok(!s.includes("Ear protection"), "unticked PPE is not printed");
  const ref = "Ref " + ACCESS.slice(0, 6).toUpperCase();
  assert.ok(
    !s.includes(ref + "   Page"),
    "footer does not print the reference",
  );
  assert.ok(
    s.includes("/Keywords (" + ref),
    "file properties show the reference",
  );
  assert.ok(
    s.includes("(" + ref + " printed "),
    "hidden text has the reference",
  );
  assert.ok(s.includes("3 Tr"), "hidden text is drawn invisible");
  assert.ok(
    !s.includes("(" + ref.toUpperCase() + ")"),
    "watermark has no reference",
  );
  assert.ok(pageCount(s) >= 1);

  assert.deepEqual(external, [], "no internet requests");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("changes are kept after reloading the page", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page);
  await tickPpe(page, "ear");
  await page.fill('[data-s="0"]', "Saved text");
  await page.waitForTimeout(300);
  await page.reload();
  await page.click("[data-a=tab][data-t=p]");
  await page.click("[data-a=openL]");
  await page.click('.card:has-text("Widget A")');
  assert.equal(await page.inputValue('[data-s="0"]'), "Saved text");
  assert.ok(await page.isChecked('[data-ppe="ear"]'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a step and a sub-step take several photos, each removable, all in the PDF", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page);
  await page.fill('[data-s="0"]', "Fit the die");
  // Two photos at once, then one more.
  await page.setInputFiles('[data-up="step"][data-i="0"]', [PHOTO, PHOTO2]);
  await page.waitForSelector(
    '[data-a=view][data-k=step][data-i="0"][data-n="1"]',
  );
  await page.setInputFiles('[data-up="step"][data-i="0"]', PHOTO);
  await page.waitForSelector(
    '[data-a=view][data-k=step][data-i="0"][data-n="2"]',
  );
  assert.equal(await page.locator(".sph.many .simg").count(), 3);
  // Three is the most: the add button is gone.
  assert.equal(await page.locator('[data-up="step"][data-i="0"]').count(), 0);
  assert.match(await page.textContent(".box"), /3 photos is the most/);
  assert.equal(await page.evaluate(() => P().steps[0].more.length), 2);
  await stepMenu(page, 0, "[data-a=addSub]");
  // Picking four adds only three.
  await page.setInputFiles('[data-up="sub"][data-i="0"][data-j="0"]', [
    PHOTO,
    PHOTO2,
    PHOTO,
    PHOTO2,
  ]);
  await page.waitForSelector(
    '[data-a=view][data-k=sub][data-j="0"][data-n="2"]',
  );
  assert.equal(await page.evaluate(() => P().steps[0].subs[0].more.length), 2);

  const { bytes } = await download(page, () => menuClick(page, "[data-a=pdf]"));
  const imgs = (pdfText(bytes).match(/\/Subtype \/Image/g) || []).length;
  assert.ok(imgs >= 2, `PDF should hold the photos (found ${imgs} images)`);

  // Removing the first photo moves the next one up; Undo brings it back.
  const first = await page.evaluate(() => P().steps[0].img);
  await viewPhoto(page, 0, 0);
  await page.click("#pv [data-a=rmSI]");
  assert.equal(
    await page.locator('[data-a=view][data-k=step][data-i="0"]').count(),
    2,
  );
  assert.notEqual(await page.evaluate(() => P().steps[0].img), first);
  await page.click("#toast [data-undo]");
  assert.equal(await page.evaluate(() => P().steps[0].img), first);
  assert.equal(
    await page.locator('[data-a=view][data-k=step][data-i="0"]').count(),
    3,
  );
  // Down to one photo: the extra list goes away.
  await viewPhoto(page, 0, 2);
  await page.click("#pv [data-a=rmSI]");
  await viewPhoto(page, 0, 1);
  await page.click("#pv [data-a=rmSI]");
  assert.equal(await page.evaluate(() => P().steps[0].more), undefined);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a line can be renamed, and a second line with the same name is not made", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page);
  await page.click("[data-a=openL]"); // back to the line
  page.removeAllListeners("dialog");
  page.once("dialog", (d) => d.accept("Press line"));
  await menuClick(page, "[data-a=renL]");
  assert.equal(await page.textContent("h1"), "Press line");
  await page.click("[data-a=home]");
  // ⋮ → New line: a pop-up with a hint; a name already in use is refused.
  await menuClick(page, "[data-a=addL]");
  assert.match(
    await page.textContent("#ask"),
    /Use the same line name on every computer/,
  );
  await page.fill("#askin", " press  LINE ");
  await page.keyboard.press("Enter");
  assert.equal(
    await page.textContent("#askerr"),
    'There is already a line called "Press line".',
  );
  await page.click('#ask [data-ask="0"]');
  assert.equal(await page.evaluate(() => S.lines.length), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("empty, validation, success and no-results states", async () => {
  const { ctx, page, errors } = await open(APP, { role: "admin" });
  await setupCompany(page);
  await page.click("[data-a=tab][data-t=p]");
  assert.match(await page.textContent(".empty"), /No product lines yet/);
  // An empty name is not added, and says why (the pop-up stays open).
  await page.click("[data-a=addL]");
  await page.click('#ask [data-ask="1"]');
  assert.equal(await page.textContent("#askerr"), "Enter a line name.");
  assert.equal(await page.evaluate(() => S.lines.length), 0);
  await page.fill("#askin", "Line 1");
  await page.click('#ask [data-ask="1"]');
  assert.equal(await page.textContent("h1"), "Line 1", "the new line opens");
  assert.match(
    await page.textContent(".empty"),
    /No products in this line yet/,
  );
  await addNew(page, "addP", "Widget A");
  await fillBy(page, "Alex");
  await download(page, () => menuClick(page, "[data-a=pdf]"));
  await page.waitForSelector("#toast:not([hidden])");
  assert.match(
    await page.textContent("#toast"),
    /PDF saved: Widget A - Rev 1 - \d{4}-\d{2}-\d{2} - DRAFT\.pdf/,
  );
  // Logs filter with no match.
  await page.evaluate(() => {
    T = "log";
    R();
  });
  await page.fill("[data-af]", "zzz-nothing");
  assert.match(await page.textContent(".empty"), /Nothing matches/);
  await page.click("[data-a=afClear]");
  assert.equal(await page.locator(".empty").count(), 0);
  // The ✕ in a search box clears it.
  await page.fill("[data-af]", "zzz");
  await page.click('[data-a=sClear][data-k="af"]');
  assert.equal(await page.inputValue("[data-af]"), "");
  assert.equal(await page.locator(".empty").count(), 0);
  // A product with no steps says how to add one.
  await page.evaluate(() => {
    T = "p";
    V.p = S.lines[0].products[0].id;
    R();
  });
  await stepMenu(page, 0, "[data-a=rmS]");
  assert.match(await page.textContent(".empty"), /No steps yet/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("damaged saved data shows a message instead of a blank page", async () => {
  const { ctx, page } = await open(APP, { role: "admin" });
  await ctx.addInitScript(() => {
    indexedDB.open = () => {
      throw new Error("blocked");
    };
    localStorage.setItem(
      "sp",
      '{"co":{"name":"A","depts":5,"done":true},"lines":7}',
    );
  });
  await page.reload();
  await page.waitForSelector("h1");
  assert.match(await page.textContent("h1"), /Could not open your saved data/);
  assert.match(await page.textContent("#app"), /Nothing was deleted/);
  await ctx.close();
});

test("a product and a machine can be duplicated as separate drafts", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page);
  await page.fill('[data-s="0"]', "Fit the die");
  await page.setInputFiles('[data-up="step"][data-i="0"]', PHOTO);
  await page.waitForSelector('[data-a=view][data-k=step][data-i="0"]');
  await page.evaluate(() => (P().ap = { st: "pending", to: "Approver 1" }));
  await menuClick(page, "[data-a=dupP]");
  assert.match(await page.textContent("#toast"), /Widget A \(copy\)/);
  assert.equal(await page.inputValue("[data-f=name]"), "Widget A (copy)");
  assert.equal(await page.inputValue('[data-s="0"]'), "Fit the die");
  const [a, b] = await page.evaluate(() => S.lines[0].products);
  assert.notEqual(a.id, b.id);
  assert.equal(b.steps[0].img, a.steps[0].img, "photos copied");
  assert.equal(b.ap, undefined, "the copy is a new draft");
  // Editing the copy leaves the original alone; a second copy gets "(copy 2)".
  await page.fill('[data-s="0"]', "Changed");
  assert.equal(
    await page.evaluate(() => S.lines[0].products[0].steps[0].t),
    "Fit the die",
  );
  await page.evaluate(() => {
    V.p = S.lines[0].products[0].id;
    R();
  });
  await menuClick(page, "[data-a=dupP]");
  assert.deepEqual(
    await page.evaluate(() => S.lines[0].products.map((p) => p.name)),
    ["Widget A", "Widget A (copy 2)", "Widget A (copy)"],
  );
  // Machines too.
  await page.evaluate(() => {
    T = "m";
    MID = null;
    V = { l: null, p: null };
    R();
  });
  await addNew(page, "addM", "Press 1");
  await menuClick(page, "[data-a=dupP]");
  assert.deepEqual(await page.evaluate(() => S.machines.map((m) => m.name)), [
    "Press 1",
    "Press 1 (copy)",
  ]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the ⋮ menu holds the page actions and closes when you tap elsewhere", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page);
  assert.equal(
    await page.locator("[data-a=pdf]").count(),
    0,
    "no buttons on the page",
  );
  await page.click('[data-a=menu][data-m="t"]');
  const items = await page
    .locator(".kmenu > button, .kmenu > label")
    .allTextContents();
  assert.deepEqual(items, [
    "Download PDF",
    "Request approval",
    "Import approval file",
    "Duplicate",
    "Pin to Home",
    "Use as template",
    "Export this product",
    "Delete product",
  ]);
  assert.equal(
    await page.getAttribute('[data-a=menu][data-m="t"]', "aria-expanded"),
    "true",
  );
  // Ticking an option inside keeps it open; a tap outside closes it.
  await page.click(".kmenu [data-ps]");
  assert.equal(await page.locator(".kmenu").count(), 1);
  await page.click("[data-f=name]");
  assert.equal(await page.locator(".kmenu").count(), 0);
  // Escape closes it too.
  await page.click('[data-a=menu][data-m="t"]');
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".kmenu").count(), 0);
  // Line page: Rename, Export, Delete.
  await page.click("[data-a=openL]");
  await page.click('[data-a=menu][data-m="t"]');
  assert.deepEqual(await page.locator(".kmenu > button").allTextContents(), [
    "＋ New product",
    "Download all PDFs (ZIP)",
    "Rename line",
    "Export this line",
    "Delete this line",
  ]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("cleaner pages: step menus, photo viewer, folding sections, badge, help, settings, tabs", async () => {
  const { ctx, page, errors } = await open(APP, { role: "admin" });
  await setupCompany(page);
  // Home: no storage or backup sections; they are in Settings.
  assert.equal(await page.locator("#stor").count(), 0);
  assert.equal(
    await page.locator("[data-a=goAp]").count(),
    0,
    "no Approvals card on Home",
  );
  await openMenu(page, "user");
  assert.match(await page.textContent(".kmenu"), /Test User.*Admin/);
  await page.keyboard.press("Escape");
  await settings(page);
  await page.waitForSelector("#stor .m");
  // The user guide is linked from Settings and is in the repo.
  assert.equal(await page.locator('a[href="docs/user-guide.pdf"]').count(), 1);
  assert.ok(fs.statSync(path.join(ROOT, "docs/user-guide.pdf")).size > 100000);
  await page.click("[data-a=goX]");
  assert.equal(await page.locator("[data-a=xExport]").count(), 1);
  await page.click("[data-a=xtab][data-t=im]");
  assert.equal(await page.locator("[data-a=xExport]").count(), 0);
  assert.equal(await page.locator("input[type=file][multiple]").count(), 1);
  await page.click("[data-a=goHome]");
  await newProduct(page);
  // Badge: details only when tapped; ? opens the help.
  assert.equal(await page.locator("#apbox").textContent(), "");
  await page.click("#apbadge");
  assert.match(await page.textContent("#apbox"), /not approved yet/);
  await page.click("[data-a=help]");
  assert.equal(await page.locator('[data-help="item"][open]').count(), 1);
  // Step ⋮: move a step down.
  await page.fill('[data-s="0"]', "First");
  await page.click("[data-a=addS]");
  await page.fill('[data-s="1"]', "Second");
  await stepMenu(page, 0, "[data-a=dn]");
  assert.equal(await page.inputValue('[data-s="0"]'), "Second");
  // Photo viewer opens on tap and closes with Escape.
  await page.setInputFiles('[data-up="step"][data-i="0"]', PHOTO);
  await viewPhoto(page, 0, 0);
  assert.equal(await page.locator("#pv [data-a=mk]").count(), 1);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#pv").count(), 0);
  // These sections start closed; the others start open.
  assert.deepEqual(
    await page.$$eval("[data-sec]:not([open])", (l) =>
      l.map((x) => x.dataset.sec),
    ),
    ["pack", "ppe", "sign"],
  );
  // Safety equipment: the search hides what does not match.
  await openSec(page, "ppe");
  await page.fill("[data-ppq]", "hard hat");
  assert.equal(await page.locator(".pp:visible").count(), 1);
  await page.fill("[data-ppq]", "zzz");
  assert.ok(await page.isVisible("#ppenone"));
  await page.click('[data-sec=ppe] [data-a="sClear"]');
  assert.ok((await page.locator(".pp:visible").count()) > 7);
  // Every sign has its own key and name, and a picture for the PDF.
  assert.deepEqual(
    await page.evaluate(async () => [
      new Set(PPE.map((x) => x.k)).size - PPE.length,
      new Set(PPE.map((x) => x.n)).size - PPE.length,
      (await Promise.all(PPE.map(ppePng))).filter((x) => !x).length,
    ]),
    [0, 0, 0],
  );
  // A hazard suggests signs until they are ticked; "either" pairs need one.
  const hints = () =>
    page.$$eval("[data-a=ppeAdd]", (l) => l.map((x) => x.dataset.k));
  assert.deepEqual(await hints(), []);
  await tickPpe(page, "w_elec");
  assert.deepEqual(await hints(), ["insgloves", "m_lockout"]);
  await page.click("[data-a=ppeAdd][data-k=m_lockout]");
  assert.ok(await page.isChecked("[data-ppe=m_lockout]"));
  assert.deepEqual(await hints(), ["insgloves"]);
  await tickPpe(page, "w_noise");
  assert.deepEqual(await hints(), ["ear", "earplugs", "insgloves"]);
  await tickPpe(page, "earplugs");
  assert.deepEqual(await hints(), ["insgloves"]);
  // Every suggested key is a real sign.
  assert.deepEqual(
    await page.evaluate(() =>
      Object.entries(PPE_HINTS)
        .flatMap(([k, v]) => [k, ...v.flatMap((x) => x.split("|"))])
        .filter((k) => !PPE_BY_KEY[k]),
    ),
    [],
  );
  await page.click("[data-sec=ppe] > summary");
  // A folded section stays folded after a reload.
  await page.click("[data-sec=tools] > summary");
  await page.waitForFunction(() =>
    /"sec":\["pack","sign","ppe","tools"\]/.test(
      localStorage.getItem("sp-view"),
    ),
  ); // saved
  await page.waitForTimeout(300); // and not undone by a late event
  // Read the saved settings again and redraw (a full reload of a file://
  // page can lose very recent localStorage writes in Chromium).
  await page.evaluate(() => {
    SECS = new Set();
    loadView();
    R();
  });
  await page.waitForSelector("[data-sec=tools]");
  assert.equal(await page.locator("[data-sec=tools][open]").count(), 0);
  assert.equal(await page.locator("[data-sec=steps][open]").count(), 1);
  // ⋮ → "＋ New product" opens its page with the cursor in the name. Left
  // with nothing filled in, it is removed again; with a name, it stays.
  await page.click("[data-a=openL]");
  const nProducts = () => page.evaluate(() => L().products.length);
  const before = await nProducts();
  await menuClick(page, "[data-a=addP]");
  assert.equal(await page.textContent("h1"), "New product");
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.f),
    "name",
  );
  await page.click("[data-a=openL]");
  assert.equal(await nProducts(), before, "the empty product is removed");
  await menuClick(page, "[data-a=addP]");
  await page.fill("[data-f=name]", "Widget Z");
  await page.click("[data-a=openL]");
  assert.equal(await nProducts(), before + 1);
  assert.ok(
    await page.evaluate(() =>
      S.act.some((x) => /Created product "Widget Z"/.test(x.text)),
    ),
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("settings table, photo order, duplicate to a line, merge lines, check before printing, PDFs of a line", async () => {
  const { Zip } = require("../../js/zip.js");
  const { ctx, page, errors } = await open();
  const dialogs = [];
  page.on("dialog", (d) => dialogs.push(d.message()));
  await setupCompany(page);
  await newProduct(page);
  // Notes, and a table with its own heading, columns and rows.
  await page.fill("[data-f=note]", "Handle with care");
  const cell = (i, j) => `[data-tb="r"][data-i="${i}"][data-j="${j}"]`;
  await page.click("[data-a=addTbl]");
  await page.fill('[data-tb="h"]', "Press data");
  await page.fill('[data-tb="c"][data-j="0"]', "Parameter");
  await page.click("[data-a=addCol]");
  await page.fill('[data-tb="c"][data-j="2"]', "Shift B");
  await page.fill(cell(0, 0), "Mould temperature");
  await page.fill(cell(0, 2), "220");
  await page.click('[data-a=rmCol][data-j="1"]');
  assert.equal(await page.inputValue(cell(0, 1)), "220");
  await page.press(cell(0, 1), "Enter");
  await page.keyboard.type("Second");
  await page.keyboard.press("Enter"); // last row: adds one
  assert.equal(await page.locator(".tb tbody tr").count(), 3);
  await page.click('[data-a=rmRow][data-i="2"]');
  assert.match(await page.textContent('[data-sec="tbl"] summary'), /2 rows/);
  // Photo order: move the second photo to the front.
  await page.setInputFiles('[data-up="step"][data-i="0"]', [PHOTO, PHOTO2]);
  await page.waitForSelector('[data-a=view][data-n="1"]');
  const [p1, p2] = await page.evaluate(() => [
    P().steps[0].img,
    P().steps[0].more[0],
  ]);
  await viewPhoto(page, 0, 1);
  await page.click("#pv [data-a=phMv][data-d='-1']");
  assert.deepEqual(
    await page.evaluate(() => [P().steps[0].img, P().steps[0].more[0]]),
    [p2, p1],
  );
  assert.equal(
    await page.locator("#pv [data-a=phMv][data-d='1']").count(),
    1,
    "viewer follows the photo",
  );
  await page.keyboard.press("Escape");
  // Check before printing: empty step text, no tools, no product photo.
  await fillBy(page, "Alex");
  const { bytes } = await download(page, () => menuClick(page, "[data-a=pdf]"));
  assert.match(
    await page.evaluate(() => ASKED.pop()),
    /look missing[\s\S]*There is no product photo[\s\S]*Step 1 has no text/,
  );
  const s = pdfText(bytes);
  assert.ok(
    s.includes("Handle with care") &&
      s.includes("Press data") &&
      s.includes("Shift B") &&
      s.includes("Second") &&
      s.includes("Mould temperature") &&
      s.includes("220"),
  );
  // A second line; duplicate the product into it (same name there).
  await page.click("[data-a=openL]");
  await page.click("[data-a=home]");
  await addNew(page, "addL", "Line 2");
  await page.click("[data-a=home]");
  await page.click("[data-a=openL] >> text=Line 1");
  await page.click("[data-a=openP]");
  await menuClick(page, "[data-a=pickLine][data-k=dup]");
  await page.click(".kmenu [data-a=dupP] >> text=Line 2");
  assert.match(await page.textContent(".hrow + *, #app"), /Line 2/);
  assert.deepEqual(
    await page.evaluate(() =>
      S.lines.map((l) => [l.name, l.products.map((p) => p.name)]),
    ),
    [
      ["Line 1", ["Widget A"]],
      ["Line 2", ["Widget A"]],
    ],
  );
  // Merge Line 2 into Line 1: the clash gets the old line's name.
  await page.click("[data-a=openL]");
  await menuClick(page, "[data-a=pickLine][data-k=merge]");
  await page.click(".kmenu [data-a=mergeL] >> text=Line 1");
  assert.deepEqual(
    await page.evaluate(() =>
      S.lines.map((l) => [l.name, l.products.map((p) => p.name)]),
    ),
    [["Line 1", ["Widget A", "Widget A (Line 2)"]]],
  );
  assert.match(await page.textContent("#toast"), /merged into "Line 1"/);
  // All PDFs of the line in one .zip.
  const zip = await download(page, () => menuClick(page, "[data-a=pdfLine]"));
  const today = await page.evaluate(() => dateStamp());
  assert.match(zip.name, /^Line 1 - PDFs - .*\.zip$/);
  const names = [
    ...(
      await Zip.read(
        zip.bytes.buffer.slice(
          zip.bytes.byteOffset,
          zip.bytes.byteOffset + zip.bytes.length,
        ),
      )
    ).keys(),
  ].sort();
  assert.deepEqual(
    names,
    [
      `Widget A (Line 2) - Rev 1 - ${today} - DRAFT.pdf`,
      `Widget A - Rev 1 - ${today} - DRAFT.pdf`,
    ].sort(),
  );
  assert.equal(
    await page.evaluate(() => S.log.length),
    3,
    "each PDF is in the print log",
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("steps can be reordered by drag and drop", async () => {
  const { ctx, page, errors } = await open();
  await page.setViewportSize({ width: 1200, height: 3000 }); // all steps on screen
  await setupCompany(page);
  await newProduct(page);
  await page.fill('[data-s="0"]', "A");
  for (const [i, t] of [
    [1, "B"],
    [2, "C"],
  ]) {
    await page.click("[data-a=addS]");
    await page.fill(`[data-s="${i}"]`, t);
  }
  const texts = () => page.evaluate(() => P().steps.map((s) => s.t));
  // Step C onto the top half of step A: C, A, B.
  await page.dragAndDrop('[data-drag="2"]', '[data-box="0"]', {
    targetPosition: { x: 40, y: 8 },
  });
  assert.deepEqual(await texts(), ["C", "A", "B"]);
  assert.match(await page.textContent("#toast"), /Step 3 moved to position 1/);
  // Step 1 (C) onto the bottom half of the last step: A, B, C.
  const h = (await page.locator('[data-box="2"]').boundingBox()).height;
  await page.dragAndDrop('[data-drag="0"]', '[data-box="2"]', {
    targetPosition: { x: 40, y: h - 8 },
  });
  assert.deepEqual(await texts(), ["A", "B", "C"]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("theme choice, app-styled questions and keyboard shortcuts", async () => {
  const { ctx, page, errors } = await open(APP, { role: "admin" });
  await setupCompany(page);
  // Top bar: the company name (no logo yet); Settings → About: the version.
  assert.equal((await page.textContent(".ubt")).trim(), "ACME Ltd");
  // Theme: Dark is kept after a reload of the settings.
  await settings(page);
  const ver = await page.evaluate(() => APP_VERSION);
  assert.match(
    await page.textContent("#app"),
    new RegExp(`Version ${ver.replace(/\./g, "\\.")}`),
  );
  await page.check('input[name="theme"][value="dark"]');
  assert.equal(await page.getAttribute("html", "data-theme"), "dark");
  await page.evaluate(() => {
    THEME = "auto";
    loadView();
  });
  assert.equal(await page.getAttribute("html", "data-theme"), "dark");
  await page.check('input[name="theme"][value="auto"]');
  assert.equal(await page.getAttribute("html", "data-theme"), null);
  await page.click("[data-a=goHome]");
  await newProduct(page);
  // Question box: Cancel (and Esc) keep the product; the red button deletes.
  await page.evaluate(() => (ASK_MANUAL = true));
  await menuClick(page, "[data-a=delP]");
  await page.waitForSelector("#ask");
  assert.match(await page.textContent("#ask"), /Delete this product\?/);
  assert.equal(
    await page.getAttribute('#ask [data-ask="1"]', "class"),
    "b dng",
  );
  await page.click('#ask [data-ask="0"]');
  assert.equal(await page.locator("#ask").count(), 0);
  await menuClick(page, "[data-a=delP]");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#ask").count(), 0);
  assert.equal(await page.evaluate(() => S.lines[0].products.length), 1);
  await page.evaluate(() => (ASK_MANUAL = false));
  // Shortcuts: Ctrl+Enter adds a step after the one being edited.
  await page.fill('[data-s="0"]', "First");
  await page.click('[data-s="0"]');
  await page.keyboard.press("Control+Enter");
  assert.equal(await page.evaluate(() => P().steps.length), 2);
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.h),
    "1",
  );
  await page.keyboard.press("Control+s");
  assert.match(
    await page.textContent("#toast"),
    /saves your work automatically/,
  );
  await fillBy(page, "Alex");
  const { name } = await download(page, () => page.keyboard.press("Control+p"));
  assert.match(name, /^Widget A - Rev 1 - .* - DRAFT\.pdf$/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("lines, products and machines sort by name or in a manual order (⋮ menu, drag)", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await page.click("[data-a=tab][data-t=p]");
  for (const n of ["Line 10", "Line 2", "Line 1"]) {
    await addNew(page, "addL", n);
    await page.click("[data-a=home]");
  }
  const names = (sel = ".card[data-a=openL] b, .ordcard b") =>
    page.$$eval(sel, (b) => b.map((x) => x.firstChild.textContent.trim()));
  assert.deepEqual(await names(), ["Line 10", "Line 2", "Line 1"]);
  // "＋ New line" is only in the ⋮ menu once there are lines.
  assert.equal(await page.locator("[data-a=addL]").count(), 0);
  // ⋮ → Name A–Z: numbers in order; the saved (manual) order is kept.
  await menuClick(page, '[data-a=sortSet][data-v="az"]');
  assert.deepEqual(await names(), ["Line 1", "Line 2", "Line 10"]);
  assert.deepEqual(await page.evaluate(() => S.lines.map((l) => l.name)), [
    "Line 10",
    "Line 2",
    "Line 1",
  ]);
  // ⋮ → Edit order: switches to Manual; drag "Line 1" to the top.
  await menuClick(page, "[data-a=ordEdit]");
  assert.equal(await page.evaluate(() => SORT.l), "man");
  assert.equal(await page.locator(".card[data-a=openL]").count(), 0);
  const handle = page.locator('.ordcard:has(b:text-is("Line 1")) [data-odrag]');
  const top = await page.locator(".ordcard").first().boundingBox();
  const h = await handle.boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x + h.width / 2, top.y + 5, { steps: 8 });
  await page.mouse.up();
  assert.deepEqual(await names(), ["Line 1", "Line 10", "Line 2"]);
  assert.deepEqual(await page.evaluate(() => S.lines.map((l) => l.name)), [
    "Line 1",
    "Line 10",
    "Line 2",
  ]);
  // The arrow buttons also move (keyboard and screen readers).
  await page.click(
    '.ordcard:has(b:text-is("Line 2")) [data-a=ordMv][data-d="-1"]',
  );
  assert.deepEqual(await names(), ["Line 1", "Line 2", "Line 10"]);
  // ＋ New line ends Edit order.
  await menuClick(page, "[data-a=addL]");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".ordcard").count(), 0);
  // The choice is kept in this browser, per list. (Read back with loadView:
  // Chromium can drop file:// localStorage on a reload in tests.)
  await page.evaluate(() => {
    SORT.l = "az";
    loadView();
  });
  assert.deepEqual(await page.evaluate(() => SORT), {
    l: "man",
    p: "man",
    m: "man",
  });
  // Products in a line: Edit order ends when you leave the list.
  await page.click('.card:has(b:text-is("Line 2"))');
  for (const n of ["B", "A"]) {
    await addNew(page, "addP", n);
    await page.click("[data-a=openL]");
  }
  await menuClick(page, "[data-a=ordEdit]");
  await page.click('.ordcard:has(b:text-is("A")) [data-a=ordMv][data-d="-1"]');
  assert.deepEqual(await names(".ordcard b"), ["A", "B"]);
  await page.click("[data-a=home]");
  await page.click('.card:has(b:text-is("Line 2"))');
  assert.equal(await page.locator(".ordcard").count(), 0);
  assert.deepEqual(await names(".card[data-a=openP] b"), ["A", "B"]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("templates, recently opened on Home, and lists in the chosen order", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page, "Widget A");
  await tickPpe(page, "ear");
  await page.fill('[data-s="0"]', "Clamp the mould.");
  // ⋮ → Use as template: a Template badge on its card.
  await menuClick(page, "[data-a=tplSet]");
  await page.click("[data-a=openL]");
  assert.match(
    await page.textContent('.card:has-text("Widget A")'),
    /Template/,
  );
  // ⋮ → New from template…: a copy with everything but the name.
  await menuClick(page, '[data-a=pickLine][data-k="tpl"]');
  await page.click(".kmenu [data-a=addTpl]");
  assert.equal(await page.inputValue("[data-f=name]"), "");
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.f),
    "name",
  );
  assert.equal(await page.inputValue('[data-s="0"]'), "Clamp the mould.");
  assert.ok(await page.isChecked('[data-ppe="ear"]'));
  assert.equal(await page.evaluate(() => !!P().tpl), false);
  // Left exactly as copied, it is removed again; with a name it stays.
  await page.click("[data-a=openL]");
  assert.equal(await page.evaluate(() => L().products.length), 1);
  await menuClick(page, '[data-a=pickLine][data-k="tpl"]');
  await page.click(".kmenu [data-a=addTpl]");
  await page.fill("[data-f=name]", "Bracket 10");
  await page.click("[data-a=openL]");
  assert.equal(await page.evaluate(() => L().products.length), 2);
  // ⋮ → Name A–Z also orders the Export & import tree.
  await menuClick(page, '[data-a=sortSet][data-v="az"]');
  await page.evaluate(() => {
    T = "x";
    R();
  });
  const tree = await page.textContent(".tree");
  assert.ok(tree.indexOf("Bracket 10") < tree.indexOf("Widget A"));
  // Home: recently opened, newest first; opens on a tap.
  await page.click("[data-a=goHome]");
  assert.deepEqual(
    await page.$$eval(".rec b", (b) => b.map((x) => x.textContent)),
    ["Bracket 10", "Widget A"],
  );
  await page.click('.rec:has-text("Widget A")');
  assert.equal(await page.inputValue("[data-f=name]"), "Widget A");
  // Pin to Home: shown under "Pinned", not again under Recently opened.
  await menuClick(page, "[data-a=pinSet]");
  await page.click("[data-a=goHome]");
  const recNames = (sel) =>
    page.$$eval(sel, (b) => b.map((x) => x.textContent));
  assert.deepEqual(await recNames(".recs:first-of-type .rec b"), ["Widget A"]);
  assert.deepEqual(await recNames(".rec b"), ["Widget A", "Bracket 10"]);
  // Show all: more than 5 recently opened.
  await page.evaluate(() => {
    for (let i = 0; i < 6; i++)
      S.machines.push({ id: "mx" + i, name: "Press " + i, steps: [] });
    RECENT = [...S.machines.map((m) => "m:" + m.id), ...RECENT];
    R();
  });
  assert.equal(await page.locator(".rec").count(), 6); // 1 pinned + 5
  await page.click("[data-a=recAll]");
  assert.equal(await page.locator(".rec").count(), 8); // 1 pinned + 7
  // Clear: the recently opened list goes, the pinned one stays.
  await page.click("[data-a=recClear]");
  assert.deepEqual(await recNames(".rec b"), ["Widget A"]);
  await page.click('.rec:has-text("Widget A")');
  await menuClick(page, "[data-a=pinSet]"); // unpin
  assert.deepEqual(await page.evaluate(() => PINS), []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Settings: overview by approval status, changelog and What's new", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page);
  // No What's new box on the first visit.
  assert.deepEqual(await page.evaluate(() => window.ASKED), []);
  await page.evaluate(() => {
    const it = (id, ap) => ({ id, name: id, steps: [], ...(ap && { ap }) });
    S.lines[0].products.push(
      it("B", { st: "approved" }),
      it("C", { st: "pending" }),
      it("D", { st: "approved", chg: true }),
    );
    S.machines.push(it("M1", { st: "rejected" }));
    S.co.depts.push({ id: "d2", name: "Assembly" });
    S.lines[0].products[1].dept = "d2";
  });
  await settings(page);
  const rows = (n) =>
    page
      .locator(".dash")
      .nth(n)
      .locator("tbody tr")
      .evaluateAll((tr) =>
        tr.map((r) => [...r.cells].map((c) => c.textContent)),
      );
  assert.deepEqual(await rows(0), [
    ["Line 1", "1", "1", "0", "2", "4"],
    ["Machines", "0", "0", "1", "0", "1"],
    ["All", "1", "1", "1", "2", "5"],
  ]);
  assert.deepEqual(await rows(1), [
    ["Press Shop", "0", "1", "1", "2", "4"],
    ["Assembly", "1", "0", "0", "0", "1"],
  ]);
  // The newest version's changes under the version, and only those.
  const [newest, older] = await page.evaluate(() => [CHANGES[0], CHANGES[1]]);
  const log = await page.textContent(".chlog");
  assert.ok(log.includes(newest.items[0]));
  assert.ok(!log.includes(older.items[0]));
  assert.match(await page.getAttribute(".chlog a", "href"), /\/CHANGELOG\.md$/);
  // After an update: the newest version's changes, once.
  await page.evaluate(() => {
    localStorage.setItem("sp-seen", "1.11.0");
    whatsNew();
    whatsNew();
  });
  const asked = await page.evaluate(() => window.ASKED);
  assert.equal(asked.length, 1);
  assert.ok(asked[0].includes(newest.items[0]));
  assert.ok(!asked[0].includes(older.items[0]));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("removing a step can be undone", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page);
  await page.fill('[data-s="0"]', "First");
  await page.click("[data-a=addS]");
  await page.fill('[data-s="1"]', "Second");
  await stepMenu(page, 0, "[data-a=rmS]");
  assert.equal(await page.locator("[data-s]").count(), 1);
  assert.match(await page.textContent("#toast"), /Step 1 deleted/);
  await page.click("#toast [data-undo]");
  assert.equal(await page.locator("[data-s]").count(), 2);
  assert.equal(await page.inputValue('[data-s="0"]'), "First");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("home search finds a product", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page, "Gearbox housing");
  await page.click("[data-a=openL]");
  await page.click("[data-a=home]");
  await page.click("[data-a=goHome]");
  await page.fill("[data-hs]", "gearbox");
  await page.press("[data-hs]", "Enter");
  assert.equal(await page.inputValue("[data-f=name]"), "Gearbox housing");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a machine prints to PDF", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await page.click("[data-a=tab][data-t=m]");
  await addNew(page, "addM", "Press 3");
  await tickPpe(page, "helmet");
  await page.fill('[data-s="0"]', "Switch off the main power.");
  await fillBy(page, "Alex");
  const { bytes } = await download(page, () => menuClick(page, "[data-a=pdf]"));
  const s = pdfText(bytes);
  for (const t of [
    "Press 3",
    "Machine",
    "Hard hat",
    "Switch off the main power.",
  ])
    assert.ok(s.includes(t), `PDF should contain "${t}"`);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a full backup exports and imports into another browser, with photos and PPE", async () => {
  const a = await open();
  await setupCompany(a.page);
  await newProduct(a.page);
  await tickPpe(a.page, "mask");
  await a.page.setInputFiles('[data-up="step"][data-i="0"]', PHOTO);
  await a.page.waitForSelector('[data-a=view][data-k=step][data-i="0"]');
  await a.page.click("[data-a=openL]");
  await a.page.click("[data-a=home]");
  await a.page.click("[data-a=goHome]");
  await settings(a.page, "[data-a=goX]");
  const zip = await download(a.page, () => a.page.click("[data-a=xExport]"));
  assert.match(zip.name, /^setup-procedures-backup-\d{4}-\d{2}-\d{2}\.zip$/);
  const zipFile = path.join(
    fs.mkdtempSync(path.join(require("os").tmpdir(), "sp-")),
    zip.name,
  );
  fs.writeFileSync(zipFile, zip.bytes);

  const b = await open(APP, { width: 375 });
  await b.page.setInputFiles("[data-imp]", zipFile);
  await b.page.click("[data-a=iDo]");
  await b.page.waitForSelector(".ok");
  const item = await b.page.evaluate(() => {
    const p = S.lines[0].products[0];
    return {
      name: p.name,
      ppe: p.ppe,
      photo: p.steps[0].img.slice(0, 15),
      co: S.co.name,
    };
  });
  assert.deepEqual(item, {
    name: "Widget A",
    ppe: ["mask"],
    photo: "data:image/jpeg",
    co: "ACME Ltd",
  });
  assert.deepEqual(a.errors, []);
  assert.deepEqual(b.errors, []);
  await a.ctx.close();
  await b.ctx.close();
});

// Serve the app on a local web address. `files` replaces files by path, for
// example { "/js/access.js": "const ACCESS_CODES = [];" }, and can be changed
// while the server runs.
async function serve(files = {}) {
  const types = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".webmanifest": "application/manifest+json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
  };
  const site = {};
  const server = http.createServer(async (req, res) => {
    // site.delay: answer slowly, like a slow network.
    if (site.delay) await new Promise((r) => setTimeout(r, site.delay).unref());
    const rel = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (files[rel] !== undefined) {
      res.writeHead(200, {
        "content-type": "text/javascript",
        "cache-control": "no-store",
      });
      res.end(files[rel]);
      return;
    }
    const file = path.join(ROOT, rel.endsWith("/") ? rel + "index.html" : rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "content-type": types[path.extname(file)] || "application/octet-stream",
    });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return Object.assign(site, {
    url: `http://127.0.0.1:${server.address().port}/`,
    files,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  });
}

test("without a code only the access code screen shows", async () => {
  const { ctx, page, errors } = await open(APP, { access: false });
  assert.ok(await page.isVisible("#lockCode"));
  assert.doesNotMatch(await page.textContent("#app"), /Welcome/);
  await page.fill("#lockCode", "WRONG-CODE");
  await page.click("#lock button");
  await page.waitForSelector("#lockErr:not(:empty)");
  assert.ok(await page.isVisible("#lockCode"));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a correct code opens the app, is remembered, and stops working when removed", async () => {
  const list = (codes) =>
    `const ACCESS_CODES = [${codes.map((c) => `["t", "${codeHash(c)}"]`).join(",")}];`;
  const site = await serve({
    "/js/access.js": list(["TEST-CODE-1", "OTHER-CODE-2"]),
  });
  try {
    const { ctx, page, errors } = await open(site.url, { access: false });
    await enterCode(page, "test code 1"); // case, spaces and dashes don't matter
    await page.waitForSelector("[data-co=name]");
    assert.match(await page.textContent("h1"), /Welcome/);
    await page.reload();
    await page.waitForSelector("[data-co=name]"); // remembered
    site.files["/js/access.js"] = list(["OTHER-CODE-2"]);
    await page.reload();
    await page.waitForSelector("#lockCode");
    assert.match(await page.textContent("#lock"), /no longer works/);
    await enterCode(page, "OTHER-CODE-2");
    await page.waitForSelector("[data-co=name]");
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    site.close();
  }
});

// Served from a web address, the app installs a service worker and then
// opens and makes PDFs with no network at all.
test("from a web address the app works offline after the first visit", async () => {
  const site = await serve(),
    url = site.url;
  try {
    const { ctx, page, errors } = await open(url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // now controlled by the service worker
    assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller));
    await ctx.setOffline(true);
    await page.reload();
    assert.match(await page.textContent("h1"), /Welcome/);
    await setupCompany(page);
    await newProduct(page);
    await tickPpe(page, "vest");
    await fillBy(page, "Alex");
    const { bytes } = await download(page, () =>
      menuClick(page, "[data-a=pdf]"),
    );
    assert.ok(pdfText(bytes).includes("Hi-vis vest"));
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    site.close();
  }
});

test("Settings offers Install app when the browser can install it", async () => {
  const site = await serve();
  try {
    const { ctx, page, errors } = await open(site.url);
    await setupCompany(page);
    await settings(page);
    assert.doesNotMatch(await page.textContent("#app"), /Installed\./);
    assert.equal(await page.$("[data-a=install]"), null);
    // Fake the browser's install offer; the person accepts it.
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt", { cancelable: true });
      e.prompt = () => (window.PROMPTED = true);
      e.userChoice = Promise.resolve({ outcome: "accepted" });
      dispatchEvent(e);
    });
    await page.click("[data-a=install]");
    await page.waitForFunction(() => window.PROMPTED && !INSTALL_EV);
    await page.waitForSelector("[data-a=install]", { state: "detached" });
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    site.close();
  }
});

test("on a slow network the app opens from the stored copy within seconds", async () => {
  const site = await serve();
  try {
    const { ctx, page, errors } = await open(site.url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    site.delay = 30000; // every file now takes 30 seconds
    const t0 = Date.now();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1", { timeout: 15000 });
    assert.match(await page.textContent("h1"), /Welcome/);
    assert.ok(Date.now() - t0 < 15000, `opened in ${Date.now() - t0} ms`);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    site.close();
  }
});

test("a photo can be marked up with an arrow, a circle and numbers, and undone", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page);
  await page.setInputFiles('[data-up="step"][data-i="0"]', PHOTO);
  await page.waitForSelector('[data-a=view][data-k="step"]');
  const before = await page.evaluate(() => P().steps[0].img);
  await viewPhoto(page, 0, 0);
  await page.click('#pv [data-a="mk"][data-k="step"]');
  await page.waitForSelector("#mkc");
  const box = await page.locator("#mkc").boundingBox();
  const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];
  // arrow
  await page.mouse.move(...at(0.2, 0.2));
  await page.mouse.down();
  await page.mouse.move(...at(0.5, 0.5), { steps: 5 });
  await page.mouse.up();
  // circle in yellow
  await page.click('[data-mkt="circle"]');
  await page.click('[data-mkc="yellow"]');
  await page.mouse.move(...at(0.6, 0.6));
  await page.mouse.down();
  await page.mouse.move(...at(0.9, 0.9), { steps: 5 });
  await page.mouse.up();
  // two numbers, then remove the last one
  await page.click('[data-mkt="num"]');
  await page.mouse.click(...at(0.1, 0.8));
  await page.mouse.click(...at(0.3, 0.8));
  await page.click('[data-mkx="undo"]');
  assert.deepEqual(
    await page.evaluate(() =>
      MK.shapes.map((s) => s.t + (s.n || "") + ":" + s.c),
    ),
    ["arrow:red", "circle:yellow", "num1:yellow"],
  );
  await page.click('[data-mkx="save"]');
  await page.waitForSelector("#mk", { state: "detached" });
  const after = await page.evaluate(() => P().steps[0].img);
  assert.ok(after.startsWith("data:image/jpeg") && after != before);
  assert.match(await page.textContent("#toast"), /Photo marked up in step 1/);
  await page.click("#toast [data-undo]");
  assert.equal(await page.evaluate(() => P().steps[0].img), before);

  // Cancel leaves the photo as it was; gallery photos have the button too.
  await page.setInputFiles('[data-up="prod"]', PHOTO);
  await page.click('.th [data-a="mk"][data-k="prod"]');
  await page.waitForSelector("#mkc");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#mk", { state: "detached" });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("each PDF is listed in the print log, which filters and downloads as CSV", async () => {
  const { ctx, page, errors } = await open(APP, { role: "admin" });
  await setupCompany(page);
  await newProduct(page);
  await page.fill("[data-f=code]", "WA-1");
  await fillBy(page, "Alex");
  await download(page, () => menuClick(page, "[data-a=pdf]"));
  await page.fill("[data-f=rev]", "2");
  await download(page, () => menuClick(page, "[data-a=pdf]"));
  await page.click("[data-a=openL]");
  await page.click("[data-a=home]");
  await page.click("[data-a=goHome]");
  await settings(page);
  assert.match(await page.textContent("#app"), /the print log \(2 PDFs\)/);
  await page.click("[data-a=goLog]");
  await page.click("[data-a=ltab][data-t=print]");
  const rows = await page.$$eval(".log tbody tr", (r) =>
    r.map((x) =>
      [...x.cells].map((c) => c.innerText.replace(/\s+/g, " ").trim()),
    ),
  );
  assert.equal(rows.length, 2);
  const ref = "Ref " + ADMIN.slice(0, 6).toUpperCase();
  assert.deepEqual(rows[0].slice(1), [
    "Widget A Product · Line 1",
    "WA-1",
    "2",
    "Draft",
    "Press Shop",
    "Test User · Admin 1 · " + ref,
    "1",
  ]);
  assert.equal(rows[1][3], "1");
  await page.fill("[data-lf]", "nothing like this");
  assert.equal(await page.locator(".log tbody tr").count(), 0);
  await page.fill("[data-lf]", "");
  const csv = await download(page, () => page.click("[data-a=logCsv]"));
  const text = csv.bytes.toString("utf8");
  assert.match(csv.name, /^print-log-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.match(text, /"Date and time","Type","Name"/);
  assert.match(
    text,
    /"Product","Widget A","WA-1","2","Draft","Line 1","Press Shop","Test User","Admin 1"/,
  );
  await page.click("[data-a=logClear]");
  assert.match(await page.textContent("#app"), /No PDFs made yet/);
  await page.click("#toast [data-undo]");
  assert.equal(await page.locator(".log tbody tr").count(), 2);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Approvals use a test approver whose code is known (served in place of js/approvers.js).
const stubMail = (page) =>
  page.evaluate(() => {
    window.MAILS = [];
    window.openMail = (to, subject, body) => {
      APMAIL = { to, subject, body };
      MAILS.push({ to, subject, body });
    };
  });
const saveTo = (dl) => {
  const f = path.join(
    fs.mkdtempSync(path.join(require("os").tmpdir(), "sp-")),
    dl.name,
  );
  fs.writeFileSync(f, dl.bytes);
  return f;
};

test("approval: request by email, sign with the approver code, import, and draft again after a change", async () => {
  const CODE = "TEST-APPR-0001-CODE";
  const { pub } = await apKeys(CODE);
  const site = await serve({
    "/js/approvers.js": `const APPROVERS = [["Test Approver", "${pub}"]];`,
  });
  try {
    // Author: a draft prints with DRAFT.
    const A = await open(site.url);
    await setupCompany(A.page);
    await newProduct(A.page);
    await A.page.fill('[data-s="0"]', "Tighten the clamps.");
    await fillBy(A.page, "Alex");
    await A.page.waitForSelector("#apbadge .badge.dr");
    let s = pdfText(
      (await download(A.page, () => menuClick(A.page, "[data-a=pdf]"))).bytes,
    );
    assert.ok(s.includes("(DRAFT)") && s.includes("Not approved: draft"));
    // The DRAFT mark can be small (in the header) or left out; the PDF still
    // says it is not approved, and the print log records the choice.
    const draftPdf = async (v) => {
      await openMenu(A.page);
      await A.page.selectOption("[data-dm]", v);
      return pdfText(
        (await download(A.page, () => menuClick(A.page, "[data-a=pdf]"))).bytes,
      );
    };
    s = await draftPdf("small");
    assert.ok(s.includes("(DRAFT)") && s.includes("Not approved: draft"));
    s = await draftPdf("none");
    assert.ok(!s.includes("(DRAFT)") && s.includes("Not approved: draft"));
    assert.deepEqual(
      await A.page.evaluate(() => S.log.slice(0, 3).map((e) => e.status)),
      ["Draft (no mark)", "Draft (small mark)", "Draft"],
    );
    // The print log search also finds the status.
    assert.equal(
      await A.page.evaluate(() => ((LF = "no mark"), logShown().length)),
      1,
    );
    await A.page.evaluate(() => (LF = ""));
    // Status buttons above the print log.
    assert.deepEqual(
      await A.page.evaluate(() =>
        ["ok", "dr", "nm", ""].map((k) => ((LST = k), logShown().length)),
      ),
      [0, 3, 1, 3],
    );
    assert.match(
      await A.page.evaluate(() => LogV()),
      /data-a="lst" data-t="nm"/,
    );
    // Changing the DRAFT mark is in the activity log.
    assert.deepEqual(
      await A.page.evaluate(() =>
        S.act.filter((x) => /DRAFT mark/.test(x.text)).map((x) => x.text),
      ),
      [
        "DRAFT mark on PDFs: Small, in the header → None",
        "DRAFT mark on PDFs: Large, across the page → Small, in the header",
      ],
    );
    await draftPdf("big");

    // Request approval: a .zip is saved and an email opened.
    await stubMail(A.page);
    await menuClick(A.page, "[data-a=apReq]");
    await A.page.selectOption('[data-ap="to"]', "Test Approver");
    await A.page.fill('[data-ap="tomail"]', "boss@example.com");
    await A.page.fill('[data-ap="mymail"]', "alex@example.com");
    const req = await download(A.page, () => A.page.click("[data-a=apSend]"));
    assert.equal(req.name, "Approval request - Widget A - rev 1.zip");
    const mail = (await A.page.evaluate(() => MAILS))[0];
    assert.equal(mail.to, "boss@example.com");
    assert.equal(mail.subject, "Approval request: Widget A rev 1");
    assert.match(
      await A.page.textContent("#apbox"),
      /Waiting for approval.*Test Approver/,
    );
    assert.match(await A.page.textContent(".card, #app"), /Widget A/);
    // Home shows a one-line note that opens Approvals (back link returns Home).
    await A.page.click("[data-a=goHome]");
    assert.match(await A.page.textContent(".bkbar"), /1 waiting/);
    await A.page.click(".bkbar [data-a=goAp]");
    assert.match(await A.page.textContent("h1"), /Approvals/);
    await A.page.click("[data-a=goHome]");
    // Settings also opens it, and its back link returns to Settings.
    await settings(A.page, "[data-a=goAp]");
    await A.page.click("button.lk[data-a=goSet]");
    assert.match(await A.page.textContent("h1"), /Settings/);
    await A.page.evaluate(() => {
      T = "p";
      V = { l: S.lines[0].id, p: S.lines[0].products[0].id };
      R();
    });

    // Approver: opens the request, reviews, signs.
    // Approver: logs in with the approver code and lands on Approvals.
    const B = await open(site.url, { access: false });
    await enterCode(B.page, CODE.toLowerCase(), "Sam Lee");
    await B.page.waitForSelector("[data-apreq]", { state: "attached" });
    await stubMail(B.page);
    await B.page.setInputFiles("[data-apreq]", saveTo(req));
    await B.page.waitForSelector(".apform h3");
    assert.match(
      await B.page.textContent(".apform"),
      /Requested by Test User \(alex@example.com\)/,
    );
    const rv = await download(B.page, () => B.page.click("[data-a=apPdf]"));
    assert.ok(rv.name.startsWith("REVIEW - Widget A - Rev 1 - "), rv.name);
    assert.ok(pdfText(rv.bytes).includes("FOR REVIEW"));
    // Signed with the login code: no code box. The name is required.
    assert.equal(await B.page.locator("#apcode").count(), 0);
    assert.equal(
      await B.page.inputValue("[data-apn]"),
      "Sam Lee",
      "name from the login",
    );

    // Rejecting needs a comment; the author sees it.
    await B.page.check('input[name="apdec"][value="rejected"]');
    await B.page.click("[data-a=apSign]");
    await B.page.waitForSelector("p.err");
    assert.match(await B.page.textContent("p.err"), /Say what must change/);
    await B.page.fill("[data-apc]", "Add the torque for the second clamp.");
    const no = await download(B.page, () => B.page.click("[data-a=apSign]"));
    assert.equal(no.name, "Approval - Widget A - rev 1 - rejected.json");
    assert.equal(
      (await B.page.evaluate(() => MAILS))[0].to,
      "alex@example.com",
    );
    await openMenu(A.page);
    await A.page.setInputFiles("[data-apfile]", saveTo(no));
    await A.page.waitForSelector("#apbadge .badge.no");
    assert.match(
      await A.page.textContent("#apbox"),
      /Add the torque for the second clamp/,
    );

    // After a reload the approver is still logged in, but must type the code
    // again to sign (it is never stored); another code is refused.
    await B.page.reload();
    await stubMail(B.page);
    await B.page.setInputFiles("[data-apreq]", saveTo(req));
    await B.page.waitForSelector("[data-a=apSign]");
    assert.equal(await B.page.inputValue("[data-apn]"), "Sam Lee");
    await B.page.fill("[data-apc]", "Looks good.");
    await B.page.fill("#apcode", "WRONG-CODE-1234");
    await B.page.click("[data-a=apSign]");
    await B.page.waitForSelector("p.err");
    assert.match(
      await B.page.textContent("p.err"),
      /not the approver code you logged in with/,
    );
    await B.page.fill("[data-apc]", "Looks good.");
    await B.page.fill("#apcode", CODE);
    const ok = await download(B.page, () => B.page.click("[data-a=apSign]"));
    assert.equal(ok.name, "Approval - Widget A - rev 1 - approved.json");

    // A changed copy of the file is refused.
    const bad = JSON.parse(ok.bytes.toString("utf8"));
    bad.payload.comment = "Changed";
    const badFile = path.join(path.dirname(saveTo(ok)), "bad.json");
    fs.writeFileSync(badFile, JSON.stringify(bad));
    await openMenu(A.page);
    await A.page.setInputFiles("[data-apfile]", badFile);
    await A.page.waitForSelector("#apbox p.err");
    assert.match(
      await A.page.textContent("#apbox"),
      /changed since it was signed/,
    );

    // Author imports the approval: Approved, PDF without DRAFT.
    await openMenu(A.page);
    await A.page.setInputFiles("[data-apfile]", saveTo(ok));
    await A.page.waitForSelector("#apbadge .badge.ok");
    assert.match(
      await A.page.textContent("#apbox"),
      /Approved by Sam Lee \(Test Approver\).*Looks good/,
    );
    s = pdfText(
      (await download(A.page, () => menuClick(A.page, "[data-a=pdf]"))).bytes,
    );
    assert.ok(!s.includes("(DRAFT)") && !s.includes("Not approved"));
    await openMenu(A.page);
    assert.equal(await A.page.locator("[data-dm]").count(), 0); // nothing to mark
    await A.page.keyboard.press("Escape");
    assert.ok(
      s.includes("(Sam Lee)") &&
        !s.includes("Approver code") &&
        s.includes("(Approver ref " + pub.slice(0, 6).toUpperCase() + ")") &&
        s.includes("approver ref " + pub.slice(0, 6).toUpperCase() + ")") &&
        s.includes("digital signature checked"),
    );

    // Any change makes it a draft again; undoing the change brings it back.
    await A.page.fill('[data-s="0"]', "Tighten the clamps to 30 Nm.");
    await A.page.waitForSelector("#apbadge .badge.dr");
    assert.match(
      await A.page.textContent("#apbox"),
      /Changed after it was approved/,
    );
    s = pdfText(
      (await download(A.page, () => menuClick(A.page, "[data-a=pdf]"))).bytes,
    );
    assert.ok(s.includes("(DRAFT)"));
    // Revision history: the approved rev 1 is kept; its PDF is still the
    // approved one, and "Changes" lists what changed since.
    assert.match(
      await A.page.textContent("[data-sec=hist]"),
      /Revision history.*1 approved revision.*Rev 1.*Approved .* by Sam Lee/s,
    );
    s = pdfText(
      (await download(A.page, () => A.page.click("[data-a=histPdf]"))).bytes,
    );
    assert.ok(!s.includes("(DRAFT)") && s.includes("(Sam Lee)"));
    await A.page.click("[data-a=histDiff]");
    await A.page.waitForFunction(() => window.ASKED.length);
    assert.match(
      await A.page.evaluate(() => window.ASKED.at(-1)),
      /Step 1 changed/,
    );
    await A.page.fill('[data-s="0"]', "Tighten the clamps.");
    await A.page.waitForSelector("#apbadge .badge.ok");
    // "In use" shows once the page is drawn again (e.g. when you come back).
    await A.page.evaluate(() => R(true));
    await A.page.waitForSelector("[data-sec=hist] .badge.ok");

    assert.deepEqual(A.errors, []);
    assert.deepEqual(B.errors, []);
    await A.ctx.close();
    await B.ctx.close();
  } finally {
    site.close();
  }
});

test("each code opens its own pages, and Log out lets the next person log in", async () => {
  const AUTHOR = "TEST-AUTHOR-0001",
    ADMINC = "TEST-ADMIN-0001",
    APPR = "TEST-APPROVER-0001",
    { pub } = await apKeys(APPR);
  const site = await serve({
    "/js/access.js": `const ACCESS_CODES = [["Test Author", "${codeHash(AUTHOR)}"]];`,
    "/js/admins.js": `const ADMIN_CODES = [["Test Admin", "${codeHash(ADMINC)}"]];`,
    "/js/approvers.js": `const APPROVERS = [["Test Approver", "${pub}"]];`,
  });
  const login = async (page, code) => {
    await enterCode(page, code);
    await page.waitForSelector(".ubar");
  };
  const logout = async (page) => {
    await logoutClick(page);
    await page.waitForSelector("#lockCode");
  };
  try {
    const { ctx, page, errors } = await open(site.url, { access: false });
    // Author: products and machines, no print log.
    await login(page, AUTHOR);
    assert.match(
      await page.textContent(".ubar"),
      /Test User · Author \(Test Author\)/,
    );
    await setupCompany(page);
    assert.ok(await page.isVisible("[data-a=tab][data-t=p]"));
    assert.equal(await page.locator("[data-a=goLog]").count(), 0);
    assert.equal(await page.locator("[data-a=clearAll]").count(), 0);
    await page.evaluate(() => {
      T = "log";
      R();
    });
    assert.doesNotMatch(await page.textContent("h1"), /Print log/);
    await settings(page);
    await page.click("[data-a=goAp]");
    assert.equal(
      await page.locator("[data-apreq]").count(),
      0,
      "authors do not review",
    );
    assert.equal(await page.locator("[data-apfile]").count(), 1);
    await page.reload();
    await page.waitForSelector(".ubar"); // still logged in
    await logout(page);

    // Admin: same data, plus the print log.
    await login(page, ADMINC);
    assert.match(
      await page.textContent(".ubar"),
      /Test User · Admin \(Test Admin\)/,
    );
    assert.match(await page.textContent("#app"), /ACME Ltd/);
    await settings(page, "[data-a=goLog]");
    assert.match(await page.textContent("h1"), /Logs/);
    await logout(page);

    // Approver: only the Approvals page.
    await login(page, APPR);
    assert.match(
      await page.textContent(".ubar"),
      /Test User · Approver \(Test Approver\)/,
    );
    assert.match(await page.textContent("h1"), /Approvals/);
    assert.equal(await page.locator("[data-a=goHome]").count(), 0);
    assert.equal(await page.locator("[data-apreq]").count(), 1);
    await page.evaluate(() => {
      T = "h";
      R();
    });
    assert.match(await page.textContent("h1"), /Approvals/);
    await page.reload();
    await page.waitForSelector("[data-apreq]", { state: "attached" });
    await logout(page);

    // A login from before names were asked for: the name is asked once.
    await page.evaluate(
      (h) => localStorage.setItem("sp-access", h),
      codeHash(AUTHOR),
    );
    await page.reload();
    await page.waitForSelector("#lockName");
    await page.fill("#lockName", "Old Login");
    await page.click("#lock button");
    await page.waitForSelector(".ubar");
    assert.match(await page.textContent(".ubar"), /Old Login · Author/);
    await logout(page);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    site.close();
  }
});

test("an unused login ends by itself, with a warning first", async () => {
  const AUTHOR = "TEST-AUTHOR-0002";
  const site = await serve({
    "/js/access.js": `const ACCESS_CODES = [["Test Author", "${codeHash(AUTHOR)}"]];`,
  });
  try {
    const { ctx, page, errors } = await open(site.url, { access: false });
    const login = async () => {
      await enterCode(page, AUTHOR);
      await page.waitForSelector(".ubar");
    };
    await login();
    // Short timeout for the test (normally 30 minutes).
    await page.evaluate(() => {
      IDLE_MS = 4000;
      clearInterval(idleTimer);
      idleTimer = null;
      startIdleWatch();
    });
    await page.waitForSelector("#idlewarn");
    assert.match(
      await page.textContent("#idlewarn"),
      /logged out in less than a minute/,
    );
    await page.click("#idlewarn [data-stay]");
    assert.equal(await page.locator("#idlewarn").count(), 0);
    assert.ok(await page.isVisible(".ubar"), "still logged in");
    await page.waitForSelector("#lockCode", { timeout: 15000 });
    assert.match(
      await page.textContent("#lock"),
      /logged out after .* without activity/,
    );

    // A login left for longer than 30 minutes (browser closed) has ended too.
    await login();
    await page.evaluate(() =>
      localStorage.setItem("sp-active", String(Date.now() - 31 * 60 * 1000)),
    );
    await page.reload();
    await page.waitForSelector("#lockCode");
    assert.match(
      await page.textContent("#lock"),
      /logged out after 30 minutes/,
    );
    // A recent login is kept.
    await login();
    await page.reload();
    await page.waitForSelector(".ubar");
    // "This is my own device": no automatic log-out, even after a long time.
    await logoutClick(page);
    await page.fill("#lockCode", AUTHOR);
    await page.click("#lock button");
    await page.waitForSelector("#lockOwn");
    await page.check("#lockOwn");
    await page.click("#lock button");
    await page.waitForSelector(".ubar");
    await page.evaluate(() =>
      localStorage.setItem(
        "sp-active",
        String(Date.now() - 24 * 60 * 60 * 1000),
      ),
    );
    await page.reload();
    await page.waitForSelector(".ubar");
    assert.equal(await page.evaluate(() => idleTimer), null, "no idle watch");
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    site.close();
  }
});

test("admins see activity, print log and code usage; authors' names fill in Prepared by", async () => {
  const AUTHOR = "TEST-AUTHOR-0003",
    ADMINC = "TEST-ADMIN-0003";
  const site = await serve({
    "/js/access.js": `const ACCESS_CODES = [["Code A", "${codeHash(AUTHOR)}"], ["Code B", "${codeHash("TEST-UNUSED-1")}"]];`,
    "/js/admins.js": `const ADMIN_CODES = [["Admin X", "${codeHash(ADMINC)}"]];`,
    "/js/approvers.js": "const APPROVERS = [];",
  });
  try {
    const { ctx, page, errors } = await open(site.url, { access: false });
    // A failed login, then the author works.
    await page.fill("#lockCode", "NOT-A-CODE-99");
    await page.click("#lock button");
    await page.waitForSelector("#lockErr:not(:empty)");
    await enterCode(page, AUTHOR, "Alex Kim");
    await setupCompany(page);
    await newProduct(page);
    assert.equal(
      await page.inputValue("[data-f=by]"),
      "Alex Kim",
      "Prepared by from the login name",
    );
    await page.fill('[data-s="0"]', "Tighten the clamps.");
    await page.fill("[data-f=rev]", "2");
    await tickPpe(page, "gloves");
    await download(page, () => menuClick(page, "[data-a=pdf]"));
    await page.fill('[data-s="0"]', "Tighten the clamps to 25 Nm.");
    await page.click("[data-a=openL]"); // leave the product: the edit is recorded
    await page.click("[data-a=home]");
    await page.click("[data-a=goHome]");
    assert.equal(
      await page.locator("[data-a=goLog]").count(),
      0,
      "no logs for authors",
    );
    await download(page, () => page.click("[data-a=bk]"));
    await page.click("[data-a=tab][data-t=m]");
    await addNew(page, "addM", "Press 3");
    await menuClick(page, "[data-a=delP]");
    await logoutClick(page);

    // Admin: Logs page.
    await enterCode(page, ADMINC, "Pat Admin");
    await settings(page, "[data-a=goLog]");
    assert.match(await page.textContent("h1"), /Logs/);
    const rows = await page.$$eval(".log tbody tr", (r) =>
      r.map((x) =>
        [...x.cells]
          .map((c) => c.innerText.trim())
          .slice(1)
          .join(" | "),
      ),
    );
    const has = (re) =>
      assert.ok(
        rows.some((x) => re.test(x)),
        `activity should have ${re}\n${rows.join("\n")}`,
      );
    has(/^Login \| Logged in \| Pat Admin \(Admin X\)$/);
    has(/^Login \| Logged out \| Alex Kim \(Code A\)$/);
    has(/^Login \| Failed login: wrong code \| –$/);
    has(/^Login \| Logged in \| Alex Kim \(Code A\)$/);
    // Changes on a new product's first visit are part of "Created"; later
    // visits are logged as edits.
    has(/^Change \| Created product "Widget A" \(Line 1\) \| Alex Kim/);
    has(
      /^Change \| Edited product "Widget A" \(Line 1\): Step 1 changed \| Alex Kim/,
    );
    has(
      /^Export \/ import \| Exported "setup-procedures-backup-.*\.zip" \| Alex Kim/,
    );
    has(/^Deletion \| Deleted machine "Press 3", rev 1 \| Alex Kim/);
    has(/^Change \| Company details changed|^Change \| Line "Line 1" created/);
    // Filter by type.
    await page.selectOption("[data-at]", "delete");
    assert.equal(await page.locator(".log tbody tr").count(), 1);
    const csv = await download(page, () => page.click("[data-a=actCsv]"));
    assert.match(csv.name, /^activity-log-\d{4}-\d{2}-\d{2}\.csv$/);
    assert.match(
      csv.bytes.toString("utf8"),
      /"Deletion","Deleted machine ""Press 3"", rev 1","Alex Kim","Code A","Author"/,
    );

    // Print log tab: who made the PDF.
    await page.click("[data-a=ltab][data-t=print]");
    assert.match(await page.textContent(".log"), /Alex Kim · Code A · Ref/);
    // Code usage tab.
    await page.click("[data-a=ltab][data-t=codes]");
    const usage = await page.$$eval(".log tbody tr", (r) =>
      r.map((x) => [...x.cells].map((c) => c.innerText.trim())),
    );
    const a = usage.find((x) => x[0] == "Code A"),
      b = usage.find((x) => x[0] == "Code B");
    assert.deepEqual(
      [a[1], a[2], a[4], a[6]],
      ["Author", "1", "1", "Alex Kim"],
    );
    assert.deepEqual([b[2], b[4]], ["0", "0"]);
    assert.match(
      await page.textContent("#app"),
      /1 code has not been used here/,
    );
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    site.close();
  }
});

test("undo warns before also undoing later changes", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page);
  await page.click("[data-a=addTool]");
  await page.keyboard.type("Wrench");
  await page.click('[data-a=rmTool][data-i="0"]');
  // Undo straight away: no question.
  await page.evaluate(() => (ASK_ANSWER = "0")); // Cancel
  const asked = () => page.evaluate(() => ASKED.length);
  await page.click("#toast [data-undo]");
  assert.equal(await asked(), 0);
  assert.equal(await page.inputValue('[data-tool="0"][data-tk="n"]'), "Wrench");
  // Remove again, then keep working: Ctrl+Z asks, and Cancel keeps the work.
  await page.click('[data-a=rmTool][data-i="0"]');
  await page.fill('[data-s="0"]', "Later work");
  await page.click("h1");
  await page.keyboard.press("Control+z");
  await page.waitForFunction(
    () => ASKED.length == 1 && !document.querySelector("#ask"),
  );
  assert.equal(await asked(), 1);
  assert.equal(await page.inputValue('[data-s="0"]'), "Later work");
  assert.equal(await page.locator("[data-tool]").count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("spare parts: list, locations, line tags, own lists, photos, search, PDF, CSV, export", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await newProduct(page); // Line 1 / Widget A
  await page.click("[data-a=goHome]");
  await page.click("[data-a=tab][data-t=m]");
  await addNew(page, "addM", "Press 2");
  // Home card → Parts page → new part.
  await page.click("[data-a=goHome]");
  await page.click("[data-a=tab][data-t=pt]");
  assert.match(await page.textContent(".empty"), /No spare parts yet/);
  await addNew(page, "addPart", "Bearing 6204");
  await page.fill('[data-pf="no"]', "SKF-6204");
  await page.fill('[data-ploc="0"]', "Store 2, rack B");
  await page.press('[data-ploc="0"]', "Enter"); // a second location box
  await page.fill('[data-ploc="1"]', "Line 1 cabinet");
  await page.press('[data-ploc="1"]', "Tab"); // change event
  // The name shows once: in its box, not in the heading.
  assert.equal(await page.textContent("h1"), "Spare part");
  // Photos: at most 5; open one, move it, remove it.
  await page.setInputFiles('[data-up="part"]', [
    PHOTO,
    PHOTO2,
    PHOTO,
    PHOTO2,
    PHOTO,
    PHOTO2,
  ]);
  await page.waitForFunction(() =>
    /5 photos is the most/.test($("#app").textContent),
  );
  assert.equal(await page.locator(".simg").count(), 5);
  const first = () => page.evaluate(() => photosOf(S.parts[0])[0]);
  const was = await first();
  await page.click('[data-a=view][data-k=part][data-n="0"]');
  await page.click('#pv [data-a=phMv][data-d="1"]');
  assert.notEqual(await first(), was);
  await page.click("#pv [data-a=mk]"); // the photo editor opens for it
  await page.click("#mk [data-mkx=cancel]");
  await page.click('[data-a=view][data-k=part][data-n="4"]');
  await page.click("#pv [data-a=rmPI]");
  assert.equal(await page.locator(".simg").count(), 4);
  await page.waitForSelector('[data-up="part"]', { state: "attached" });
  // Only a line tag so far: Widget A can add the part, but does not have it.
  assert.deepEqual(
    await page.locator('[data-use="line"] option').allTextContents(),
    ["Choose…", "Line 1"],
  );
  await page.selectOption('[data-use="line"]', { label: "Line 1" });
  assert.match(await page.textContent(".uses"), /Line 1/);
  // A second part without a tag.
  await page.click("[data-a=partsHome]");
  await addNew(page, "addPart", "Belt");
  await page.click("[data-a=partsHome]");
  // A machine can add any part, also one without a line tag.
  await page.click("[data-a=goHome]");
  await page.click("[data-a=tab][data-t=m]");
  await page.click("[data-a=openM]");
  assert.deepEqual(
    await page.locator("[data-addpart] option").allTextContents(),
    ["Choose…", "Bearing 6204 · SKF-6204", "Belt"],
  );
  await page.selectOption("[data-addpart]", { index: 1 });
  assert.equal(await page.locator('[data-sec="parts"] .prow').count(), 1);
  // The location change is in the activity log.
  assert.ok(
    await page.evaluate(() =>
      S.act.some((e) => /location added: "Store 2, rack B"/.test(e.text)),
    ),
  );
  // The product adds a part with its line's tag; it shows with the location.
  await page.click("[data-a=goHome]");
  await page.click("[data-a=tab][data-t=p]");
  await page.click("[data-a=openL]");
  await page.click("[data-a=openP]");
  assert.equal(await page.locator('[data-sec="parts"] .prow').count(), 0);
  assert.deepEqual(
    await page.locator("[data-addpart] option").allTextContents(),
    ["Choose…", "Bearing 6204 · SKF-6204"],
  );
  await page.selectOption("[data-addpart]", { index: 1 });
  assert.match(
    await page.textContent('[data-sec="parts"]'),
    /Bearing 6204.*SKF-6204.*Locations: Store 2, rack B; Line 1 cabinet/,
  );
  // PDF: the table, with or without the location.
  let pdf = await download(page, () => menuClick(page, "[data-a=pdf]"));
  let txt = pdf.bytes.toString("latin1");
  assert.match(txt, /Spare parts/);
  assert.match(txt, /Store 2, rack B/);
  assert.match(txt, /Line 1 cabinet/);
  await openMenu(page);
  await page.uncheck("[data-pl]");
  assert.equal(
    await page.evaluate(() => S.act[0].text),
    "Spare part locations on PDFs: off",
  );
  pdf = await download(page, () => page.click(".kmenu [data-a=pdf]"));
  txt = pdf.bytes.toString("latin1");
  assert.match(txt, /SKF-6204/);
  assert.doesNotMatch(txt, /Store 2, rack B/);
  // Export of the product carries the part; import elsewhere links it again.
  const zip = await download(page, () => menuClick(page, "[data-a=exItem]"));
  // Home search finds the part by location.
  await page.click("[data-a=goHome]");
  await page.fill("[data-hs]", "rack b");
  await page.click("#hres [data-a=openPart]");
  assert.equal(await page.inputValue('[data-pf="name"]'), "Bearing 6204");
  // CSV for Excel.
  await page.click("[data-a=partsHome]");
  const csv = await download(page, () => menuClick(page, "[data-a=partsCsv]"));
  assert.match(csv.name, /^spare-parts-.*\.csv$/);
  assert.match(
    csv.bytes.toString("utf8"),
    /"Bearing 6204","SKF-6204","Store 2, rack B; Line 1 cabinet","Line 1","Machine Press 2; Widget A \(Line 1\)"/,
  );
  // Removing a link from the product page; Undo puts it back.
  await page.click("[data-a=goHome]");
  await page.click("[data-a=tab][data-t=p]");
  await page.click("[data-a=openL]");
  await page.click("[data-a=openP]");
  await page.click('[data-sec="parts"] [data-a=rmUse]');
  assert.equal(await page.locator('[data-sec="parts"] .prow').count(), 0);
  await page.click("#toast [data-undo]");
  assert.equal(await page.locator('[data-sec="parts"] .prow').count(), 1);
  await ctx.close();

  // A fresh browser: importing the product brings the part, with its photos,
  // tagged with Line 1 and used in the product.
  const B = await open();
  await setupCompany(B.page);
  const f = path.join(
    fs.mkdtempSync(path.join(require("node:os").tmpdir(), "sp-")),
    "parts-export.zip",
  );
  fs.writeFileSync(f, zip.bytes);
  await settings(B.page, "[data-a=goX]");
  await B.page.click("[data-a=xtab][data-t=im]");
  await B.page.setInputFiles("[data-imp]", f);
  await B.page.click("[data-a=iDo]");
  await B.page.waitForFunction(() => !IMP);
  assert.match(await B.page.textContent("#app"), /1 spare part added/);
  const parts = await B.page.evaluate(() =>
    S.parts.map((x) => [
      x.name,
      x.locs,
      partUses(S, x).map((u) => u.name),
      photosOf(x).filter(isImgData).length,
    ]),
  );
  assert.deepEqual(parts, [
    [
      "Bearing 6204",
      ["Store 2, rack B", "Line 1 cabinet"],
      ["Line 1", "Widget A"],
      4,
    ],
  ]);
  await B.ctx.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(B.errors, []);
});

test("daily reports: write today's report, total time, search, PDF, CSV, own reports only", async () => {
  const { ctx, page, errors } = await open();
  await setupCompany(page);
  await page.click("[data-a=tab][data-t=m]");
  await addNew(page, "addM", "Press 2");
  await page.click("[data-a=goHome]");
  assert.match(
    await page.textContent('[data-t="dr"]'),
    /Today: not written yet/,
  );
  await page.click('[data-a=tab][data-t="dr"]');
  assert.match(await page.textContent(".empty"), /No reports yet/);
  await page.click("[data-a=rpToday]");
  // The first work order box is ready to type in.
  await page.fill('[data-rw="0"][data-rk="no"]', "WO-45871");
  await page.selectOption('[data-rw="0"][data-rk="at"]', {
    label: "Machine Press 2",
  });
  await page.fill('[data-rw="0"][data-rk="d"]', "Changed the drive belt");
  await page.fill('[data-rw="0"][data-rk="r"]', "Belt from store 1");
  await page.fill('[data-rw="0"][data-rk="h"]', "1");
  await page.fill('[data-rw="0"][data-rk="m"]', "30");
  await page.click('[data-a=rpAdd][data-k="ot"]');
  await page.fill('[data-ro="0"][data-rk="d"]', "Cleaned the press area");
  await page.fill('[data-ro="0"][data-rk="m"]', "45");
  await page.selectOption('[data-rf="shift"]', "night");
  assert.match(await page.textContent("#rptot"), /2 h 15 min/);
  // PDF of the day.
  const pdf = await download(page, () => menuClick(page, "[data-a=rpPdf]"));
  assert.match(pdf.name, /^Daily report - Test User - \d{4}-\d\d-\d\d\.pdf$/);
  const txt = pdf.bytes.toString("latin1");
  for (const s of [
    "WO-45871",
    "Machine Press 2",
    "Cleaned the press area",
    "Night",
  ])
    assert.ok(txt.includes(s), s);
  // List: search finds the W/O number; CSV of the shown reports.
  await page.click("[data-a=rpList]");
  assert.match(
    await page.textContent(".card"),
    /1 work order · 1 other work · 2 h 15 min/,
  );
  await page.fill("[data-rq]", "45871");
  assert.equal(await page.locator("[data-a=rpOpen]").count(), 1);
  await page.fill("[data-rq]", "nothing like this");
  assert.match(await page.textContent(".empty"), /No report matches/);
  await page.click("[data-a=rpClearF]");
  const csv = await download(page, () => menuClick(page, "[data-a=rpCsv]"));
  assert.match(
    csv.bytes.toString("utf8"),
    /"Work order","WO-45871","Machine Press 2","Changed the drive belt","Belt from store 1","1:30"/,
  );
  // Home card shows today's counts; the edit is in the activity log.
  await page.click("[data-a=goHome]");
  assert.match(await page.textContent('[data-t="dr"]'), /Today: 1 work order/);
  assert.ok(
    await page.evaluate(() =>
      S.act.some((e) => /Daily report .* edited/.test(e.text)),
    ),
  );
  // Copy for documents: a formatted report on the clipboard.
  await page.click('[data-a=tab][data-t="dr"]');
  await page.click("[data-a=rpOpen]");
  await page.evaluate(() => {
    window.copyRich = async (html, text) => (
      (window.COPIED = { html, text }), true
    );
  });
  await page.click("[data-a=rpCopy]");
  const copied = await page.evaluate(() => window.COPIED);
  assert.match(copied.text, /DAILY WORK REPORT/);
  assert.match(
    copied.text,
    /1\.1  W\/O WO-45871 · Machine Press 2 · 1 h 30 min/,
  );
  assert.match(copied.html, /<table/);
  assert.match(await page.textContent("#toast"), /Copied the report/);
  // Day type: a vacation has only a description; a day off has nothing.
  await page.check('input[name="rpkind"][value="vac"]');
  assert.equal(await page.locator('[data-rw], [data-rf="shift"]').count(), 0);
  await page.fill('[data-rf="note"]', "Annual leave");
  const vpdf = await download(page, () => menuClick(page, "[data-a=rpPdf]"));
  const vt = vpdf.bytes.toString("latin1");
  assert.ok(vt.includes("Vacation") && vt.includes("Annual leave"));
  assert.ok(!vt.includes("WO-45871"), "hidden work is not printed");
  await page.check('input[name="rpkind"][value="off"]');
  assert.match(await page.textContent(".empty"), /Day off\. Nothing else/);
  assert.equal(await page.locator('[data-rf="note"]').count(), 0);
  await page.click("[data-a=rpList]");
  assert.match(await page.textContent(".card.rpoff"), /Day off/);
  assert.match(await page.textContent("#app"), /1 day off/);
  // Back to a work day: the work orders are still there.
  await page.click(".card.rpoff");
  await page.check('input[name="rpkind"][value=""]');
  assert.equal(
    await page.inputValue('[data-rw="0"][data-rk="no"]'),
    "WO-45871",
  );
  // The list is grouped by month: an older month starts closed and opens
  // when selected; the newest is open.
  await page.click("[data-a=rpList]");
  await page.evaluate(() => {
    S.reports.push({
      id: "old",
      date: "2025-03-04",
      by: "Test User",
      own: SESSION.id,
      wo: [],
      ot: [],
      day: "off",
    });
    R();
  });
  assert.equal(await page.locator("details.rpmon").count(), 2);
  assert.equal(await page.locator("details.rpmon[open]").count(), 1);
  assert.match(
    await page.textContent("details.rpmon:not([open]) summary"),
    /March 2025.*1 day off/,
  );
  await page.click("details.rpmon:not([open]) summary");
  await page.waitForFunction(() => RPM.get("2025-03") === true); // "toggle" comes a moment later
  await page.evaluate(() => R());
  assert.equal(
    await page.locator("details.rpmon[open]").count(),
    2,
    "kept open after a redraw",
  );
  await page.evaluate(() => {
    S.reports = S.reports.filter((r) => r.id != "old");
    R();
  });
  // Monthly summary of the reports shown, and its copy.
  await page.click("details.rpmon [data-a=rpSum]");
  assert.match(await page.textContent("h1"), /Monthly summary/);
  assert.match(await page.textContent("#app"), /Working days\s*1/);
  await page.click("[data-a=rpSumCopy]");
  assert.match(
    await page.evaluate(() => window.COPIED.text),
    /MONTHLY WORK SUMMARY[\s\S]*Machine Press 2: +1 work order +\(1 h 30 min\)/,
  );
  await page.click("[data-a=rpList]");
  await page.click("[data-a=rpOpen]");
  // A second report moved onto an already written date: asked, and it can
  // open the existing one instead (the second keeps its own date).
  const other2 = await page.evaluate(() => {
    const x = {
      id: "r2",
      date: "2026-01-05",
      by: "Test User",
      own: SESSION.id,
      shift: "",
      wo: [],
      ot: [],
    };
    S.reports.push(x);
    RID = "r2";
    R();
    return S.reports.find((y) => y.id != "r2").date;
  });
  await page.fill('[data-rf="date"]', other2);
  assert.ok(
    (await page.evaluate(() => window.ASKED)).some((q) =>
      /already a report/.test(q),
    ),
  );
  assert.equal(
    await page.evaluate(() => S.reports.find((y) => y.id == "r2").date),
    "2026-01-05",
  );
  assert.notEqual(
    await page.evaluate(() => RID),
    "r2",
    "the written report opened",
  );
  // Home reminds about a missing report for yesterday; "Write it" opens it.
  await page.evaluate(() => {
    T = "h";
    R();
  });
  assert.match(
    await page.textContent(".bkbar"),
    /Yesterday's daily report is not written/,
  );
  await page.click("[data-a=rpYest]");
  assert.equal(
    await page.inputValue('[data-rf="date"]'),
    await page.evaluate(() => yesterday()),
  );
  await page.click("[data-a=goHome]");
  assert.equal(await page.locator("[data-a=rpYest]").count(), 0);
  // The top bar says the work is saved.
  await page.waitForFunction(() => /Saved/.test($("#svd").textContent));
  // Another login on this computer does not see it.
  const other = await page.evaluate(() => {
    SESSION = { ...SESSION, id: "someone-else" };
    T = "dr";
    RID = null;
    R();
    return document.querySelector(".empty").textContent;
  });
  assert.match(other, /No reports yet/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the browser's Back and Forward buttons move between screens", async () => {
  const { ctx, page, errors } = await open();
  await page.waitForFunction(() => DATA_READY);
  await page.evaluate(() => {
    initState({
      co: { name: "ACME", depts: [], done: true },
      lines: [
        {
          id: "l1",
          name: "Line 1",
          products: ["A", "B"].map((n) => ({
            id: n,
            name: "Product " + n,
            prod: [],
            pack: [],
            tools: [],
            steps: [],
          })),
        },
      ],
      machines: [],
    });
    R();
  });
  const h1 = (t) =>
    page.waitForFunction((x) => $("#app h1").textContent == x, t);
  const back = () => page.evaluate(() => history.back());
  await page.click('[data-a=tab][data-t="p"]');
  await page.click("[data-a=openL]");
  await page.click('[data-a=openP][data-id="A"]');
  await h1("Product A");
  // An open menu closes first; the page stays.
  await openMenu(page);
  await back();
  await page.waitForFunction(() => !$(".kmenu"));
  await h1("Product A");
  await back();
  await h1("Line 1");
  await back();
  await h1("Products");
  await page.evaluate(() => history.forward());
  await h1("Line 1");
  // A deleted product is skipped.
  await page.click('[data-a=openP][data-id="B"]');
  await menuClick(page, "[data-a=delP]");
  await h1("Line 1");
  await back();
  // B is gone and the line is already shown, so Back lands on the lines list.
  await h1("Products");
  // A question is cancelled, not answered.
  await page.click("[data-a=openL]");
  await page.click('[data-a=openP][data-id="A"]');
  await page.evaluate(() => (window.ASK_MANUAL = true));
  await menuClick(page, "[data-a=delP]");
  await page.waitForSelector("#ask");
  await back();
  await page.waitForSelector("#ask", { state: "detached" });
  await h1("Product A");
  assert.equal(await page.evaluate(() => S.lines[0].products.length), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("copy steps, paste from Excel, part photos in lists, a part to several products", async () => {
  const { ctx, page, errors } = await open();
  await page.waitForFunction(() => DATA_READY);
  await page.evaluate(
    (img) => {
      const it = (id, name, steps = []) => ({
        id,
        name,
        code: "",
        rev: "1",
        date: "",
        prod: [],
        pack: [],
        tools: [],
        ppe: [],
        steps,
      });
      initState({
        co: { name: "ACME", depts: [{ id: "d", name: "Press" }], done: true },
        lines: [
          {
            id: "l1",
            name: "Line 1",
            products: [it("a", "A", [{ t: "", img: "" }]), it("b", "B")],
          },
          { id: "l2", name: "Line 2", products: [it("c", "C")] },
        ],
        machines: [
          it("m1", "Press 2", [
            { h: "Lock out", t: "Turn the switch", img, warn: "Danger" },
            { t: "Skip me", img: "" },
            { t: "Clean", img: "", subs: [{ t: "Wipe", img: "" }] },
          ]),
        ],
        parts: [
          {
            id: "x",
            name: "Bearing",
            no: "",
            locs: [],
            note: "",
            img,
            at: ["l:l1"],
          },
          { id: "y", name: "Belt", no: "", locs: [], note: "", at: [] },
        ],
        partLists: true,
      });
      window.ASK_MANUAL = true;
      T = "p";
      V = { l: "l1", p: "a" };
      R();
    },
    "data:image/jpeg;base64," +
      require("node:fs").readFileSync(PHOTO).toString("base64"),
  );
  const ok = () => page.click('#ask [data-ask="1"]');
  // Copy steps 1 and 3 of the machine; the empty first step goes.
  await page.click("[data-a=copyS]");
  await ok(); // nothing picked: the box stays
  assert.equal(await page.textContent("#askerr"), "Select one.");
  await page.check('#ask [value="m:m1"]');
  await ok();
  await page.check("#ask [data-all]");
  await page.uncheck('#ask [value="1"]');
  await ok();
  const steps = () => page.evaluate(() => P().steps.map((s) => s.t));
  assert.deepEqual(await steps(), ["Turn the switch", "Clean"]);
  assert.ok(
    await page.evaluate(() => {
      const [a, b] = P().steps,
        m = S.machines[0].steps;
      return (
        a !== m[0] &&
        a.img == m[0].img &&
        a.warn == "Danger" &&
        b.subs[0] !== m[2].subs[0]
      );
    }),
    "separate copies with photo, note and sub-step",
  );
  await page.click("[data-undo]");
  await page.waitForFunction(() => P().steps.length == 1);
  // Paste cells from Excel in the first heading; one Undo takes it back.
  await page.click("[data-a=addTbl]");
  const paste = (sel, text) =>
    page.$eval(
      sel,
      (el, text) => {
        const d = new DataTransfer();
        d.setData("text/plain", text);
        return el.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: d,
            bubbles: true,
            cancelable: true,
          }),
        );
      },
      text,
    );
  const head = '[data-tb="c"][data-j="0"]';
  assert.equal(await paste(head, "one value"), true, "left to the browser");
  await paste(head, "Size\tRate\tTorque\r\nS\t60\t25\r\nM\t50\t30\r\n");
  assert.deepEqual(await page.evaluate(() => [P().tbl.c, ...P().tbl.r]), [
    ["Size", "Rate", "Torque"],
    ["S", "60", "25"],
    ["M", "50", "30"],
  ]);
  await paste(head, Array(12).fill("v").join("\t"));
  assert.match(await page.textContent("#askt"), /2 columns do not fit/);
  await ok();
  assert.equal(await page.locator(".tb th").count(), 10);
  // The part goes to both products of its line at once, not to Line 2.
  await page.evaluate(() => {
    T = "pt";
    PID = null;
    R();
  });
  await page.waitForSelector('.card img.pth[src^="data:image/jpeg"]');
  assert.equal(await page.locator(".card span.pth").count(), 1); // no photo
  await page.click(".card >> text=Bearing");
  await page.click("[data-a=useMany]");
  assert.equal(await page.locator("#ask [name=pk]").count(), 2);
  await page.check("#ask [data-all]");
  await ok();
  assert.deepEqual(await page.evaluate(() => S.parts[0].at), [
    "l:l1",
    "p:a",
    "p:b",
  ]);
  assert.equal(await page.locator("[data-a=useMany]").count(), 0);
  assert.match(
    await page.evaluate(() => S.act[0].text),
    /used in A \(Line 1\), B \(Line 1\)/,
  );
  // The photo also shows on the product page and in the Home search.
  await page.click('[data-a=openUse][data-k="p:a"]');
  await page.waitForSelector(".prow img.pth[src]");
  await page.evaluate(() => {
    T = "h";
    R();
  });
  await page.fill("[data-hs]", "bear");
  await page.waitForSelector("#hres img.pth[src]");
  assert.deepEqual(errors, []);
  await ctx.close();
});
