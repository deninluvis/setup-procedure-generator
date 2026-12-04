#!/usr/bin/env node
// Writes js/changes.js (the changelog shown in the app) from CHANGELOG.md.
// Run after editing CHANGELOG.md: npm run changes
const fs = require("fs"),
  path = require("path"),
  { parseChangelog } = require("../js/utils.js"),
  root = path.join(__dirname, "..");
const build = () =>
  "// Made by scripts/changes.js from CHANGELOG.md. Do not edit: run npm run changes.\n" +
  "const CHANGES = " +
  JSON.stringify(
    parseChangelog(fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8")),
    null,
    1,
  ) +
  ";\n";
if (require.main === module) {
  fs.writeFileSync(path.join(root, "js/changes.js"), build());
  console.log("js/changes.js written");
}
module.exports = { build };
