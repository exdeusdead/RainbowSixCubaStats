const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const source = fs.readFileSync(path.join(__dirname, "..", "extension", "content.js"), "utf8");
const start = source.indexOf("async function startTemporarySync()");
const end = source.indexOf("async function startAutoSyncFromDiscordLink()", start);
const temporarySync = source.slice(start, end);

test("demo Tracker marker displays a clear notice without capturing or sending page data", () => {
  assert.ok(start >= 0 && end > start);
  assert.match(temporarySync, /esta demo no envía ni guarda capturas/);
  assert.doesNotMatch(temporarySync, /captureCurrentPage|postJson|fetch\(/);
});
