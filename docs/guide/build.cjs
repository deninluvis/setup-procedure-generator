// Builds docs/user-guide.pdf from guide.html: node docs/guide/build.cjs
// Needs the "playwright" package. Also checks the sentence limits of ASD-STE100
// (20 words in steps, 25 in other text) and stops when a sentence is too long.
const { chromium } = require("playwright");
const path = require("node:path");
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto("file://" + path.join(__dirname, "guide.html"));
  const bad = await p.evaluate(() => {
    const out = [...document.images]
      .filter((i) => !i.naturalWidth)
      .map((i) => "Missing image: " + i.getAttribute("src"));
    for (const el of document.querySelectorAll("p, li, td, .note, .caution")) {
      const max = el.tagName == "LI" ? 20 : 25;
      const c = el.cloneNode(true);
      c.querySelectorAll("ul, ol").forEach((x) => x.remove());
      c.querySelectorAll("code").forEach((x) => (x.textContent = "code")); // one word
      for (const s of c.textContent
        .replace(/\s+/g, " ")
        .replace(/^ ?(NOTE|CAUTION):/, "")
        .split(/(?<=[.!?:]"?) (?=[A-Z"＋])/))
        if (s.split(" ").filter((w) => /\w/.test(w)).length > max)
          out.push("Too long: " + s);
    }
    return out;
  });
  if (bad.length) {
    console.error(bad.join("\n"));
    process.exitCode = 1;
  } else
    await p.pdf({
      path: path.join(__dirname, "../user-guide.pdf"),
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate:
        '<div style="width:100%;text-align:center;font-size:8px;color:#222;font-family:Inter,sans-serif">Setup Procedures · user guide · page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
      margin: { top: "16mm", bottom: "18mm", left: "18mm", right: "18mm" },
    });
  await b.close();
})();
